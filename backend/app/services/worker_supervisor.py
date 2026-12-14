import os
import signal
import subprocess
import sys
import uuid
from pathlib import Path
from typing import Any, Optional

from app.services.device_manager import mark_device_offline

PROJECT_ROOT = Path(__file__).resolve().parents[3]
WORKER_SCRIPT = PROJECT_ROOT / "worker" / "agent.py"

# Maps device_id -> subprocess.Popen
_managed_processes: dict[str, subprocess.Popen] = {}


def get_managed_worker_pids() -> dict[str, int]:
    alive: dict[str, int] = {}
    dead: list[str] = []
    for dev_id, proc in _managed_processes.items():
        if proc.poll() is None:
            alive[dev_id] = proc.pid
        else:
            dead.append(dev_id)
    for d in dead:
        _managed_processes.pop(d, None)
    return alive


def spawn_local_worker(
    name: str,
    contributor_name: str = "Local Node Operator",
    max_concurrent_tasks: int = 2,
    device_id: Optional[str] = None,
    coordinator_url: Optional[str] = None,
) -> dict[str, Any]:
    if not WORKER_SCRIPT.exists():
        raise FileNotFoundError(f"Worker script not found at {WORKER_SCRIPT}")

    dev_id = device_id or f"node-{uuid.uuid4().hex[:8]}"
    coord = coordinator_url or os.environ.get("AKSHAYA_COORDINATOR_URL", "http://127.0.0.1:8001")

    cmd = [
        sys.executable,
        str(WORKER_SCRIPT),
        "--coordinator",
        coord,
        "--device-id",
        dev_id,
        "--name",
        name,
        "--contributor",
        contributor_name,
        "--max-tasks",
        str(max_concurrent_tasks),
        "--managed-local",
    ]
    proc = subprocess.Popen(
        cmd,
        cwd=str(PROJECT_ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    _managed_processes[dev_id] = proc
    return {"device_id": dev_id, "pid": proc.pid, "name": name}


def stop_local_worker(device_id: str, abrupt: bool = False) -> bool:
    """
    Stops a locally spawned worker process.
    If abrupt=True (SIGKILL), simulates an unexpected node crash/disconnection so
    the heartbeat monitor & lease expiration pipeline detects it and reassigns tasks.
    """
    proc = _managed_processes.pop(device_id, None)
    if proc is None:
        return False

    if proc.poll() is None:
        if abrupt:
            proc.kill()
        else:
            proc.send_signal(signal.SIGTERM)
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()

    if not abrupt:
        mark_device_offline(device_id, reason="operator stopped local worker")
    return True


def shutdown_all_local_workers() -> None:
    for dev_id in list(_managed_processes.keys()):
        stop_local_worker(dev_id, abrupt=False)
