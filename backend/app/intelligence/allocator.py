import json
import os
import re
import time
from typing import Any, Optional

from app.database.db import db_session, utc_now_iso
from app.intelligence.schemas import (
    AIExplanation,
    AllocationRecommendationResponse,
    AllocationRecommendRequest,
    DeviceEvaluation,
    DeviceTelemetryAvailability,
    ExcludedDevice,
    GlobalConstraintsSnapshot,
    IntelligenceStatusResponse,
    RequirementSource,
    ScoreBreakdown,
    TaskRequirementProfile,
)
from app.scheduler.scheduler import WORKLOAD_MIN_RAM_GB
from app.services.device_manager import list_devices
from app.services.settings_service import get_all_settings
from app.services.task_manager import get_workload_detail, list_tasks, list_workloads

DEFAULT_MODEL = "gemini-helium"
DEFAULT_TIMEOUT_SEC = 20.0
READ_ONLY_NOTICE = (
    "Recommendation only: AKSHAYA Intelligence never auto-assigns tasks, starts or stops workloads, "
    "migrates running tasks, modifies device limits, overrides battery preferences, or alters compute credits."
)


def _get_gemini_api_key() -> Optional[str]:
    raw = os.environ.get("GEMINI_API_KEY", "").strip()
    if not raw or raw == "MY_GEMINI_API_KEY":
        return None
    return raw


