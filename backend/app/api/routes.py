from typing import Any, Optional
from fastapi import APIRouter, HTTPException, Query

from app.database.db import db_session
from app.models.schemas import (
    DeviceHeartbeatRequest,
    DeviceRegisterRequest,
    DeviceUpdateRequest,
    LocalWorkerSpawnRequest,
    SettingsUpdateRequest,
    TaskFailureSubmitRequest,
    TaskResultSubmitRequest,
    WorkloadCreateRequest,
)
from app.services.activity_logger import list_activity_logs
from app.services.contribution_service import get_contributions_summary
from app.services.device_manager import (
    delete_device,
    get_device,
    list_devices,
    mark_device_offline,
    record_heartbeat,
    register_device,
    update_device,
)
from app.services.settings_service import get_all_settings, update_settings
from app.services.task_manager import (
    create_workload,
    get_workload_detail,
    list_tasks,
    list_workloads,
    poll_task_for_device,
    schedule_pending_tasks,
    submit_task_failure,
    submit_task_result,
)
from app.services.worker_supervisor import (
    get_managed_worker_pids,
    spawn_local_worker,
    stop_local_worker,
)
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/api")

SUPPORTED_WORKLOAD_CATALOG = [
    {
        "type": "monte_carlo_pi",
        "title": "Monte Carlo Pi Estimation",
        "description": "Randomly samples unit-square coordinates across distributed chunks to estimate Pi via quarter-circle geometric probability.",
        "default_samples": 1_000_000,
        "default_chunk_size": 50_000,
        "parameters": {},
    },
    {
        "type": "monte_carlo_option_pricing",
        "title": "European Option Pricing (GBM)",
        "description": "Simulates Geometric Brownian Motion asset price paths to compute discounted European call option expectations and standard error.",
        "default_samples": 500_000,
        "default_chunk_size": 25_000,
        "parameters": {
            "spot_price": 100.0,
            "strike_price": 105.0,
            "rate": 0.045,
            "volatility": 0.22,
            "maturity_years": 1.0,
        },
    },
    {
        "type": "monte_carlo_integration",
        "title": "Definite Numerical Integration",
        "description": "Evaluates stochastic quadrature of f(x) = sin^2(x) * exp(-x/4) over a bounded domain across independent worker nodes.",
        "default_samples": 800_000,
        "default_chunk_size": 40_000,
        "parameters": {
            "lower_bound": 0.0,
            "upper_bound": 3.14159265,
        },
    },
    {
        "type": "prime_range_sieve",
        "title": "Distributed Prime Range Sieve",
        "description": "Partitions large integer intervals into independent blocks to count primes and identify the maximum prime per interval.",
        "default_samples": 400_000,
        "default_chunk_size": 25_000,
        "parameters": {},
    },
    {
        "type": "matrix_benchmark",
        "title": "Dense Matrix Norm Benchmark",
        "description": "Executes deterministic dense matrix multiply-accumulate iterations across worker nodes and aggregates Frobenius norms.",
        "default_samples": 200_000,
        "default_chunk_size": 20_000,
        "parameters": {
            "matrix_dim": 48,
        },
    },
]


@router.get("/health")
async def health_check() -> dict[str, Any]:
    return {"status": "ok", "ws_clients": ws_manager.client_count}


