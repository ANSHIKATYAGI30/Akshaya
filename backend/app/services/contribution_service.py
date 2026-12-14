import uuid
from typing import Any
from app.database.db import db_session, utc_now_iso


def calculate_compute_credits(samples_processed: int, execution_ms: float, priority: int) -> float:
    """Calculates transparent COMPUTE CREDITS earned for a verified task."""
    sample_factor = samples_processed / 10_000.0
    time_factor = (execution_ms / 1000.0) * 0.45
    priority_multiplier = 1.0 + max(0, priority - 5) * 0.08
    credits = (sample_factor * 0.5 + time_factor) * priority_multiplier
    return round(max(0.25, credits), 2)


def record_contribution_sync(
    conn,
    device_id: str,
    contributor_name: str,
    workload_id: str,
    task_id: str,
    samples_processed: int,
    execution_ms: float,
    priority: int,
) -> dict[str, Any]:
    credits = calculate_compute_credits(samples_processed, execution_ms, priority)
    contrib_id = f"cred-{uuid.uuid4().hex[:10]}"
    now = utc_now_iso()

    conn.execute(
        """
        INSERT INTO contributions (
            id, device_id, contributor_name, workload_id, task_id,
            compute_credits, cpu_time_ms, samples_processed, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            contrib_id,
            device_id,
            contributor_name,
            workload_id,
            task_id,
            credits,
            round(execution_ms, 2),
            samples_processed,
            now,
        ),
    )
    conn.execute(
        """
        UPDATE devices
        SET total_tasks_completed = total_tasks_completed + 1,
            compute_credits = ROUND(compute_credits + ?, 2)
        WHERE id = ?
        """,
        (credits, device_id),
    )

    return {
        "id": contrib_id,
        "device_id": device_id,
        "contributor_name": contributor_name,
        "workload_id": workload_id,
        "task_id": task_id,
        "compute_credits": credits,
        "cpu_time_ms": round(execution_ms, 2),
        "samples_processed": samples_processed,
        "created_at": now,
    }


def get_contributions_summary() -> dict[str, Any]:
    with db_session() as conn:
        totals = conn.execute(
            """
            SELECT COALESCE(SUM(compute_credits), 0.0) AS total_credits,
                   COALESCE(SUM(samples_processed), 0) AS total_samples,
                   COALESCE(SUM(cpu_time_ms), 0.0) AS total_cpu_ms,
                   COUNT(*) AS total_records
            FROM contributions
            """
        ).fetchone()

        leaderboard_rows = conn.execute(
            """
            SELECT c.contributor_name,
                   COUNT(DISTINCT c.device_id) AS device_count,
                   COUNT(c.id) AS tasks_completed,
                   COALESCE(SUM(c.compute_credits), 0.0) AS total_credits,
                   COALESCE(SUM(c.samples_processed), 0) AS total_samples,
                   COALESCE(SUM(c.cpu_time_ms), 0.0) AS total_cpu_ms
            FROM contributions c
            GROUP BY c.contributor_name
            ORDER BY total_credits DESC
            """
        ).fetchall()

        device_rows = conn.execute(
            """
            SELECT id AS device_id, name AS device_name, contributor_name, status,
                   total_tasks_completed, compute_credits
            FROM devices
            ORDER BY compute_credits DESC
            """
        ).fetchall()

        history_rows = conn.execute(
            """
            SELECT c.*, d.name AS device_name, w.name AS workload_name
            FROM contributions c
            LEFT JOIN devices d ON d.id = c.device_id
            LEFT JOIN workloads w ON w.id = c.workload_id
            ORDER BY c.created_at DESC
            LIMIT 100
            """
        ).fetchall()

    return {
        "totals": {
            "total_compute_credits": round(float(totals["total_credits"]), 2),
            "total_samples_processed": int(totals["total_samples"]),
            "total_cpu_time_ms": round(float(totals["total_cpu_ms"]), 2),
            "total_records": int(totals["total_records"]),
        },
        "contributors": [
            {
                "contributor_name": r["contributor_name"],
                "device_count": r["device_count"],
                "tasks_completed": r["tasks_completed"],
                "total_compute_credits": round(float(r["total_credits"]), 2),
                "total_samples": int(r["total_samples"]),
                "total_cpu_ms": round(float(r["total_cpu_ms"]), 2),
            }
            for r in leaderboard_rows
        ],
        "devices": [
            {
                "device_id": r["device_id"],
                "device_name": r["device_name"],
                "contributor_name": r["contributor_name"],
                "status": r["status"],
                "total_tasks_completed": r["total_tasks_completed"],
                "compute_credits": round(float(r["compute_credits"]), 2),
            }
            for r in device_rows
        ],
        "history": [
            {
                "id": r["id"],
                "device_id": r["device_id"],
                "device_name": r["device_name"] or r["device_id"],
                "contributor_name": r["contributor_name"],
                "workload_id": r["workload_id"],
                "workload_name": r["workload_name"] or r["workload_id"],
                "task_id": r["task_id"],
                "compute_credits": round(float(r["compute_credits"]), 2),
                "cpu_time_ms": round(float(r["cpu_time_ms"]), 2),
                "samples_processed": int(r["samples_processed"]),
                "created_at": r["created_at"],
            }
            for r in history_rows
        ],
    }
