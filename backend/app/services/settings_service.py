import json
from typing import Any
from app.database.db import DEFAULT_SETTINGS, db_session, utc_now_iso


def get_all_settings() -> dict[str, Any]:
    with db_session() as conn:
        rows = conn.execute("SELECT key, value_json FROM settings").fetchall()
    merged = {k: dict(v) for k, v in DEFAULT_SETTINGS.items()}
    for row in rows:
        try:
            parsed = json.loads(row["value_json"])
            if row["key"] in merged and isinstance(parsed, dict):
                merged[row["key"]].update(parsed)
        except json.JSONDecodeError:
            pass
    return merged


def get_application_setting(name: str, default: Any) -> Any:
    all_cfg = get_all_settings()
    return all_cfg.get("application", {}).get(name, default)


def update_settings(updates: dict[str, Any]) -> dict[str, Any]:
    current = get_all_settings()
    now = utc_now_iso()
    with db_session() as conn:
        for section in ("profile", "device_preferences", "worker_config", "application"):
            if section in updates and isinstance(updates[section], dict):
                merged_section = dict(current.get(section, {}))
                merged_section.update(updates[section])
                # Clamp numeric application bounds safely
                if section == "application":
                    merged_section["heartbeat_timeout_sec"] = max(
                        6, min(120, int(merged_section.get("heartbeat_timeout_sec", 12)))
                    )
                    merged_section["task_lease_duration_sec"] = max(
                        8, min(300, int(merged_section.get("task_lease_duration_sec", 20)))
                    )
                    merged_section["default_max_attempts"] = max(
                        1, min(10, int(merged_section.get("default_max_attempts", 3)))
                    )
                    merged_section["default_chunk_size"] = max(
                        5000, min(1_000_000, int(merged_section.get("default_chunk_size", 50000)))
                    )
                conn.execute(
                    """
                    INSERT INTO settings (key, value_json, updated_at)
                    VALUES (?, ?, ?)
                    ON CONFLICT(key) DO UPDATE SET
                        value_json = excluded.value_json,
                        updated_at = excluded.updated_at
                    """,
                    (section, json.dumps(merged_section), now),
                )
    return get_all_settings()
