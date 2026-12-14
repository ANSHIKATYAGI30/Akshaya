import json
import math
from typing import Any


def validate_chunk_result(workload_type: str, payload: dict[str, Any], result: dict[str, Any]) -> tuple[bool, str]:
    """Validates mathematical invariants on worker-submitted chunk results."""
    if not isinstance(result, dict):
        return False, "Result payload must be a JSON object."

    if workload_type == "monte_carlo_pi":
        samples = result.get("samples")
        hits = result.get("hits")
        expected = payload.get("samples")
        if not isinstance(samples, int) or not isinstance(hits, int):
            return False, "Monte Carlo Pi result requires integer samples and hits."
        if samples != expected or hits < 0 or hits > samples:
            return False, "Invalid sample or hit bounds in Monte Carlo Pi chunk."
        return True, "ok"

    if workload_type == "monte_carlo_option_pricing":
        paths = result.get("paths")
        payoff_sum = result.get("discounted_payoff_sum")
        payoff_sq_sum = result.get("discounted_payoff_sq_sum")
        if not isinstance(paths, int) or paths != payload.get("samples"):
            return False, "Option pricing path count mismatch."
        if not isinstance(payoff_sum, (int, float)) or not isinstance(payoff_sq_sum, (int, float)):
            return False, "Payoff sums must be numeric."
        if math.isnan(payoff_sum) or math.isinf(payoff_sum) or payoff_sum < 0:
            return False, "Invalid payoff sum."
        return True, "ok"

    if workload_type == "monte_carlo_integration":
        samples = result.get("samples")
        fx_sum = result.get("fx_sum")
        fx_sq_sum = result.get("fx_sq_sum")
        if not isinstance(samples, int) or samples != payload.get("samples"):
            return False, "Integration sample count mismatch."
        if not isinstance(fx_sum, (int, float)) or not isinstance(fx_sq_sum, (int, float)):
            return False, "Function sum must be numeric."
        if math.isnan(fx_sum) or math.isinf(fx_sum):
            return False, "Invalid numerical integration result."
        return True, "ok"

    if workload_type == "prime_range_sieve":
        prime_count = result.get("prime_count")
        largest_prime = result.get("largest_prime")
        if not isinstance(prime_count, int) or prime_count < 0:
            return False, "Prime count must be a non-negative integer."
        if largest_prime is not None and not isinstance(largest_prime, int):
            return False, "Largest prime must be an integer or null."
        return True, "ok"

    if workload_type == "matrix_benchmark":
        frobenius_sq = result.get("frobenius_norm_sq")
        ops_count = result.get("ops_count")
        if not isinstance(frobenius_sq, (int, float)) or math.isnan(frobenius_sq) or frobenius_sq < 0:
            return False, "Invalid Frobenius norm result."
        if not isinstance(ops_count, int) or ops_count <= 0:
            return False, "Invalid operations count."
        return True, "ok"

    return False, f"Unsupported workload type: {workload_type}"


