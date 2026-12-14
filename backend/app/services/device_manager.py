import uuid
from typing import Any, Optional
from app.database.db import db_session, utc_now_iso
from app.models.schemas import (
    DeviceHeartbeatRequest,
    DeviceRegisterRequest,
    DeviceUpdateRequest,
)
from app.services.activity_logger import record_activity_sync


def _row_to_device(row, active_tasks_count: int = 0) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "contributor_name": row["contributor_name"],
        "os_info": row["os_info"],
        "arch": row["arch"],
        "cpu_cores": row["cpu_cores"],
        "cpu_freq_mhz": round(float(row["cpu_freq_mhz"]), 1),
        "total_ram_gb": round(float(row["total_ram_gb"]), 2),
        "available_ram_gb": round(float(row["available_ram_gb"]), 2),
        "cpu_usage_pct": round(float(row["cpu_usage_pct"]), 1),
        "status": row["status"],
        "availability": row["availability"],
        "max_concurrent_tasks": row["max_concurrent_tasks"],
        "active_tasks": active_tasks_count,
        "worker_mode": row["worker_mode"],
        "is_managed_local": bool(row["is_managed_local"]),
        "last_heartbeat": row["last_heartbeat"],
        "registered_at": row["registered_at"],
        "total_tasks_completed": row["total_tasks_completed"],
        "compute_credits": round(float(row["compute_credits"]), 2),
    }


def list_devices() -> list[dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT d.*,
                   COALESCE(t.active_cnt, 0) AS active_cnt
            FROM devices d
            LEFT JOIN (
                SELECT assigned_device_id, COUNT(*) AS active_cnt
                FROM tasks
                WHERE status IN ('assigned', 'running')
                GROUP BY assigned_device_id
            ) t ON t.assigned_device_id = d.id
            ORDER BY
                CASE d.status WHEN 'busy' THEN 0 WHEN 'online' THEN 1 ELSE 2 END,
                d.registered_at DESC
            """
        ).fetchall()
    return [_row_to_device(r, r["active_cnt"]) for r in rows]


def get_device(device_id: str) -> Optional[dict[str, Any]]:
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT d.*,
                   COALESCE(t.active_cnt, 0) AS active_cnt
            FROM devices d
            LEFT JOIN (
                SELECT assigned_device_id, COUNT(*) AS active_cnt
                FROM tasks
                WHERE status IN ('assigned', 'running')
                GROUP BY assigned_device_id
            ) t ON t.assigned_device_id = d.id
            WHERE d.id = ?
            """,
            (device_id,),
        ).fetchone()
    if not row:
        return None
    return _row_to_device(row, row["active_cnt"])


