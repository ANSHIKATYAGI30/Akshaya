import json
import math
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from app.database.db import db_session, utc_now_iso
from app.models.schemas import (
    TaskFailureSubmitRequest,
    TaskResultSubmitRequest,
    WorkloadCreateRequest,
)
from app.scheduler.scheduler import is_device_eligible_for_task, select_best_workers
from app.services.activity_logger import record_activity_sync
from app.services.contribution_service import record_contribution_sync
from app.services.device_manager import get_device, list_devices
from app.services.result_aggregator import aggregate_workload_results, validate_chunk_result
from app.services.settings_service import get_application_setting
from app.websocket.manager import ws_manager


def _row_to_workload(row) -> dict[str, Any]:
    total = int(row["total_chunks"])
    completed = int(row["completed_chunks"])
    progress = round((completed / total) * 100.0, 1) if total > 0 else 0.0
    return {
        "id": row["id"],
        "name": row["name"],
        "workload_type": row["workload_type"],
        "submitted_by": row["submitted_by"],
        "priority": row["priority"],
        "status": row["status"],
        "total_samples": row["total_samples"],
        "chunk_size": row["chunk_size"],
        "total_chunks": total,
        "completed_chunks": completed,
        "failed_chunks": row["failed_chunks"],
        "progress_pct": progress,
        "parameters": json.loads(row["parameters_json"]) if row["parameters_json"] else {},
        "result": json.loads(row["result_json"]) if row["result_json"] else None,
        "error_message": row["error_message"],
        "created_at": row["created_at"],
        "started_at": row["started_at"],
        "completed_at": row["completed_at"],
    }


def _row_to_task(row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "workload_id": row["workload_id"],
        "workload_name": row["workload_name"] if "workload_name" in row.keys() else None,
        "chunk_index": row["chunk_index"],
        "workload_type": row["workload_type"],
        "payload": json.loads(row["payload_json"]) if row["payload_json"] else {},
        "status": row["status"],
        "assigned_device_id": row["assigned_device_id"],
        "assigned_device_name": row["assigned_device_name"] if "assigned_device_name" in row.keys() else None,
        "lease_expires_at": row["lease_expires_at"],
        "attempts": row["attempts"],
        "max_attempts": row["max_attempts"],
        "execution_ms": round(float(row["execution_ms"]), 2) if row["execution_ms"] is not None else None,
        "result": json.loads(row["result_json"]) if row["result_json"] else None,
        "error_message": row["error_message"],
        "created_at": row["created_at"],
        "assigned_at": row["assigned_at"],
        "completed_at": row["completed_at"],
    }