def aggregate_workload_results(
    workload_type: str,
    parameters: dict[str, Any],
    task_rows: list[Any],
) -> dict[str, Any]:
    """Aggregates all completed chunk results into a deterministic final summary."""
    total_exec_ms = 0.0
    worker_breakdown: dict[str, dict[str, Any]] = {}

    parsed_results: list[dict[str, Any]] = []
    for row in task_rows:
        res = json.loads(row["result_json"]) if row["result_json"] else {}
        parsed_results.append(res)
        exec_ms = float(row["execution_ms"] or 0.0)
        total_exec_ms += exec_ms
        dev_id = row["assigned_device_id"] or "unknown"
        if dev_id not in worker_breakdown:
            worker_breakdown[dev_id] = {"device_id": dev_id, "chunks": 0, "execution_ms": 0.0}
        worker_breakdown[dev_id]["chunks"] += 1
        worker_breakdown[dev_id]["execution_ms"] = round(worker_breakdown[dev_id]["execution_ms"] + exec_ms, 2)

    base_summary: dict[str, Any] = {
        "workload_type": workload_type,
        "chunks_aggregated": len(parsed_results),
        "total_worker_time_ms": round(total_exec_ms, 2),
        "avg_chunk_ms": round(total_exec_ms / max(1, len(parsed_results)), 2),
        "worker_breakdown": list(worker_breakdown.values()),
    }

    if workload_type == "monte_carlo_pi":
        total_samples = sum(int(r.get("samples", 0)) for r in parsed_results)
        total_hits = sum(int(r.get("hits", 0)) for r in parsed_results)
        pi_estimate = (4.0 * total_hits / total_samples) if total_samples > 0 else 0.0
        abs_error = abs(pi_estimate - math.pi)
        base_summary.update(
            {
                "primary_metric_label": "Estimated Pi",
                "primary_metric_value": round(pi_estimate, 8),
                "reference_value": round(math.pi, 8),
                "absolute_error": round(abs_error, 8),
                "accuracy_pct": round(max(0.0, (1.0 - abs_error / math.pi) * 100.0), 5),
                "total_samples": total_samples,
                "inside_quarter_circle_hits": total_hits,
            }
        )
        return base_summary

    if workload_type == "monte_carlo_option_pricing":
        total_paths = sum(int(r.get("paths", 0)) for r in parsed_results)
        sum_payoff = sum(float(r.get("discounted_payoff_sum", 0.0)) for r in parsed_results)
        sum_sq = sum(float(r.get("discounted_payoff_sq_sum", 0.0)) for r in parsed_results)
        mean_price = sum_payoff / max(1, total_paths)
        variance = max(0.0, (sum_sq / max(1, total_paths)) - (mean_price ** 2))
        std_error = math.sqrt(variance / max(1, total_paths))
        base_summary.update(
            {
                "primary_metric_label": "Estimated Option Price ($)",
                "primary_metric_value": round(mean_price, 4),
                "standard_error": round(std_error, 5),
                "confidence_95_interval": [round(mean_price - 1.96 * std_error, 4), round(mean_price + 1.96 * std_error, 4)],
                "total_paths": total_paths,
                "spot_price": parameters.get("spot_price", 100.0),
                "strike_price": parameters.get("strike_price", 105.0),
            }
        )
        return base_summary

    if workload_type == "monte_carlo_integration":
        total_samples = sum(int(r.get("samples", 0)) for r in parsed_results)
        fx_sum = sum(float(r.get("fx_sum", 0.0)) for r in parsed_results)
        fx_sq_sum = sum(float(r.get("fx_sq_sum", 0.0)) for r in parsed_results)
        a = float(parameters.get("lower_bound", 0.0))
        b = float(parameters.get("upper_bound", math.pi))
        width = b - a
        mean_fx = fx_sum / max(1, total_samples)
        integral_est = width * mean_fx
        var_fx = max(0.0, (fx_sq_sum / max(1, total_samples)) - (mean_fx ** 2))
        std_err = width * math.sqrt(var_fx / max(1, total_samples))
        base_summary.update(
            {
                "primary_metric_label": "Integral Estimate",
                "primary_metric_value": round(integral_est, 6),
                "standard_error": round(std_err, 6),
                "domain": [a, b],
                "total_samples": total_samples,
            }
        )
        return base_summary

    if workload_type == "prime_range_sieve":
        total_primes = sum(int(r.get("prime_count", 0)) for r in parsed_results)
        largest_primes = [r.get("largest_prime") for r in parsed_results if r.get("largest_prime") is not None]
        max_prime = max(largest_primes) if largest_primes else None
        base_summary.update(
            {
                "primary_metric_label": "Total Primes Discovered",
                "primary_metric_value": total_primes,
                "largest_prime": max_prime,
                "range_end": sum(int(r.get("range_size", 0)) for r in parsed_results),
            }
        )
        return base_summary

    if workload_type == "matrix_benchmark":
        total_frob_sq = sum(float(r.get("frobenius_norm_sq", 0.0)) for r in parsed_results)
        total_ops = sum(int(r.get("ops_count", 0)) for r in parsed_results)
        gflops = (total_ops / max(1.0, total_exec_ms / 1000.0)) / 1e9
        base_summary.update(
            {
                "primary_metric_label": "Aggregate Frobenius Norm",
                "primary_metric_value": round(math.sqrt(total_frob_sq), 4),
                "total_floating_ops": total_ops,
                "effective_gflops": round(gflops, 4),
            }
        )
        return base_summary

    return base_summary
