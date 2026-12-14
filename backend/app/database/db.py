import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.environ.get("AKSHAYA_DATA_DIR", str(BASE_DIR / "data")))
DB_PATH = Path(os.environ.get("AKSHAYA_DB_PATH", str(DATA_DIR / "akshaya.db")))

DEFAULT_SETTINGS = {
    "profile": {
        "display_name": "Akshaya Coordinator Operator",
        "organization": "Open Compute Collective",
        "email": "operator@akshaya.local",
        "default_contributor": "Community Contributor",
    },
    "device_preferences": {
        "max_cpu_allocation_pct": 80,
        "min_free_ram_gb": 1.0,
        "auto_accept_tasks": True,
        "pause_on_battery": True,
    },
    "worker_config": {
        "heartbeat_interval_sec": 3,
        "poll_interval_sec": 1,
        "default_max_concurrent_tasks": 2,
    },
    "application": {
        "heartbeat_timeout_sec": 12,
        "task_lease_duration_sec": 20,
        "default_max_attempts": 3,
        "default_chunk_size": 50000,
    },
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    conn.execute("PRAGMA busy_timeout=5000;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS devices (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                contributor_name TEXT NOT NULL,
                os_info TEXT NOT NULL,
                arch TEXT NOT NULL,
                cpu_cores INTEGER NOT NULL,
                cpu_freq_mhz REAL NOT NULL DEFAULT 0.0,
                total_ram_gb REAL NOT NULL,
                available_ram_gb REAL NOT NULL,
                cpu_usage_pct REAL NOT NULL DEFAULT 0.0,
                status TEXT NOT NULL DEFAULT 'online',
                availability TEXT NOT NULL DEFAULT 'available',
                max_concurrent_tasks INTEGER NOT NULL DEFAULT 2,
                worker_mode TEXT NOT NULL DEFAULT 'external',
                is_managed_local INTEGER NOT NULL DEFAULT 0,
                last_heartbeat TEXT NOT NULL,
                registered_at TEXT NOT NULL,
                total_tasks_completed INTEGER NOT NULL DEFAULT 0,
                compute_credits REAL NOT NULL DEFAULT 0.0
            );

            CREATE TABLE IF NOT EXISTS workloads (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                workload_type TEXT NOT NULL,
                submitted_by TEXT NOT NULL,
                priority INTEGER NOT NULL DEFAULT 5,
                status TEXT NOT NULL DEFAULT 'pending',
                total_samples INTEGER NOT NULL,
                chunk_size INTEGER NOT NULL,
                total_chunks INTEGER NOT NULL,
                completed_chunks INTEGER NOT NULL DEFAULT 0,
                failed_chunks INTEGER NOT NULL DEFAULT 0,
                parameters_json TEXT NOT NULL,
                result_json TEXT,
                error_message TEXT,
                created_at TEXT NOT NULL,
                started_at TEXT,
                completed_at TEXT
            );

            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                workload_id TEXT NOT NULL,
                chunk_index INTEGER NOT NULL,
                workload_type TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                assigned_device_id TEXT,
                lease_expires_at TEXT,
                attempts INTEGER NOT NULL DEFAULT 0,
                max_attempts INTEGER NOT NULL DEFAULT 3,
                execution_ms REAL,
                result_json TEXT,
                error_message TEXT,
                created_at TEXT NOT NULL,
                assigned_at TEXT,
                completed_at TEXT,
                FOREIGN KEY (workload_id) REFERENCES workloads(id) ON DELETE CASCADE,
                FOREIGN KEY (assigned_device_id) REFERENCES devices(id) ON DELETE SET NULL
            );

            CREATE INDEX IF NOT EXISTS idx_tasks_workload_status ON tasks(workload_id, status);
            CREATE INDEX IF NOT EXISTS idx_tasks_device_status ON tasks(assigned_device_id, status);

            CREATE TABLE IF NOT EXISTS contributions (
                id TEXT PRIMARY KEY,
                device_id TEXT NOT NULL,
                contributor_name TEXT NOT NULL,
                workload_id TEXT NOT NULL,
                task_id TEXT NOT NULL,
                compute_credits REAL NOT NULL,
                cpu_time_ms REAL NOT NULL,
                samples_processed INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
                FOREIGN KEY (workload_id) REFERENCES workloads(id) ON DELETE CASCADE,
                FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_contributions_device ON contributions(device_id);

            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                actor_type TEXT NOT NULL,
                actor_id TEXT,
                message TEXT NOT NULL,
                metadata_json TEXT,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at DESC);

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )

        now = utc_now_iso()
        for key, value in DEFAULT_SETTINGS.items():
            conn.execute(
                """
                INSERT OR IGNORE INTO settings (key, value_json, updated_at)
                VALUES (?, ?, ?)
                """,
                (key, json.dumps(value), now),
            )
