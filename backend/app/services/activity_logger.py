import json
from typing import Any, Optional
from app.database.db import db_session, utc_now_iso
from app.websocket.manager import ws_manager


def record_activity_sync(
    conn,
    event_type: str,
    actor_type: str,
    actor_id: Optional[str],
    message: str,
    metadata: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    now = utc_now_iso()
    meta_str = json.dumps(metadata) if metadata else None
    cur = conn.execute(
        """
        INSERT INTO activity_logs (event_type, actor_type, actor_id, message, metadata_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (event_type, actor_type, actor_id, message, meta_str, now),
    )
    return {
        "id": cur.lastrowid,
        "event_type": event_type,
        "actor_type": actor_type,
        "actor_id": actor_id,
        "message": message,
        "metadata": metadata or {},
        "created_at": now,
    }


async def log_and_broadcast_activity(
    event_type: str,
    actor_type: str,
    actor_id: Optional[str],
    message: str,
    metadata: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    with db_session() as conn:
        entry = record_activity_sync(conn, event_type, actor_type, actor_id, message, metadata)
    await ws_manager.broadcast("activity:logged", entry)
    return entry


def list_activity_logs(limit: int = 100, event_type: Optional[str] = None) -> list[dict[str, Any]]:
    safe_limit = max(1, min(limit, 500))
    with db_session() as conn:
        if event_type and event_type != "all":
            rows = conn.execute(
                """
                SELECT id, event_type, actor_type, actor_id, message, metadata_json, created_at
                FROM activity_logs
                WHERE event_type = ?
                ORDER BY id DESC
                LIMIT ?
                """,
                (event_type, safe_limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT id, event_type, actor_type, actor_id, message, metadata_json, created_at
                FROM activity_logs
                ORDER BY id DESC
                LIMIT ?
                """,
                (safe_limit,),
            ).fetchall()

    result: list[dict[str, Any]] = []
    for r in rows:
        result.append(
            {
                "id": r["id"],
                "event_type": r["event_type"],
                "actor_type": r["actor_type"],
                "actor_id": r["actor_id"],
                "message": r["message"],
                "metadata": json.loads(r["metadata_json"]) if r["metadata_json"] else {},
                "created_at": r["created_at"],
            }
        )
    return result