def list_workloads(status: Optional[str] = None) -> list[dict[str, Any]]:
    with db_session() as conn:
        if status and status != "all":
            rows = conn.execute(
                "SELECT * FROM workloads WHERE status = ? ORDER BY created_at DESC",
                (status,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM workloads ORDER BY created_at DESC").fetchall()
    return [_row_to_workload(r) for r in rows]


def get_workload_detail(workload_id: str) -> Optional[dict[str, Any]]:
    with db_session() as conn:
        w_row = conn.execute("SELECT * FROM workloads WHERE id = ?", (workload_id,)).fetchone()
        if not w_row:
            return None
        t_rows = conn.execute(
            """
            SELECT t.*, w.name AS workload_name, d.name AS assigned_device_name
            FROM tasks t
            LEFT JOIN workloads w ON w.id = t.workload_id
            LEFT JOIN devices d ON d.id = t.assigned_device_id
            WHERE t.workload_id = ?
            ORDER BY t.chunk_index ASC
            """,
            (workload_id,),
        ).fetchall()
    workload = _row_to_workload(w_row)
    tasks = [_row_to_task(r) for r in t_rows]
    assigned_worker_ids = sorted({t["assigned_device_id"] for t in tasks if t["assigned_device_id"]})
    worker_map = {}
    for dev in list_devices():
        if dev["id"] in assigned_worker_ids:
            worker_map[dev["id"]] = dev
    workload["tasks"] = tasks
    workload["assigned_workers"] = list(worker_map.values())
    return workload


def list_tasks(status: Optional[str] = None, workload_id: Optional[str] = None, limit: int = 200) -> list[dict[str, Any]]:
    safe_limit = max(1, min(limit, 500))
    clauses = []
    params: list[Any] = []
    if status and status != "all":
        clauses.append("t.status = ?")
        params.append(status)
    if workload_id and workload_id != "all":
        clauses.append("t.workload_id = ?")
        params.append(workload_id)
    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params.append(safe_limit)

    with db_session() as conn:
        rows = conn.execute(
            f"""
            SELECT t.*, w.name AS workload_name, d.name AS assigned_device_name
            FROM tasks t
            LEFT JOIN workloads w ON w.id = t.workload_id
            LEFT JOIN devices d ON d.id = t.assigned_device_id
            {where_sql}
            ORDER BY t.created_at DESC, t.chunk_index ASC
            LIMIT ?
            """,
            tuple(params),
        ).fetchall()
    return [_row_to_task(r) for r in rows]


async def create_workload(req: WorkloadCreateRequest) -> dict[str, Any]:
    workload_id = f"wl-{uuid.uuid4().hex[:8]}"
    now = utc_now_iso()
    chunk_size = min(req.chunk_size, req.total_samples)
    total_chunks = max(1, math.ceil(req.total_samples / chunk_size))
    # Cap chunks at 200 to keep SQLite and UI crisp
    if total_chunks > 200:
        chunk_size = math.ceil(req.total_samples / 200)
        total_chunks = math.ceil(req.total_samples / chunk_size)

    max_attempts = int(get_application_setting("default_max_attempts", 3))

    # Build safe, deterministic chunk payloads
    tasks_to_insert = []
    remaining = req.total_samples
    cursor = 2
    for idx in range(total_chunks):
        count = min(chunk_size, remaining)
        remaining -= count
        payload: dict[str, Any] = {
            "chunk_index": idx,
            "samples": count,
            "seed": abs(hash(f"{workload_id}-{idx}")) % (2**31 - 1),
            **req.parameters,
        }
        if req.workload_type == "prime_range_sieve":
            payload["range_start"] = cursor
            payload["range_end"] = cursor + count
            cursor = payload["range_end"] + 1
        elif req.workload_type == "matrix_benchmark":
            payload["matrix_dim"] = int(req.parameters.get("matrix_dim", 64))
            payload["iterations"] = max(1, count // 5000)

        tasks_to_insert.append((f"tsk-{workload_id[3:]}-{idx:03d}", idx, json.dumps(payload)))

    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO workloads (
                id, name, workload_type, submitted_by, priority, status,
                total_samples, chunk_size, total_chunks, completed_chunks, failed_chunks,
                parameters_json, created_at
            ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, 0, ?, ?)
            """,
            (
                workload_id,
                req.name,
                req.workload_type,
                req.submitted_by,
                req.priority,
                req.total_samples,
                chunk_size,
                total_chunks,
                json.dumps(req.parameters),
                now,
            ),
        )
        for task_id, idx, payload_json in tasks_to_insert:
            conn.execute(
                """
                INSERT INTO tasks (
                    id, workload_id, chunk_index, workload_type, payload_json,
                    status, attempts, max_attempts, created_at
                ) VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)
                """,
                (task_id, workload_id, idx, req.workload_type, payload_json, max_attempts, now),
            )
        activity = record_activity_sync(
            conn,
            "workload_submitted",
            "user",
            req.submitted_by,
            f"Submitted workload '{req.name}' ({req.workload_type}) partitioned into {total_chunks} tasks.",
            {"workload_id": workload_id, "total_samples": req.total_samples, "total_chunks": total_chunks},
        )

    await schedule_pending_tasks()
    detail = get_workload_detail(workload_id)
    assert detail is not None
    await ws_manager.broadcast("workload:created", detail)
    await ws_manager.broadcast("activity:logged", activity)
    return detail


async def schedule_pending_tasks() -> int:
    """Resource-aware scheduler pass: pre-assigns pending tasks to highest-scoring available workers."""
    lease_sec = int(get_application_setting("task_lease_duration_sec", 20))
    devices = list_devices()
    assigned_events: list[tuple[dict[str, Any], dict[str, Any]]] = []

    with db_session() as conn:
        pending_rows = conn.execute(
            """
            SELECT t.*, w.priority, w.name AS workload_name
            FROM tasks t
            JOIN workloads w ON w.id = t.workload_id
            WHERE t.status = 'pending' AND w.status IN ('pending', 'running')
            ORDER BY w.priority DESC, t.created_at ASC, t.chunk_index ASC
            LIMIT 50
            """
        ).fetchall()

        if not pending_rows:
            return 0

        # Track mutable slot allocations during this scheduling pass
        dev_slots = {d["id"]: dict(d) for d in devices}
        now = utc_now_iso()
        lease_until = (datetime.now(timezone.utc) + timedelta(seconds=lease_sec)).isoformat()

        for row in pending_rows:
            candidates = select_best_workers(list(dev_slots.values()), row["workload_type"], max_assignments=1)
            if not candidates:
                break
            chosen = candidates[0]
            dev_id = chosen["id"]
            dev_slots[dev_id]["active_tasks"] += 1

            conn.execute(
                """
                UPDATE tasks
                SET status = 'assigned', assigned_device_id = ?, lease_expires_at = ?,
                    attempts = attempts + 1, assigned_at = ?
                WHERE id = ? AND status = 'pending'
                """,
                (dev_id, lease_until, now, row["id"]),
            )
            conn.execute(
                """
                UPDATE workloads
                SET status = 'running', started_at = COALESCE(started_at, ?)
                WHERE id = ? AND status = 'pending'
                """,
                (now, row["workload_id"]),
            )
            conn.execute("UPDATE devices SET status = 'busy' WHERE id = ? AND status = 'online'", (dev_id,))
            act = record_activity_sync(
                conn,
                "task_assigned",
                "scheduler",
                dev_id,
                f"Scheduled chunk #{row['chunk_index']} of '{row['workload_name']}' to '{chosen['name']}'.",
                {"task_id": row["id"], "workload_id": row["workload_id"], "device_id": dev_id},
            )
            assigned_events.append(({"task_id": row["id"], "workload_id": row["workload_id"], "device_id": dev_id}, act))

    for info, act in assigned_events:
        dev = get_device(info["device_id"])
        if dev:
            await ws_manager.broadcast("device:updated", dev)
        await ws_manager.broadcast("activity:logged", act)

    if assigned_events:
        tasks_snapshot = list_tasks(limit=50)
        await ws_manager.broadcast("tasks:batch_updated", {"tasks": tasks_snapshot})

    return len(assigned_events)


async def poll_task_for_device(device_id: str) -> Optional[dict[str, Any]]:
    """Worker polls for an assigned task or claims a pending task if resource-eligible."""
    device = get_device(device_id)
    if not device or device["status"] == "offline" or device["availability"] != "available":
        return None

    lease_sec = int(get_application_setting("task_lease_duration_sec", 20))
    now = utc_now_iso()
    lease_until = (datetime.now(timezone.utc) + timedelta(seconds=lease_sec)).isoformat()
    task_out: Optional[dict[str, Any]] = None
    activity_out: Optional[dict[str, Any]] = None

    with db_session() as conn:
        # 1. Check if scheduler already assigned a task to this device
        assigned = conn.execute(
            """
            SELECT t.*, w.name AS workload_name, d.name AS assigned_device_name
            FROM tasks t
            JOIN workloads w ON w.id = t.workload_id
            LEFT JOIN devices d ON d.id = t.assigned_device_id
            WHERE t.assigned_device_id = ? AND t.status = 'assigned'
            ORDER BY w.priority DESC, t.chunk_index ASC
            LIMIT 1
            """,
            (device_id,),
        ).fetchone()

        if assigned:
            conn.execute(
                """
                UPDATE tasks SET status = 'running', lease_expires_at = ?
                WHERE id = ?
                """,
                (lease_until, assigned["id"]),
            )
            conn.execute("UPDATE devices SET status = 'busy' WHERE id = ?", (device_id,))
            row = conn.execute(
                """
                SELECT t.*, w.name AS workload_name, d.name AS assigned_device_name
                FROM tasks t
                LEFT JOIN workloads w ON w.id = t.workload_id
                LEFT JOIN devices d ON d.id = t.assigned_device_id
                WHERE t.id = ?
                """,
                (assigned["id"],),
            ).fetchone()
            task_out = _row_to_task(row)
        else:
            # 2. Try claiming a pending task if device has capacity
            pending = conn.execute(
                """
                SELECT t.*, w.priority, w.name AS workload_name
                FROM tasks t
                JOIN workloads w ON w.id = t.workload_id
                WHERE t.status = 'pending' AND w.status IN ('pending', 'running')
                ORDER BY w.priority DESC, t.created_at ASC, t.chunk_index ASC
                LIMIT 1
                """
            ).fetchone()
            if pending and is_device_eligible_for_task(device, pending["workload_type"]):
                cur = conn.execute(
                    """
                    UPDATE tasks
                    SET status = 'running', assigned_device_id = ?, lease_expires_at = ?,
                        attempts = attempts + 1, assigned_at = ?
                    WHERE id = ? AND status = 'pending'
                    """,
                    (device_id, lease_until, now, pending["id"]),
                )
                if cur.rowcount > 0:
                    conn.execute(
                        """
                        UPDATE workloads
                        SET status = 'running', started_at = COALESCE(started_at, ?)
                        WHERE id = ? AND status = 'pending'
                        """,
                        (now, pending["workload_id"]),
                    )
                    conn.execute("UPDATE devices SET status = 'busy' WHERE id = ?", (device_id,))
                    activity_out = record_activity_sync(
                        conn,
                        "task_assigned",
                        "scheduler",
                        device_id,
                        f"Worker '{device['name']}' claimed chunk #{pending['chunk_index']} of '{pending['workload_name']}'.",
                        {"task_id": pending["id"], "workload_id": pending["workload_id"]},
                    )
                    row = conn.execute(
                        """
                        SELECT t.*, w.name AS workload_name, d.name AS assigned_device_name
                        FROM tasks t
                        LEFT JOIN workloads w ON w.id = t.workload_id
                        LEFT JOIN devices d ON d.id = t.assigned_device_id
                        WHERE t.id = ?
                        """,
                        (pending["id"],),
                    ).fetchone()
                    task_out = _row_to_task(row)

    if task_out:
        await ws_manager.broadcast("task:updated", task_out)
        updated_dev = get_device(device_id)
        if updated_dev:
            await ws_manager.broadcast("device:updated", updated_dev)
        if activity_out:
            await ws_manager.broadcast("activity:logged", activity_out)
    return task_out


async def submit_task_result(task_id: str, req: TaskResultSubmitRequest) -> dict[str, Any]:
    now = utc_now_iso()
    contribution = None
    workload_updated = None
    activities: list[dict[str, Any]] = []

    with db_session() as conn:
        t_row = conn.execute(
            """
            SELECT t.*, w.priority, w.name AS workload_name, w.parameters_json, w.workload_type AS w_type
            FROM tasks t
            JOIN workloads w ON w.id = t.workload_id
            WHERE t.id = ?
            """,
            (task_id,),
        ).fetchone()
        if not t_row:
            raise ValueError("Task not found.")
        if t_row["status"] == "completed":
            return {"status": "already_completed", "task_id": task_id}
        if t_row["assigned_device_id"] != req.device_id:
            raise ValueError("Task lease belongs to a different worker.")

        payload = json.loads(t_row["payload_json"])
        valid, reason = validate_chunk_result(t_row["workload_type"], payload, req.result)
        if not valid:
            raise ValueError(f"Result validation failed: {reason}")

        dev_row = conn.execute("SELECT * FROM devices WHERE id = ?", (req.device_id,)).fetchone()
        if not dev_row:
            raise ValueError("Submitting device not found.")

        conn.execute(
            """
            UPDATE tasks
            SET status = 'completed', execution_ms = ?, result_json = ?,
                lease_expires_at = NULL, completed_at = ?, error_message = NULL
            WHERE id = ?
            """,
            (round(req.execution_ms, 2), json.dumps(req.result), now, task_id),
        )

        samples_processed = int(payload.get("samples", 10000))
        contribution = record_contribution_sync(
            conn,
            req.device_id,
            dev_row["contributor_name"],
            t_row["workload_id"],
            task_id,
            samples_processed,
            req.execution_ms,
            int(t_row["priority"]),
        )

        activities.append(
            record_activity_sync(
                conn,
                "task_completed",
                "device",
                req.device_id,
                f"'{dev_row['name']}' completed chunk #{t_row['chunk_index']} of '{t_row['workload_name']}' in {req.execution_ms:.0f} ms (+{contribution['compute_credits']:.2f} COMPUTE CREDITS).",
                {"task_id": task_id, "workload_id": t_row["workload_id"], "credits": contribution["compute_credits"]},
            )
        )

        # Update device status if no remaining active tasks
        rem_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM tasks WHERE assigned_device_id = ? AND status IN ('assigned', 'running')",
            (req.device_id,),
        ).fetchone()
        if rem_row and int(rem_row["cnt"]) == 0 and dev_row["status"] != "offline":
            conn.execute("UPDATE devices SET status = 'online' WHERE id = ?", (req.device_id,))

        # Update workload counts and aggregate if complete
        counts_row = conn.execute(
            """
            SELECT COUNT(*) AS total_cnt,
                   SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_cnt,
                   SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_cnt
            FROM tasks
            WHERE workload_id = ?
            """,
            (t_row["workload_id"],),
        ).fetchone()
        completed_cnt = int(counts_row["completed_cnt"] or 0)
        failed_cnt = int(counts_row["failed_cnt"] or 0)
        total_cnt = int(counts_row["total_cnt"] or 0)

        if completed_cnt + failed_cnt >= total_cnt and total_cnt > 0:
            if failed_cnt == 0:
                all_task_rows = conn.execute(
                    "SELECT * FROM tasks WHERE workload_id = ? ORDER BY chunk_index ASC",
                    (t_row["workload_id"],),
                ).fetchall()
                agg = aggregate_workload_results(
                    t_row["w_type"],
                    json.loads(t_row["parameters_json"] or "{}"),
                    all_task_rows,
                )
                conn.execute(
                    """
                    UPDATE workloads
                    SET status = 'completed', completed_chunks = ?, failed_chunks = ?,
                        result_json = ?, completed_at = ?
                    WHERE id = ?
                    """,
                    (completed_cnt, failed_cnt, json.dumps(agg), now, t_row["workload_id"]),
                )
                activities.append(
                    record_activity_sync(
                        conn,
                        "workload_completed",
                        "coordinator",
                        t_row["workload_id"],
                        f"Workload '{t_row['workload_name']}' completed and aggregated ({agg.get('primary_metric_label')}: {agg.get('primary_metric_value')}).",
                        {"workload_id": t_row["workload_id"], "result": agg},
                    )
                )
            else:
                conn.execute(
                    """
                    UPDATE workloads
                    SET status = 'failed', completed_chunks = ?, failed_chunks = ?,
                        error_message = ?, completed_at = ?
                    WHERE id = ?
                    """,
                    (completed_cnt, failed_cnt, f"{failed_cnt} chunk(s) exceeded max retry attempts.", now, t_row["workload_id"]),
                )
        else:
            conn.execute(
                "UPDATE workloads SET completed_chunks = ?, failed_chunks = ? WHERE id = ?",
                (completed_cnt, failed_cnt, t_row["workload_id"]),
            )

        updated_task_row = conn.execute(
            """
            SELECT t.*, w.name AS workload_name, d.name AS assigned_device_name
            FROM tasks t
            LEFT JOIN workloads w ON w.id = t.workload_id
            LEFT JOIN devices d ON d.id = t.assigned_device_id
            WHERE t.id = ?
            """,
            (task_id,),
        ).fetchone()
        task_out = _row_to_task(updated_task_row)
        w_row = conn.execute("SELECT * FROM workloads WHERE id = ?", (t_row["workload_id"],)).fetchone()
        workload_updated = _row_to_workload(w_row)

    await ws_manager.broadcast("task:updated", task_out)
    if workload_updated:
        await ws_manager.broadcast("workload:updated", workload_updated)
    if contribution:
        await ws_manager.broadcast("contribution:recorded", contribution)
    updated_dev = get_device(req.device_id)
    if updated_dev:
        await ws_manager.broadcast("device:updated", updated_dev)
    for act in activities:
        await ws_manager.broadcast("activity:logged", act)

    await schedule_pending_tasks()
    return {"status": "accepted", "contribution": contribution}


async def submit_task_failure(task_id: str, req: TaskFailureSubmitRequest) -> dict[str, Any]:
    now = utc_now_iso()
    activities: list[dict[str, Any]] = []
    with db_session() as conn:
        t_row = conn.execute(
            """
            SELECT t.*, w.name AS workload_name
            FROM tasks t
            JOIN workloads w ON w.id = t.workload_id
            WHERE t.id = ?
            """,
            (task_id,),
        ).fetchone()
        if not t_row:
            raise ValueError("Task not found.")

        if int(t_row["attempts"]) < int(t_row["max_attempts"]):
            conn.execute(
                """
                UPDATE tasks
                SET status = 'pending', assigned_device_id = NULL, lease_expires_at = NULL,
                    error_message = ?
                WHERE id = ?
                """,
                (req.error_message, task_id),
            )
            activities.append(
                record_activity_sync(
                    conn,
                    "task_retry",
                    "coordinator",
                    task_id,
                    f"Chunk #{t_row['chunk_index']} of '{t_row['workload_name']}' failed on worker ({req.error_message}). Queued for retry.",
                    {"task_id": task_id, "attempt": t_row["attempts"]},
                )
            )
        else:
            conn.execute(
                """
                UPDATE tasks
                SET status = 'failed', lease_expires_at = NULL, error_message = ?, completed_at = ?
                WHERE id = ?
                """,
                (req.error_message, now, task_id),
            )
            conn.execute(
                """
                UPDATE workloads
                SET failed_chunks = failed_chunks + 1
                WHERE id = ?
                """,
                (t_row["workload_id"],),
            )
            activities.append(
                record_activity_sync(
                    conn,
                    "task_failed",
                    "coordinator",
                    task_id,
                    f"Chunk #{t_row['chunk_index']} of '{t_row['workload_name']}' permanently failed after {t_row['attempts']} attempts.",
                    {"task_id": task_id},
                )
            )

    for act in activities:
        await ws_manager.broadcast("activity:logged", act)
    await schedule_pending_tasks()
    return {"status": "recorded"}


async def monitor_leases_and_heartbeats() -> None:
    """
    Periodic monitor that:
    1. Marks devices offline when heartbeat timeout is exceeded.
    2. Expires overdue task leases or tasks assigned to offline devices, retrying or failing them safely.
    """
    heartbeat_timeout = int(get_application_setting("heartbeat_timeout_sec", 12))
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    cutoff_iso = (now_dt - timedelta(seconds=heartbeat_timeout)).isoformat()

    updated_devices: list[dict[str, Any]] = []
    updated_tasks: list[dict[str, Any]] = []
    updated_workloads: list[dict[str, Any]] = []
    activities: list[dict[str, Any]] = []

    with db_session() as conn:
        stale_devs = conn.execute(
            """
            SELECT id, name FROM devices
            WHERE status IN ('online', 'busy') AND last_heartbeat < ?
            """,
            (cutoff_iso,),
        ).fetchall()

        for dev in stale_devs:
            conn.execute("UPDATE devices SET status = 'offline' WHERE id = ?", (dev["id"],))
            activities.append(
                record_activity_sync(
                    conn,
                    "worker_offline",
                    "monitor",
                    dev["id"],
                    f"Worker '{dev['name']}' missed heartbeat threshold ({heartbeat_timeout}s) and was marked offline.",
                    {"device_id": dev["id"]},
                )
            )

        # Find tasks whose lease expired OR assigned to an offline device
        expired_tasks = conn.execute(
            """
            SELECT t.*, w.name AS workload_name, d.status AS device_status, d.name AS device_name
            FROM tasks t
            JOIN workloads w ON w.id = t.workload_id
            LEFT JOIN devices d ON d.id = t.assigned_device_id
            WHERE t.status IN ('assigned', 'running')
              AND (
                  (t.lease_expires_at IS NOT NULL AND t.lease_expires_at < ?)
                  OR d.status = 'offline'
                  OR t.assigned_device_id IS NULL
              )
            """,
            (now_iso,),
        ).fetchall()

        affected_workloads: set[str] = set()
        for t in expired_tasks:
            affected_workloads.add(t["workload_id"])
            if int(t["attempts"]) < int(t["max_attempts"]):
                conn.execute(
                    """
                    UPDATE tasks
                    SET status = 'pending', assigned_device_id = NULL, lease_expires_at = NULL,
                        error_message = 'Lease expired or worker disconnected'
                    WHERE id = ?
                    """,
                    (t["id"],),
                )
                activities.append(
                    record_activity_sync(
                        conn,
                        "task_retry",
                        "monitor",
                        t["id"],
                        f"Lease expired for chunk #{t['chunk_index']} of '{t['workload_name']}' (was on '{t['device_name'] or 'unknown'}'). Re-queued for retry (attempt {t['attempts']}/{t['max_attempts']}).",
                        {"task_id": t["id"], "workload_id": t["workload_id"], "previous_device": t["assigned_device_id"]},
                    )
                )
            else:
                conn.execute(
                    """
                    UPDATE tasks
                    SET status = 'failed', lease_expires_at = NULL,
                        error_message = 'Max retry attempts exceeded after worker disconnection',
                        completed_at = ?
                    WHERE id = ?
                    """,
                    (now_iso, t["id"]),
                )
                activities.append(
                    record_activity_sync(
                        conn,
                        "task_failed",
                        "monitor",
                        t["id"],
                        f"Chunk #{t['chunk_index']} of '{t['workload_name']}' failed after exhausting {t['max_attempts']} attempts.",
                        {"task_id": t["id"], "workload_id": t["workload_id"]},
                    )
                )

        for wl_id in affected_workloads:
            cnts = conn.execute(
                """
                SELECT COUNT(*) AS total_cnt,
                       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS comp_cnt,
                       SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS fail_cnt
                FROM tasks WHERE workload_id = ?
                """,
                (wl_id,),
            ).fetchone()
            comp_cnt = int(cnts["comp_cnt"] or 0)
            fail_cnt = int(cnts["fail_cnt"] or 0)
            total_cnt = int(cnts["total_cnt"] or 0)
            if comp_cnt + fail_cnt >= total_cnt and fail_cnt > 0:
                conn.execute(
                    """
                    UPDATE workloads
                    SET status = 'failed', completed_chunks = ?, failed_chunks = ?,
                        error_message = ?, completed_at = ?
                    WHERE id = ?
                    """,
                    (comp_cnt, fail_cnt, f"{fail_cnt} chunk(s) failed.", now_iso, wl_id),
                )
            else:
                conn.execute(
                    "UPDATE workloads SET completed_chunks = ?, failed_chunks = ? WHERE id = ?",
                    (comp_cnt, fail_cnt, wl_id),
                )
            w_row = conn.execute("SELECT * FROM workloads WHERE id = ?", (wl_id,)).fetchone()
            if w_row:
                updated_workloads.append(_row_to_workload(w_row))

        for dev in stale_devs:
            d = get_device(dev["id"])
            if d:
                updated_devices.append(d)

        for t in expired_tasks:
            t_row = conn.execute(
                """
                SELECT t.*, w.name AS workload_name, d.name AS assigned_device_name
                FROM tasks t
                LEFT JOIN workloads w ON w.id = t.workload_id
                LEFT JOIN devices d ON d.id = t.assigned_device_id
                WHERE t.id = ?
                """,
                (t["id"],),
            ).fetchone()
            if t_row:
                updated_tasks.append(_row_to_task(t_row))

    for d in updated_devices:
        await ws_manager.broadcast("device:updated", d)
    for t_obj in updated_tasks:
        await ws_manager.broadcast("task:updated", t_obj)
    for w_obj in updated_workloads:
        await ws_manager.broadcast("workload:updated", w_obj)
    for act in activities:
        await ws_manager.broadcast("activity:logged", act)

    if expired_tasks:
        await schedule_pending_tasks()