def register_device(req: DeviceRegisterRequest) -> tuple[dict[str, Any], dict[str, Any]]:
    device_id = req.id.strip() if req.id and req.id.strip() else f"node-{uuid.uuid4().hex[:8]}"
    now = utc_now_iso()
    avail_ram = min(req.available_ram_gb, req.total_ram_gb)

    with db_session() as conn:
        existing = conn.execute("SELECT id FROM devices WHERE id = ?", (device_id,)).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE devices
                SET name = ?, contributor_name = ?, os_info = ?, arch = ?,
                    cpu_cores = ?, cpu_freq_mhz = ?, total_ram_gb = ?,
                    available_ram_gb = ?, cpu_usage_pct = ?,
                    status = 'online', max_concurrent_tasks = ?,
                    worker_mode = ?, is_managed_local = ?, last_heartbeat = ?
                WHERE id = ?
                """,
                (
                    req.name,
                    req.contributor_name,
                    req.os_info,
                    req.arch,
                    req.cpu_cores,
                    req.cpu_freq_mhz,
                    req.total_ram_gb,
                    avail_ram,
                    req.cpu_usage_pct,
                    req.max_concurrent_tasks,
                    req.worker_mode,
                    1 if req.is_managed_local else 0,
                    now,
                    device_id,
                ),
            )
            activity = record_activity_sync(
                conn,
                "device_reconnected",
                "device",
                device_id,
                f"Worker node '{req.name}' reconnected ({req.cpu_cores} cores, {req.total_ram_gb:.1f} GB RAM).",
                {"cpu_cores": req.cpu_cores, "total_ram_gb": req.total_ram_gb, "mode": req.worker_mode},
            )
        else:
            conn.execute(
                """
                INSERT INTO devices (
                    id, name, contributor_name, os_info, arch,
                    cpu_cores, cpu_freq_mhz, total_ram_gb, available_ram_gb,
                    cpu_usage_pct, status, availability, max_concurrent_tasks,
                    worker_mode, is_managed_local, last_heartbeat, registered_at,
                    total_tasks_completed, compute_credits
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', 'available', ?, ?, ?, ?, ?, 0, 0.0)
                """,
                (
                    device_id,
                    req.name,
                    req.contributor_name,
                    req.os_info,
                    req.arch,
                    req.cpu_cores,
                    req.cpu_freq_mhz,
                    req.total_ram_gb,
                    avail_ram,
                    req.cpu_usage_pct,
                    req.max_concurrent_tasks,
                    req.worker_mode,
                    1 if req.is_managed_local else 0,
                    now,
                    now,
                ),
            )
            activity = record_activity_sync(
                conn,
                "device_registered",
                "device",
                device_id,
                f"Registered device '{req.name}' by {req.contributor_name} ({req.cpu_cores} cores, {req.total_ram_gb:.1f} GB RAM).",
                {"cpu_cores": req.cpu_cores, "total_ram_gb": req.total_ram_gb, "mode": req.worker_mode},
            )

    device = get_device(device_id)
    assert device is not None
    return device, activity


def record_heartbeat(device_id: str, req: DeviceHeartbeatRequest) -> Optional[tuple[dict[str, Any], Optional[dict[str, Any]]]]:
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone()
        if not row:
            return None

        active_cnt_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM tasks WHERE assigned_device_id = ? AND status IN ('assigned', 'running')",
            (device_id,),
        ).fetchone()
        active_cnt = int(active_cnt_row["cnt"]) if active_cnt_row else 0
        new_status = "busy" if active_cnt > 0 else "online"
        was_offline = row["status"] == "offline"
        avail_ram = min(req.available_ram_gb, float(row["total_ram_gb"]))
        freq = req.cpu_freq_mhz if req.cpu_freq_mhz is not None else float(row["cpu_freq_mhz"])

        conn.execute(
            """
            UPDATE devices
            SET available_ram_gb = ?, cpu_usage_pct = ?, cpu_freq_mhz = ?,
                status = ?, last_heartbeat = ?
            WHERE id = ?
            """,
            (avail_ram, req.cpu_usage_pct, freq, new_status, now, device_id),
        )

        activity = None
        if was_offline:
            activity = record_activity_sync(
                conn,
                "worker_heartbeat",
                "device",
                device_id,
                f"Worker '{row['name']}' came back online via heartbeat.",
                {"cpu_usage_pct": req.cpu_usage_pct, "available_ram_gb": avail_ram},
            )

    device = get_device(device_id)
    assert device is not None
    return device, activity


def update_device(device_id: str, req: DeviceUpdateRequest) -> Optional[tuple[dict[str, Any], dict[str, Any]]]:
    with db_session() as conn:
        row = conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone()
        if not row:
            return None

        new_name = req.name if req.name is not None else row["name"]
        new_avail = req.availability if req.availability is not None else row["availability"]
        new_max = req.max_concurrent_tasks if req.max_concurrent_tasks is not None else row["max_concurrent_tasks"]

        conn.execute(
            """
            UPDATE devices
            SET name = ?, availability = ?, max_concurrent_tasks = ?
            WHERE id = ?
            """,
            (new_name, new_avail, new_max, device_id),
        )
        activity = record_activity_sync(
            conn,
            "device_updated",
            "device",
            device_id,
            f"Updated node '{new_name}' (availability={new_avail}, max_tasks={new_max}).",
            {"availability": new_avail, "max_concurrent_tasks": new_max},
        )
    device = get_device(device_id)
    assert device is not None
    return device, activity


def mark_device_offline(device_id: str, reason: str = "graceful shutdown") -> Optional[tuple[dict[str, Any], dict[str, Any]]]:
    with db_session() as conn:
        row = conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone()
        if not row:
            return None
        conn.execute("UPDATE devices SET status = 'offline' WHERE id = ?", (device_id,))
        activity = record_activity_sync(
            conn,
            "worker_offline",
            "device",
            device_id,
            f"Worker '{row['name']}' marked offline ({reason}).",
            {"reason": reason},
        )
    device = get_device(device_id)
    assert device is not None
    return device, activity


def delete_device(device_id: str) -> Optional[dict[str, Any]]:
    with db_session() as conn:
        row = conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone()
        if not row:
            return None
        # Re-queue any assigned/running tasks on this device before deleting
        conn.execute(
            """
            UPDATE tasks
            SET status = 'pending', assigned_device_id = NULL, lease_expires_at = NULL, assigned_at = NULL
            WHERE assigned_device_id = ? AND status IN ('assigned', 'running')
            """,
            (device_id,),
        )
        conn.execute("DELETE FROM devices WHERE id = ?", (device_id,))
        activity = record_activity_sync(
            conn,
            "device_removed",
            "device",
            device_id,
            f"Removed device '{row['name']}' from registry.",
        )
    return activity