def _get_gemini_model() -> str:
    return os.environ.get("GEMINI_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL


def _get_timeout_sec() -> float:
    raw = os.environ.get("GEMINI_TIMEOUT_SEC", "").strip()
    if not raw:
        return DEFAULT_TIMEOUT_SEC
    try:
        return max(3.0, min(60.0, float(raw)))
    except ValueError:
        return DEFAULT_TIMEOUT_SEC


def get_intelligence_status() -> IntelligenceStatusResponse:
    return IntelligenceStatusResponse(
        enabled=True,
        read_only_mode=True,
        ai_provider="Google Gemini API (server-side)",
        ai_configured=_get_gemini_api_key() is not None,
        model=_get_gemini_model(),
        timeout_sec=_get_timeout_sec(),
        safety_guarantees=[
            "Read-only analysis of SQLite device, workload, task, and settings tables",
            "Deterministic safety filter enforces offline, availability, slot, RAM, and global CPU rules first",
            "Never auto-assigns tasks or modifies running workloads, device settings, or compute credits",
            "Never fabricates missing device metrics (e.g., battery state is explicitly marked unavailable)",
            "Gracefully falls back to deterministic ranking if Gemini is unconfigured, times out, or errors",
        ],
        telemetry_availability=DeviceTelemetryAvailability(),
    )


def get_selectable_context() -> dict[str, Any]:
    """Read-only context listing real persisted tasks/workloads and telemetry coverage."""
    workloads = list_workloads()
    tasks = list_tasks(limit=100)
    devices = list_devices()
    settings = get_all_settings()
    prefs = settings.get("device_preferences", {})

    return {
        "tasks": [
            {
                "id": t["id"],
                "workload_id": t["workload_id"],
                "workload_name": t["workload_name"],
                "chunk_index": t["chunk_index"],
                "workload_type": t["workload_type"],
                "status": t["status"],
                "assigned_device_name": t["assigned_device_name"],
                "samples": int(t.get("payload", {}).get("samples", 0)) if isinstance(t.get("payload"), dict) else 0,
            }
            for t in tasks
        ],
        "workloads": [
            {
                "id": w["id"],
                "name": w["name"],
                "workload_type": w["workload_type"],
                "priority": w["priority"],
                "status": w["status"],
                "total_samples": w["total_samples"],
                "total_chunks": w["total_chunks"],
                "completed_chunks": w["completed_chunks"],
            }
            for w in workloads
        ],
        "device_summary": {
            "total": len(devices),
            "online": sum(1 for d in devices if d["status"] == "online"),
            "busy": sum(1 for d in devices if d["status"] == "busy"),
            "offline": sum(1 for d in devices if d["status"] == "offline"),
            "available_flag": sum(1 for d in devices if d["availability"] == "available" and d["status"] != "offline"),
        },
        "global_constraints": {
            "max_cpu_allocation_pct": float(prefs.get("max_cpu_allocation_pct", 80)),
            "min_free_ram_gb": float(prefs.get("min_free_ram_gb", 1.0)),
            "pause_on_battery": bool(prefs.get("pause_on_battery", True)),
        },
        "telemetry_availability": DeviceTelemetryAvailability().model_dump(),
        "supported_workload_types": sorted(WORKLOAD_MIN_RAM_GB.keys()),
    }


def _fetch_task_record(task_id: str) -> Optional[dict[str, Any]]:
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT t.*, w.name AS workload_name, w.priority AS workload_priority,
                   w.total_samples AS workload_total_samples, w.total_chunks AS workload_total_chunks
            FROM tasks t
            LEFT JOIN workloads w ON w.id = t.workload_id
            WHERE t.id = ?
            """,
            (task_id,),
        ).fetchone()
    if not row:
        return None
    payload = {}
    if row["payload_json"]:
        try:
            payload = json.loads(row["payload_json"])
        except json.JSONDecodeError:
            payload = {}
    return {
        "id": row["id"],
        "workload_id": row["workload_id"],
        "workload_name": row["workload_name"] or row["workload_id"],
        "workload_priority": int(row["workload_priority"]) if row["workload_priority"] is not None else 5,
        "workload_type": row["workload_type"],
        "chunk_index": int(row["chunk_index"]),
        "status": row["status"],
        "payload": payload,
        "total_samples": int(payload.get("samples", row["workload_total_samples"] or 0)),
        "total_chunks": int(row["workload_total_chunks"]) if row["workload_total_chunks"] is not None else None,
    }


def _infer_complexity(workload_type: str, total_samples: Optional[int], req_ram_gb: float, priority: int) -> str:
    if workload_type in ("matrix_benchmark", "prime_range_sieve") or req_ram_gb >= 2.0:
        if (total_samples and total_samples >= 300_000) or req_ram_gb >= 4.0 or priority >= 8:
            return "high"
        return "moderate"
    if total_samples and total_samples >= 1_000_000:
        return "high"
    if (total_samples and total_samples >= 250_000) or priority >= 7:
        return "moderate"
    return "low"


def _infer_cpu_cores(complexity: str, workload_type: str) -> int:
    if complexity == "high" or workload_type == "matrix_benchmark":
        return 4
    if complexity == "moderate":
        return 2
    return 1


def _build_task_profile(req: AllocationRecommendRequest) -> TaskRequirementProfile:
    field_sources: list[RequirementSource] = []
    missing_fields: list[str] = []

    if req.task_id:
        task_rec = _fetch_task_record(req.task_id.strip())
        if not task_rec:
            raise ValueError(f"Task '{req.task_id}' was not found in the coordinator database.")
        source_kind = "task"
        source_id = task_rec["id"]
        workload_type = req.workload_type or task_rec["workload_type"]
        default_name = f"{task_rec['workload_name']} · Chunk #{task_rec['chunk_index']}"
        task_name = req.task_name.strip() if req.task_name and req.task_name.strip() else default_name
        priority = req.priority if req.priority is not None else task_rec["workload_priority"]
        total_samples = task_rec["total_samples"] or None
        total_chunks = task_rec["total_chunks"]
        current_status = task_rec["status"]

        field_sources.append(RequirementSource(field="task_name", source="user_input" if req.task_name else "database", note="Derived from tasks/workloads table." if not req.task_name else "Overridden by user input."))
        field_sources.append(RequirementSource(field="workload_type", source="user_input" if req.workload_type else "database", note=f"Task workload type: {workload_type}."))
        field_sources.append(RequirementSource(field="priority", source="user_input" if req.priority is not None else "database", note="Inherited from parent workload priority." if req.priority is None else "Overridden by user input."))
    elif req.workload_id:
        wl = get_workload_detail(req.workload_id.strip())
        if not wl:
            raise ValueError(f"Workload '{req.workload_id}' was not found in the coordinator database.")
        source_kind = "workload"
        source_id = wl["id"]
        workload_type = req.workload_type or wl["workload_type"]
        task_name = req.task_name.strip() if req.task_name and req.task_name.strip() else wl["name"]
        priority = req.priority if req.priority is not None else int(wl["priority"])
        total_samples = int(wl["total_samples"]) if wl.get("total_samples") else None
        total_chunks = int(wl["total_chunks"]) if wl.get("total_chunks") else None
        current_status = wl["status"]

        field_sources.append(RequirementSource(field="task_name", source="user_input" if req.task_name else "database", note="Derived from workloads table." if not req.task_name else "Overridden by user input."))
        field_sources.append(RequirementSource(field="workload_type", source="user_input" if req.workload_type else "database", note=f"Workload type: {workload_type}."))
        field_sources.append(RequirementSource(field="priority", source="user_input" if req.priority is not None else "database", note="Read from workload record." if req.priority is None else "Overridden by user input."))
    else:
        source_kind = "custom"
        source_id = None
        workload_type = (req.workload_type or "monte_carlo_pi").strip()
        task_name = req.task_name.strip() if req.task_name and req.task_name.strip() else f"Custom {workload_type} task"
        priority = req.priority if req.priority is not None else 5
        total_samples = None
        total_chunks = None
        current_status = None

        field_sources.append(RequirementSource(field="task_name", source="user_input" if req.task_name else "estimated", note="Custom task specification." if req.task_name else "Default label assigned because no task name was provided."))
        field_sources.append(RequirementSource(field="workload_type", source="user_input" if req.workload_type else "scheduler_default", note=f"Workload type: {workload_type}."))
        field_sources.append(RequirementSource(field="priority", source="user_input" if req.priority is not None else "scheduler_default", note="User-specified priority." if req.priority is not None else "Defaulted to medium priority (5/10)."))

    # RAM requirement: user input or existing scheduler minimum
    if req.required_ram_gb is not None:
        required_ram_gb = round(float(req.required_ram_gb), 2)
        field_sources.append(RequirementSource(field="required_ram_gb", source="user_input", note="Explicitly provided RAM requirement."))
    elif workload_type in WORKLOAD_MIN_RAM_GB:
        required_ram_gb = round(float(WORKLOAD_MIN_RAM_GB[workload_type]), 2)
        field_sources.append(RequirementSource(field="required_ram_gb", source="scheduler_default", note=f"From scheduler WORKLOAD_MIN_RAM_GB['{workload_type}']."))
    else:
        required_ram_gb = 0.5
        field_sources.append(RequirementSource(field="required_ram_gb", source="estimated", note="Unknown workload type; conservative 0.5 GB minimum assumed."))
        missing_fields.append("required_ram_gb (estimated from fallback default)")

    # Complexity & CPU core requirement
    complexity = req.complexity_hint or _infer_complexity(workload_type, total_samples, required_ram_gb, priority)
    field_sources.append(
        RequirementSource(
            field="complexity",
            source="user_input" if req.complexity_hint else "estimated",
            note="Provided directly." if req.complexity_hint else "Inferred from workload type, sample count, RAM demand, and priority.",
        )
    )
    if req.estimated_cpu_cores is not None:
        estimated_cpu_cores = int(req.estimated_cpu_cores)
        field_sources.append(RequirementSource(field="estimated_cpu_cores", source="user_input", note="Explicitly provided logical core target."))
    else:
        estimated_cpu_cores = _infer_cpu_cores(complexity, workload_type)
        field_sources.append(RequirementSource(field="estimated_cpu_cores", source="estimated", note="Not stored on task records; inferred from workload complexity."))
        missing_fields.append("estimated_cpu_cores (not stored in database)")

    # Expected duration is not stored in existing DB schema
    if req.estimated_duration_sec is not None:
        estimated_duration_sec: Optional[float] = round(float(req.estimated_duration_sec), 1)
        field_sources.append(RequirementSource(field="estimated_duration_sec", source="user_input", note="Explicitly provided duration estimate."))
    else:
        estimated_duration_sec = None
        field_sources.append(RequirementSource(field="estimated_duration_sec", source="unavailable", note="Execution duration estimate is not recorded in task metadata."))
        missing_fields.append("estimated_duration_sec (unavailable)")

    return TaskRequirementProfile(
        source_kind=source_kind,
        source_id=source_id,
        task_name=task_name,
        workload_type=workload_type,
        priority=priority,
        required_ram_gb=required_ram_gb,
        estimated_cpu_cores=estimated_cpu_cores,
        estimated_duration_sec=estimated_duration_sec,
        complexity=complexity,  # type: ignore[arg-type]
        total_samples=total_samples,
        total_chunks=total_chunks,
        current_status=current_status,
        field_sources=field_sources,
        missing_fields=missing_fields,
    )


def _evaluate_and_rank_devices(
    devices: list[dict[str, Any]],
    profile: TaskRequirementProfile,
    constraints: GlobalConstraintsSnapshot,
) -> tuple[list[DeviceEvaluation], list[ExcludedDevice]]:
    """
    Deterministic safety filtering + normalized 0-100 suitability scoring.
    Pure function: never mutates devices or database records.
    """
    eligible: list[tuple[float, DeviceEvaluation]] = []
    excluded: list[ExcludedDevice] = []

    for dev in devices:
        reasons: list[str] = []
        status = str(dev.get("status", "offline"))
        availability = str(dev.get("availability", "paused"))
        cpu_cores = int(dev.get("cpu_cores", 0) or 0)
        cpu_usage = float(dev.get("cpu_usage_pct", 0.0) or 0.0)
        total_ram = float(dev.get("total_ram_gb", 0.0) or 0.0)
        avail_ram = float(dev.get("available_ram_gb", 0.0) or 0.0)
        active_tasks = int(dev.get("active_tasks", 0) or 0)
        max_tasks = int(dev.get("max_concurrent_tasks", 0) or 0)
        completed_cnt = int(dev.get("total_tasks_completed", 0) or 0)

        # Mandatory safety & availability gates
        if status == "offline":
            reasons.append("Device is currently offline (heartbeat missing or disconnected).")
        if availability != "available":
            reasons.append(f"Device availability is '{availability}' (must be 'available').")
        if max_tasks <= 0 or active_tasks >= max_tasks:
            reasons.append(f"No free task slots ({active_tasks}/{max_tasks} active).")
        if avail_ram < profile.required_ram_gb:
            reasons.append(
                f"Available RAM ({avail_ram:.2f} GB) is below task minimum ({profile.required_ram_gb:.2f} GB)."
            )
        ram_after_task = avail_ram - profile.required_ram_gb
        if avail_ram >= profile.required_ram_gb and ram_after_task < constraints.min_free_ram_gb:
            reasons.append(
                f"Running this task would leave {ram_after_task:.2f} GB free RAM, below global reserve ({constraints.min_free_ram_gb:.2f} GB)."
            )
        if cpu_usage >= constraints.max_cpu_allocation_pct:
            reasons.append(
                f"Current CPU utilization ({cpu_usage:.1f}%) meets or exceeds global allocation limit ({constraints.max_cpu_allocation_pct:.0f}%)."
            )

        if reasons:
            excluded.append(
                ExcludedDevice(
                    device_id=dev["id"],
                    device_name=dev["name"],
                    status=status,
                    availability=availability,
                    cpu_usage_pct=round(cpu_usage, 1),
                    available_ram_gb=round(avail_ram, 2),
                    active_tasks=active_tasks,
                    max_concurrent_tasks=max_tasks,
                    reasons=reasons,
                )
            )
            continue

        # Normalized 0–100 component scores
        # 1. CPU headroom (30 pts)
        cpu_headroom_ratio = max(0.0, min(1.0, (100.0 - cpu_usage) / 100.0))
        cpu_headroom_score = round(cpu_headroom_ratio * 30.0, 2)

        # 2. Core capacity vs task core target (20 pts)
        core_ratio = min(1.5, cpu_cores / max(1, profile.estimated_cpu_cores))
        core_capacity_score = round((core_ratio / 1.5) * 20.0, 2)

        # 3. RAM fit & headroom above required + global reserve (20 pts)
        needed_total_ram = max(0.25, profile.required_ram_gb + constraints.min_free_ram_gb)
        ram_surplus_ratio = max(0.0, min(1.0, (avail_ram - needed_total_ram) / max(needed_total_ram, 4.0)))
        ram_fit_score = round((0.45 + 0.55 * ram_surplus_ratio) * 20.0, 2)

        # 4. Task slot availability (15 pts)
        free_slots = max_tasks - active_tasks
        slot_ratio = free_slots / max(1, max_tasks)
        slot_availability_score = round(slot_ratio * 15.0, 2)

        # 5. Reliability based strictly on persisted completed task count (5 pts)
        # Note: 0 completed tasks gets neutral 0 bonus (never fabricated reliability)
        reliability_score = round(min(5.0, (completed_cnt / 10.0) * 5.0), 2) if completed_cnt > 0 else 0.0

        # 6. Priority alignment bonus (10 pts): high-priority tasks favor lower-load, multi-core idle nodes
        priority_weight = profile.priority / 10.0
        idle_bonus = 1.0 if (status == "online" and active_tasks == 0) else 0.35
        priority_alignment_score = round(
            priority_weight * (0.6 * cpu_headroom_ratio + 0.4 * idle_bonus) * 10.0,
            2,
        )

        total_score = round(
            min(
                100.0,
                cpu_headroom_score
                + core_capacity_score
                + ram_fit_score
                + slot_availability_score
                + reliability_score
                + priority_alignment_score,
            ),
            1,
        )

        evaluation = DeviceEvaluation(
            device_id=dev["id"],
            device_name=dev["name"],
            contributor_name=dev["contributor_name"],
            status=status,
            availability=availability,
            cpu_cores=cpu_cores,
            cpu_usage_pct=round(cpu_usage, 1),
            available_ram_gb=round(avail_ram, 2),
            total_ram_gb=round(total_ram, 2),
            active_tasks=active_tasks,
            max_concurrent_tasks=max_tasks,
            total_tasks_completed=completed_cnt,
            last_heartbeat=str(dev.get("last_heartbeat", "")),
            suitability_score=total_score,
            score_breakdown=ScoreBreakdown(
                cpu_headroom_score=cpu_headroom_score,
                core_capacity_score=core_capacity_score,
                ram_fit_score=ram_fit_score,
                slot_availability_score=slot_availability_score,
                reliability_score=reliability_score,
                priority_alignment_score=priority_alignment_score,
                total_score=total_score,
            ),
            rank=0,
            unavailable_metrics=[
                "battery_status (not reported by worker agent)",
                "network_latency_ms (not measured)",
                "gpu_metrics (CPU-only worker telemetry)",
            ],
        )
        eligible.append((total_score, evaluation))

    # Deterministic tie-breaking: score desc, CPU usage asc, available RAM desc, device_id asc
    eligible.sort(
        key=lambda item: (
            -item[0],
            item[1].cpu_usage_pct,
            -item[1].available_ram_gb,
            item[1].device_id,
        )
    )

    ranked: list[DeviceEvaluation] = []
    top = eligible[0][1] if eligible else None
    for idx, (_score, ev) in enumerate(eligible):
        ev.rank = idx + 1
        if idx > 0 and top is not None:
            gap = round(top.suitability_score - ev.suitability_score, 1)
            reasons_lower: list[str] = []
            if ev.cpu_usage_pct > top.cpu_usage_pct + 2.0:
                reasons_lower.append(f"higher CPU load ({ev.cpu_usage_pct:.1f}% vs {top.cpu_usage_pct:.1f}%)")
            if ev.available_ram_gb < top.available_ram_gb - 0.5:
                reasons_lower.append(f"less free RAM ({ev.available_ram_gb:.2f} vs {top.available_ram_gb:.2f} GB)")
            if ev.cpu_cores < top.cpu_cores:
                reasons_lower.append(f"fewer logical cores ({ev.cpu_cores} vs {top.cpu_cores})")
            if ev.active_tasks > top.active_tasks:
                reasons_lower.append(f"more active tasks ({ev.active_tasks} vs {top.active_tasks})")
            if not reasons_lower:
                reasons_lower.append("lower composite headroom score")
            ev.lower_rank_reason = f"Scored {gap:.1f} pts lower than {top.device_name}: " + "; ".join(reasons_lower) + "."
        ranked.append(ev)

    return ranked, excluded


def _extract_json_object(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_match = re.search(r"(\{.*\})", cleaned, flags=re.DOTALL)
        if brace_match:
            cleaned = brace_match.group(1)
    parsed = json.loads(cleaned)
    if not isinstance(parsed, dict):
        raise ValueError("AI response JSON root is not an object.")
    return parsed


def _call_gemini_explanation(
    profile: TaskRequirementProfile,
    constraints: GlobalConstraintsSnapshot,
    ranked: list[DeviceEvaluation],
    excluded: list[ExcludedDevice],
) -> AIExplanation:
    api_key = _get_gemini_api_key()
    model = _get_gemini_model()
    timeout_sec = _get_timeout_sec()

    if not api_key:
        return AIExplanation(
            status="unavailable",
            model=model,
            error_message=(
                "GEMINI_API_KEY is not configured on the backend server. "
                "Deterministic resource filtering and scoring remain active."
            ),
        )

    eligible_ids = {d.device_id for d in ranked}
    top = ranked[0]

    context_payload = {
        "task": {
            "name": profile.task_name,
            "workload_type": profile.workload_type,
            "priority_1_to_10": profile.priority,
            "complexity": profile.complexity,
            "required_ram_gb": profile.required_ram_gb,
            "estimated_cpu_cores": profile.estimated_cpu_cores,
            "estimated_duration_sec": profile.estimated_duration_sec,
            "missing_fields": profile.missing_fields,
        },
        "global_constraints": {
            "max_cpu_allocation_pct": constraints.max_cpu_allocation_pct,
            "min_free_ram_gb": constraints.min_free_ram_gb,
            "pause_on_battery_setting": constraints.pause_on_battery,
            "battery_telemetry": "unavailable",
        },
        "eligible_devices_ranked": [
            {
                "device_id": d.device_id,
                "device_name": d.device_name,
                "rank": d.rank,
                "suitability_score": d.suitability_score,
                "status": d.status,
                "availability": d.availability,
                "cpu_cores": d.cpu_cores,
                "cpu_usage_pct": d.cpu_usage_pct,
                "available_ram_gb": d.available_ram_gb,
                "total_ram_gb": d.total_ram_gb,
                "active_tasks": d.active_tasks,
                "max_concurrent_tasks": d.max_concurrent_tasks,
                "total_tasks_completed": d.total_tasks_completed,
                "lower_rank_reason": d.lower_rank_reason,
            }
            for d in ranked[:8]
        ],
        "excluded_devices_summary": [
            {"device_id": e.device_id, "device_name": e.device_name, "reasons": e.reasons}
            for e in excluded[:10]
        ],
    }

    system_instruction = (
        "You are AKSHAYA Intelligence, a strictly factual, read-only distributed computing allocation advisor. "
        "Explain ONLY using the exact JSON metrics supplied. NEVER invent device metrics, battery percentages, "
        "temperatures, GPU stats, latency, or completion histories. Explicitly mention when battery telemetry "
        "or task duration estimates are unavailable. Recommend ONLY device IDs present in eligible_devices_ranked. "
        "Respond with valid JSON ONLY matching this schema: "
        '{"recommended_device_id": string, "summary": string, "rationale_points": string[], '
        '"alternative_notes": {device_id: string}, "caveats": string[]}.'
    )

    prompt = (
        "Analyze the eligible ranked devices for this task and provide a concise, grounded explanation "
        "of why the top device is recommended, brief trade-off notes for alternatives, and honest caveats "
        "for missing telemetry. Keep summary to 2-3 sentences and each bullet concise.\n\n"
        f"DATA:\n{json.dumps(context_payload, indent=2)}"
    )

    t0 = time.monotonic()
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(headers={"User-Agent": "aistudio-build"}),
        )
        interaction = client.interactions.create(
            model=model,
            system_instruction=system_instruction,
            input=prompt,
            generation_config={"thinking_level": "minimal"},
            store=False,
            timeout=timeout_sec,
        )
        latency_ms = round((time.monotonic() - t0) * 1000.0, 1)

        text_parts: list[str] = []
        output_text = getattr(interaction, "output_text", None)
        if isinstance(output_text, str) and output_text.strip():
            text_parts.append(output_text)
        else:
            for step in getattr(interaction, "steps", None) or []:
                if getattr(step, "type", None) == "model_output":
                    for part in getattr(step, "content", None) or []:
                        txt = getattr(part, "text", None)
                        if isinstance(txt, str) and txt.strip():
                            text_parts.append(txt)
        if not text_parts:
            for out in getattr(interaction, "outputs", None) or []:
                txt = getattr(out, "text", None)
                if isinstance(txt, str) and txt.strip():
                    text_parts.append(txt)
        raw_text = "\n".join(text_parts).strip()
        if not raw_text:
            raise ValueError("Gemini returned an empty response payload.")

        parsed = _extract_json_object(raw_text)
        summary = str(parsed.get("summary", "")).strip()
        if not summary:
            raise ValueError("Gemini JSON response omitted required 'summary' field.")

        ai_rec_id = str(parsed.get("recommended_device_id", "")).strip() or None
        if ai_rec_id is not None and ai_rec_id not in eligible_ids:
            raise ValueError(
                f"AI referenced an ineligible or unknown device ID ('{ai_rec_id}'); output rejected for safety."
            )

        # Keep alternative notes strictly restricted to eligible devices
        raw_alt_notes = parsed.get("alternative_notes") or {}
        safe_alt_notes: dict[str, str] = {}
        if isinstance(raw_alt_notes, dict):
            for dev_id, note in raw_alt_notes.items():
                if str(dev_id) in eligible_ids and isinstance(note, str) and note.strip():
                    safe_alt_notes[str(dev_id)] = note.strip()[:320]

        rationale_points = [
            str(item).strip()[:320]
            for item in (parsed.get("rationale_points") or [])
            if isinstance(item, str) and item.strip()
        ][:6]

        caveats = [
            str(item).strip()[:320]
            for item in (parsed.get("caveats") or [])
            if isinstance(item, str) and item.strip()
        ][:5]

        # If AI picked a different eligible device than deterministic #1, flag it transparently
        if ai_rec_id and ai_rec_id != top.device_id:
            caveats.insert(
                0,
                f"Note: AI highlighted eligible device '{ai_rec_id}', while deterministic scoring ranked '{top.device_id}' #1.",
            )

        return AIExplanation(
            status="available",
            model=model,
            latency_ms=latency_ms,
            summary=summary[:1000],
            recommended_device_id=ai_rec_id or top.device_id,
            rationale_points=rationale_points,
            alternative_notes=safe_alt_notes,
            caveats=caveats,
        )
    except Exception as exc:
        latency_ms = round((time.monotonic() - t0) * 1000.0, 1)
        exc_name = type(exc).__name__
        exc_msg = str(exc)
        # Never leak secrets or raw headers in error strings
        if api_key and api_key in exc_msg:
            exc_msg = exc_msg.replace(api_key, "[REDACTED]")
        if len(exc_msg) > 260:
            exc_msg = exc_msg[:260] + "..."
        return AIExplanation(
            status="error",
            model=model,
            latency_ms=latency_ms,
            error_message=f"Gemini reasoning unavailable ({exc_name}: {exc_msg}). Showing deterministic ranking only.",
        )


def generate_allocation_recommendation(req: AllocationRecommendRequest) -> AllocationRecommendationResponse:
    """
    Main read-only entry point:
    1. Build grounded task requirement profile (DB + optional user inputs).
    2. Read live devices and global settings from SQLite.
    3. Apply hard safety filters and deterministic suitability ranking.
    4. Optionally request grounded explanation from Gemini API server-side.
    """
    profile = _build_task_profile(req)
    devices = list_devices()
    settings = get_all_settings()
    prefs = settings.get("device_preferences", {})

    constraints = GlobalConstraintsSnapshot(
        max_cpu_allocation_pct=float(prefs.get("max_cpu_allocation_pct", 80)),
        min_free_ram_gb=float(prefs.get("min_free_ram_gb", 1.0)),
        pause_on_battery=bool(prefs.get("pause_on_battery", True)),
        pause_on_battery_enforced=False,
    )

    ranked, excluded = _evaluate_and_rank_devices(devices, profile, constraints)
    ranking_method = (
        "Deterministic resource-safety filter + weighted suitability scoring "
        "(CPU headroom 30, cores 20, RAM fit 20, task slots 15, priority alignment 10, verified task history 5)."
    )

    if not ranked:
        if not devices:
            unavail_msg = (
                "No computing devices are currently registered with the coordinator. "
                "Register or start a worker agent to evaluate suitable hardware."
            )
        else:
            unavail_msg = (
                f"None of the {len(devices)} registered device(s) currently meet mandatory "
                "availability, task-slot, RAM, or CPU allocation safety requirements for this task."
            )
        return AllocationRecommendationResponse(
            recommendation_status="no_suitable_device",
            read_only_notice=READ_ONLY_NOTICE,
            generated_at=utc_now_iso(),
            task_profile=profile,
            constraints=constraints,
            total_devices_evaluated=len(devices),
            eligible_device_count=0,
            recommended_device=None,
            alternatives=[],
            excluded_devices=excluded,
            ranking_method=ranking_method,
            ai_explanation=AIExplanation(
                status="skipped",
                model=_get_gemini_model(),
                error_message="AI explanation skipped because no eligible devices passed safety filtering.",
            ),
            unavailable_resources_message=unavail_msg,
        )

    if req.include_ai_explanation:
        ai_explanation = _call_gemini_explanation(profile, constraints, ranked, excluded)
    else:
        ai_explanation = AIExplanation(
            status="skipped",
            model=_get_gemini_model(),
            error_message="AI explanation disabled for this request.",
        )

    return AllocationRecommendationResponse(
        recommendation_status="recommended",
        read_only_notice=READ_ONLY_NOTICE,
        generated_at=utc_now_iso(),
        task_profile=profile,
        constraints=constraints,
        total_devices_evaluated=len(devices),
        eligible_device_count=len(ranked),
        recommended_device=ranked[0],
        alternatives=ranked[1:],
        excluded_devices=excluded,
        ranking_method=ranking_method,
        ai_explanation=ai_explanation,
    )