@router.get("/overview")
async def get_overview() -> dict[str, Any]:
    devices = list_devices()
    managed_pids = get_managed_worker_pids()
    for d in devices:
        d["local_pid"] = managed_pids.get(d["id"])

    online_devices = [d for d in devices if d["status"] in ("online", "busy")]
    busy_devices = [d for d in devices if d["status"] == "busy"]
    total_cores = sum(d["cpu_cores"] for d in online_devices)
    total_ram = sum(d["total_ram_gb"] for d in online_devices)
    avail_ram = sum(d["available_ram_gb"] for d in online_devices)

    avg_cpu = (
        round(sum(d["cpu_usage_pct"] for d in online_devices) / len(online_devices), 1)
        if online_devices
        else 0.0
    )
    active_slots = sum(d["active_tasks"] for d in online_devices)
    max_slots = sum(d["max_concurrent_tasks"] for d in online_devices)
    slot_util = round((active_slots / max_slots) * 100.0, 1) if max_slots > 0 else 0.0
    network_utilization = round(max(avg_cpu, slot_util), 1) if online_devices else 0.0

    with db_session() as conn:
        wl_counts = conn.execute(
            """
            SELECT
                COUNT(*) AS total_workloads,
                SUM(CASE WHEN status IN ('pending', 'running') THEN 1 ELSE 0 END) AS active_workloads,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_workloads
            FROM workloads
            """
        ).fetchone()
        task_counts = conn.execute(
            """
            SELECT
                COUNT(*) AS total_tasks,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks,
                SUM(CASE WHEN status IN ('pending', 'assigned', 'running') THEN 1 ELSE 0 END) AS active_tasks,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_tasks
            FROM tasks
            """
        ).fetchone()
        credit_row = conn.execute(
            "SELECT COALESCE(SUM(compute_credits), 0.0) AS total_credits FROM contributions"
        ).fetchone()

    return {
        "metrics": {
            "total_devices": len(devices),
            "online_devices": len(online_devices),
            "busy_devices": len(busy_devices),
            "total_online_cores": total_cores,
            "total_online_ram_gb": round(total_ram, 2),
            "available_online_ram_gb": round(avail_ram, 2),
            "active_workloads": int(wl_counts["active_workloads"] or 0),
            "completed_workloads": int(wl_counts["completed_workloads"] or 0),
            "total_workloads": int(wl_counts["total_workloads"] or 0),
            "completed_tasks": int(task_counts["completed_tasks"] or 0),
            "active_tasks": int(task_counts["active_tasks"] or 0),
            "failed_tasks": int(task_counts["failed_tasks"] or 0),
            "total_compute_credits": round(float(credit_row["total_credits"]), 2),
            "network_utilization_pct": network_utilization,
            "slot_utilization_pct": slot_util,
            "avg_cpu_pct": avg_cpu,
        },
        "recent_activity": list_activity_logs(limit=12),
        "recent_workloads": list_workloads()[:5],
    }


@router.get("/devices")
async def api_list_devices() -> dict[str, Any]:
    devices = list_devices()
    pids = get_managed_worker_pids()
    for d in devices:
        d["local_pid"] = pids.get(d["id"])
    return {"devices": devices}


@router.post("/devices/register")
async def api_register_device(req: DeviceRegisterRequest) -> dict[str, Any]:
    device, activity = register_device(req)
    pids = get_managed_worker_pids()
    device["local_pid"] = pids.get(device["id"])
    await ws_manager.broadcast("device:registered", device)
    await ws_manager.broadcast("activity:logged", activity)
    await schedule_pending_tasks()
    return {"device": device}


@router.post("/devices/{device_id}/heartbeat")
async def api_device_heartbeat(device_id: str, req: DeviceHeartbeatRequest) -> dict[str, Any]:
    res = record_heartbeat(device_id, req)
    if not res:
        raise HTTPException(status_code=404, detail="Device not registered.")
    device, activity = res
    pids = get_managed_worker_pids()
    device["local_pid"] = pids.get(device["id"])
    await ws_manager.broadcast("device:heartbeat", device)
    if activity:
        await ws_manager.broadcast("activity:logged", activity)
    return {"device": device}


@router.patch("/devices/{device_id}")
async def api_update_device(device_id: str, req: DeviceUpdateRequest) -> dict[str, Any]:
    res = update_device(device_id, req)
    if not res:
        raise HTTPException(status_code=404, detail="Device not found.")
    device, activity = res
    await ws_manager.broadcast("device:updated", device)
    await ws_manager.broadcast("activity:logged", activity)
    await schedule_pending_tasks()
    return {"device": device}


@router.post("/devices/{device_id}/disconnect")
async def api_disconnect_device(device_id: str) -> dict[str, Any]:
    res = mark_device_offline(device_id, reason="graceful disconnect")
    if not res:
        raise HTTPException(status_code=404, detail="Device not found.")
    device, activity = res
    await ws_manager.broadcast("device:updated", device)
    await ws_manager.broadcast("activity:logged", activity)
    return {"device": device}


@router.delete("/devices/{device_id}")
async def api_delete_device(device_id: str) -> dict[str, Any]:
    stop_local_worker(device_id, abrupt=False)
    activity = delete_device(device_id)
    if not activity:
        raise HTTPException(status_code=404, detail="Device not found.")
    await ws_manager.broadcast("device:removed", {"id": device_id})
    await ws_manager.broadcast("activity:logged", activity)
    await schedule_pending_tasks()
    return {"deleted": device_id}


