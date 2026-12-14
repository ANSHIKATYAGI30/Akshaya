#!/usr/bin/env python3
"""
AKSHAYA Distributed Worker Agent
Independent Python compute worker using psutil for system telemetry and HTTP REST APIs
to register, send heartbeats, lease supported vetted tasks, and submit verified results.
"""

from __future__ import annotations

import argparse
import math
import platform
import random
import signal
import socket
import sys
import threading
import time
from typing import Any, Optional

import httpx
import psutil


class AkshayaWorkerAgent:
    def __init__(
        self,
        coordinator_url: str,
        name: str,
        contributor_name: str,
        device_id: Optional[str] = None,
        max_tasks: int = 2,
        heartbeat_interval: float = 3.0,
        poll_interval: float = 1.0,
        is_managed_local: bool = False,
    ) -> None:
        self.coordinator_url = coordinator_url.rstrip("/")
        self.name = name
        self.contributor_name = contributor_name
        self.device_id = device_id
        self.max_tasks = max_tasks
        self.heartbeat_interval = heartbeat_interval
        self.poll_interval = poll_interval
        self.is_managed_local = is_managed_local

        self._stop_event = threading.Event()
        self._active_tasks_lock = threading.Lock()
        self._active_task_ids: set[str] = set()
        self._client = httpx.Client(timeout=10.0)

    def _collect_hardware_profile(self) -> dict[str, Any]:
        vm = psutil.virtual_memory()
        freq = psutil.cpu_freq()
        cpu_count = psutil.cpu_count(logical=True) or 2
        cpu_pct = psutil.cpu_percent(interval=0.2)
        return {
            "id": self.device_id,
            "name": self.name,
            "contributor_name": self.contributor_name,
            "os_info": f"{platform.system()} {platform.release()}",
            "arch": platform.machine() or "x86_64",
            "cpu_cores": int(cpu_count),
            "cpu_freq_mhz": round(float(freq.current), 1) if freq else 2400.0,
            "total_ram_gb": round(vm.total / (1024**3), 2),
            "available_ram_gb": round(vm.available / (1024**3), 2),
            "cpu_usage_pct": round(float(cpu_pct), 1),
            "max_concurrent_tasks": self.max_tasks,
            "worker_mode": "local_agent" if self.is_managed_local else "remote_agent",
            "is_managed_local": self.is_managed_local,
        }

    def register(self) -> bool:
        profile = self._collect_hardware_profile()
        for attempt in range(5):
            if self._stop_event.is_set():
                return False
            try:
                resp = self._client.post(f"{self.coordinator_url}/api/devices/register", json=profile)
                resp.raise_for_status()
                data = resp.json()
                self.device_id = data["device"]["id"]
                print(f"[Worker:{self.name}] Registered as {self.device_id} ({profile['cpu_cores']} cores, {profile['total_ram_gb']} GB RAM)")
                return True
            except Exception as exc:
                print(f"[Worker:{self.name}] Registration attempt {attempt + 1} failed: {exc}")
                time.sleep(1.5)
        return False

    def _heartbeat_loop(self) -> None:
        while not self._stop_event.wait(self.heartbeat_interval):
            if not self.device_id:
                continue
            try:
                vm = psutil.virtual_memory()
                freq = psutil.cpu_freq()
                cpu_pct = psutil.cpu_percent(interval=None)
                with self._active_tasks_lock:
                    active_ids = list(self._active_task_ids)

                payload = {
                    "available_ram_gb": round(vm.available / (1024**3), 2),
                    "cpu_usage_pct": round(float(cpu_pct), 1),
                    "cpu_freq_mhz": round(float(freq.current), 1) if freq else None,
                    "active_task_ids": active_ids,
                }
                resp = self._client.post(
                    f"{self.coordinator_url}/api/devices/{self.device_id}/heartbeat",
                    json=payload,
                )
                if resp.status_code == 404:
                    self.register()
            except Exception as exc:
                print(f"[Worker:{self.name}] Heartbeat error: {exc}")

    def _execute_vetted_task(self, workload_type: str, payload: dict[str, Any]) -> dict[str, Any]:
        """Executes strictly vetted deterministic/Monte Carlo computational kernels. Never executes arbitrary code."""
        seed = int(payload.get("seed", 42))
        rng = random.Random(seed)

        if workload_type == "monte_carlo_pi":
            samples = int(payload["samples"])
            hits = 0
            rand = rng.random
            for _ in range(samples):
                x = rand()
                y = rand()
                if x * x + y * y <= 1.0:
                    hits += 1
            return {"samples": samples, "hits": hits}

        if workload_type == "monte_carlo_option_pricing":
            paths = int(payload["samples"])
            s0 = float(payload.get("spot_price", 100.0))
            k = float(payload.get("strike_price", 105.0))
            r = float(payload.get("rate", 0.045))
            sigma = float(payload.get("volatility", 0.22))
            t_mat = float(payload.get("maturity_years", 1.0))

            drift = (r - 0.5 * sigma * sigma) * t_mat
            vol_sqrt_t = sigma * math.sqrt(t_mat)
            disc = math.exp(-r * t_mat)
            gauss = rng.gauss
            payoff_sum = 0.0
            payoff_sq_sum = 0.0

            for _ in range(paths):
                z = gauss(0.0, 1.0)
                st = s0 * math.exp(drift + vol_sqrt_t * z)
                payoff = max(0.0, st - k) * disc
                payoff_sum += payoff
                payoff_sq_sum += payoff * payoff

            return {
                "paths": paths,
                "discounted_payoff_sum": payoff_sum,
                "discounted_payoff_sq_sum": payoff_sq_sum,
            }

        if workload_type == "monte_carlo_integration":
            samples = int(payload["samples"])
            a = float(payload.get("lower_bound", 0.0))
            b = float(payload.get("upper_bound", math.pi))
            width = b - a
            rand = rng.random
            fx_sum = 0.0
            fx_sq_sum = 0.0

            for _ in range(samples):
                x = a + width * rand()
                s = math.sin(x)
                fx = (s * s) * math.exp(-x / 4.0)
                fx_sum += fx
                fx_sq_sum += fx * fx

            return {
                "samples": samples,
                "fx_sum": fx_sum,
                "fx_sq_sum": fx_sq_sum,
            }

        if workload_type == "prime_range_sieve":
            start = max(2, int(payload["range_start"]))
            end = int(payload["range_end"])
            count = 0
            largest: Optional[int] = None
            for n in range(start, end + 1):
                if n < 2:
                    continue
                if n in (2, 3):
                    count += 1
                    largest = n
                    continue
                if n % 2 == 0 or n % 3 == 0:
                    continue
                limit = math.isqrt(n)
                is_p = True
                f = 5
                while f <= limit:
                    if n % f == 0 or n % (f + 2) == 0:
                        is_p = False
                        break
                    f += 6
                if is_p:
                    count += 1
                    largest = n
            return {
                "prime_count": count,
                "largest_prime": largest,
                "range_size": max(0, end - start + 1),
            }

        if workload_type == "matrix_benchmark":
            dim = min(96, max(8, int(payload.get("matrix_dim", 48))))
            iterations = max(1, int(payload.get("iterations", 4)))
            rand = rng.random
            a_mat = [[rand() for _ in range(dim)] for _ in range(dim)]
            b_mat = [[rand() for _ in range(dim)] for _ in range(dim)]
            frob_sq = 0.0
            for _ in range(iterations):
                frob_sq = 0.0
                for i in range(dim):
                    row_a = a_mat[i]
                    for j in range(dim):
                        acc = 0.0
                        for k in range(dim):
                            acc += row_a[k] * b_mat[k][j]
                        frob_sq += acc * acc
            ops_count = iterations * (2 * dim * dim * dim)
            return {
                "frobenius_norm_sq": frob_sq,
                "ops_count": ops_count,
            }

        raise ValueError(f"Unsupported workload type: {workload_type}")

    def _run_task(self, task: dict[str, Any]) -> None:
        task_id = task["id"]
        with self._active_tasks_lock:
            self._active_task_ids.add(task_id)

        t0 = time.perf_counter()
        try:
            result = self._execute_vetted_task(task["workload_type"], task["payload"])
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            # Brief minimum realism pacing only if sub-millisecond so WebSocket updates remain observable
            if not self._stop_event.is_set():
                self._client.post(
                    f"{self.coordinator_url}/api/tasks/{task_id}/result",
                    json={
                        "device_id": self.device_id,
                        "execution_ms": round(elapsed_ms, 2),
                        "result": result,
                    },
                )
        except Exception as exc:
            try:
                self._client.post(
                    f"{self.coordinator_url}/api/tasks/{task_id}/fail",
                    json={"device_id": self.device_id, "error_message": str(exc)},
                )
            except Exception:
                pass
        finally:
            with self._active_tasks_lock:
                self._active_task_ids.discard(task_id)

    def run(self) -> None:
        if not self.register():
            print(f"[Worker:{self.name}] Could not connect to coordinator at {self.coordinator_url}.")
            sys.exit(1)

        hb_thread = threading.Thread(target=self._heartbeat_loop, daemon=True)
        hb_thread.start()

        try:
            while not self._stop_event.is_set():
                with self._active_tasks_lock:
                    busy_slots = len(self._active_task_ids)

                if busy_slots < self.max_tasks and self.device_id:
                    try:
                        resp = self._client.post(f"{self.coordinator_url}/api/workers/{self.device_id}/poll")
                        if resp.status_code == 200:
                            task = resp.json().get("task")
                            if task:
                                worker_thread = threading.Thread(
                                    target=self._run_task,
                                    args=(task,),
                                    daemon=True,
                                )
                                worker_thread.start()
                                continue
                    except Exception:
                        pass

                self._stop_event.wait(self.poll_interval)
        finally:
            self.shutdown()

    def shutdown(self) -> None:
        if not self._stop_event.is_set():
            self._stop_event.set()
        if self.device_id:
            try:
                self._client.post(f"{self.coordinator_url}/api/devices/{self.device_id}/disconnect")
            except Exception:
                pass
        self._client.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="AKSHAYA Distributed Compute Worker Agent")
    parser.add_argument("--coordinator", default="http://127.0.0.1:8001", help="Coordinator base URL")
    parser.add_argument("--name", default=socket.gethostname(), help="Display name for this device node")
    parser.add_argument("--contributor", default="Community Contributor", help="Contributor attribution name")
    parser.add_argument("--device-id", default=None, help="Optional persistent device ID")
    parser.add_argument("--max-tasks", type=int, default=2, help="Max concurrent task slots")
    parser.add_argument("--heartbeat-interval", type=float, default=3.0, help="Heartbeat interval in seconds")
    parser.add_argument("--poll-interval", type=float, default=0.8, help="Task poll interval in seconds")
    parser.add_argument("--managed-local", action="store_true", help="Flag indicating local coordinator-managed process")
    args = parser.parse_args()

    agent = AkshayaWorkerAgent(
        coordinator_url=args.coordinator,
        name=args.name,
        contributor_name=args.contributor,
        device_id=args.device_id,
        max_tasks=args.max_tasks,
        heartbeat_interval=args.heartbeat_interval,
        poll_interval=args.poll_interval,
        is_managed_local=args.managed_local,
    )

    def _handle_signal(_signum, _frame) -> None:
        agent.shutdown()
        sys.exit(0)

    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    agent.run()


if __name__ == "__main__":
    main()
