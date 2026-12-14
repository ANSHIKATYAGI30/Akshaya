from typing import Any, Optional

WORKLOAD_MIN_RAM_GB = {
    "monte_carlo_pi": 0.25,
    "monte_carlo_option_pricing": 0.4,
    "monte_carlo_integration": 0.25,
    "prime_range_sieve": 0.5,
    "matrix_benchmark": 0.5,
}


def compute_worker_score(device: dict[str, Any], min_ram_gb: float = 0.25) -> Optional[float]:
    """
    Resource-aware scoring function.
    Returns None if device is ineligible (offline, paused, low RAM, or at task capacity).
    Higher score indicates more spare CPU, available RAM, and lower current task load.
    """
    if device["status"] == "offline":
        return None
    if device["availability"] != "available":
        return None
    if device["active_tasks"] >= device["max_concurrent_tasks"]:
        return None
    if device["available_ram_gb"] < min_ram_gb:
        return None

    cpu_headroom = max(0.05, 1.0 - (device["cpu_usage_pct"] / 100.0))
    cpu_score = device["cpu_cores"] * cpu_headroom * 3.0
    ram_score = min(device["available_ram_gb"], 64.0) * 1.8
    load_penalty = device["active_tasks"] * 5.0
    capacity_bonus = (device["max_concurrent_tasks"] - device["active_tasks"]) * 2.5

    return round(cpu_score + ram_score + capacity_bonus - load_penalty, 3)


def select_best_workers(
    devices: list[dict[str, Any]],
    workload_type: str,
    max_assignments: int = 10,
) -> list[dict[str, Any]]:
    """Ranks eligible workers by resource score for task distribution."""
    min_ram = WORKLOAD_MIN_RAM_GB.get(workload_type, 0.25)
    scored: list[tuple[float, dict[str, Any]]] = []
    for dev in devices:
        score = compute_worker_score(dev, min_ram_gb=min_ram)
        if score is not None:
            scored.append((score, dev))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in scored[:max_assignments]]


def is_device_eligible_for_task(device: dict[str, Any], workload_type: str) -> bool:
    min_ram = WORKLOAD_MIN_RAM_GB.get(workload_type, 0.25)
    return compute_worker_score(device, min_ram_gb=min_ram) is not None