@router.post("/workers/spawn-local")
async def api_spawn_local_worker(req: LocalWorkerSpawnRequest) -> dict[str, Any]:
    info = spawn_local_worker(
        name=req.name,
        contributor_name=req.contributor_name,
        max_concurrent_tasks=req.max_concurrent_tasks,
    )
    return {"worker": info}


@router.post("/workers/{device_id}/stop-local")
async def api_stop_local_worker(device_id: str) -> dict[str, Any]:
    stopped = stop_local_worker(device_id, abrupt=False)
    if not stopped:
        res = mark_device_offline(device_id, reason="manual offline")
        if not res:
            raise HTTPException(status_code=404, detail="Worker process or device not found.")
        device, activity = res
        await ws_manager.broadcast("device:updated", device)
        await ws_manager.broadcast("activity:logged", activity)
        return {"stopped": device_id, "mode": "marked_offline"}
    dev = get_device(device_id)
    if dev:
        await ws_manager.broadcast("device:updated", dev)
    return {"stopped": device_id, "mode": "graceful_sigterm"}


@router.post("/workers/{device_id}/simulate-crash")
async def api_simulate_crash(device_id: str) -> dict[str, Any]:
    """Terminates the local worker OS process abruptly (SIGKILL) so the coordinator heartbeat & lease monitor handles recovery."""
    killed = stop_local_worker(device_id, abrupt=True)
    if not killed:
        raise HTTPException(
            status_code=400,
            detail="Crash simulation is only available for active locally managed worker processes.",
        )
    return {
        "device_id": device_id,
        "status": "process_killed",
        "message": "Worker process terminated abruptly. Coordinator will detect missed heartbeat and reassign any active task leases.",
    }


@router.post("/workers/{device_id}/poll")
async def api_worker_poll(device_id: str) -> dict[str, Any]:
    task = await poll_task_for_device(device_id)
    return {"task": task}


@router.get("/workloads/catalog")
async def api_workload_catalog() -> dict[str, Any]:
    return {"catalog": SUPPORTED_WORKLOAD_CATALOG}


@router.get("/workloads")
async def api_list_workloads(status: Optional[str] = Query(default=None)) -> dict[str, Any]:
    return {"workloads": list_workloads(status=status)}


@router.post("/workloads")
async def api_create_workload(req: WorkloadCreateRequest) -> dict[str, Any]:
    workload = await create_workload(req)
    return {"workload": workload}


@router.get("/workloads/{workload_id}")
async def api_get_workload(workload_id: str) -> dict[str, Any]:
    detail = get_workload_detail(workload_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Workload not found.")
    return {"workload": detail}


@router.get("/tasks")
async def api_list_tasks(
    status: Optional[str] = Query(default=None),
    workload_id: Optional[str] = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
) -> dict[str, Any]:
    return {"tasks": list_tasks(status=status, workload_id=workload_id, limit=limit)}


@router.post("/tasks/{task_id}/result")
async def api_submit_task_result(task_id: str, req: TaskResultSubmitRequest) -> dict[str, Any]:
    try:
        return await submit_task_result(task_id, req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/tasks/{task_id}/fail")
async def api_submit_task_failure(task_id: str, req: TaskFailureSubmitRequest) -> dict[str, Any]:
    try:
        return await submit_task_failure(task_id, req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/contributions")
async def api_contributions() -> dict[str, Any]:
    return get_contributions_summary()


@router.get("/activity")
async def api_activity_logs(
    limit: int = Query(default=100, ge=1, le=500),
    event_type: Optional[str] = Query(default=None),
) -> dict[str, Any]:
    return {"logs": list_activity_logs(limit=limit, event_type=event_type)}


@router.get("/settings")
async def api_get_settings() -> dict[str, Any]:
    return {"settings": get_all_settings()}


@router.put("/settings")
async def api_update_settings(req: SettingsUpdateRequest) -> dict[str, Any]:
    payload = {k: v for k, v in req.model_dump().items() if v is not None}
    updated = update_settings(payload)
    await ws_manager.broadcast("settings:updated", updated)
    return {"settings": updated}
