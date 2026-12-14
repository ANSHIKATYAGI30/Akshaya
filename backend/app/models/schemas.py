from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

AllowedWorkloadType = Literal[
    "monte_carlo_pi",
    "monte_carlo_option_pricing",
    "monte_carlo_integration",
    "prime_range_sieve",
    "matrix_benchmark",
]

DeviceAvailability = Literal["available", "paused", "draining"]


class DeviceRegisterRequest(BaseModel):
    id: Optional[str] = Field(default=None, max_length=64)
    name: str = Field(..., min_length=2, max_length=80)
    contributor_name: str = Field(default="Community Contributor", min_length=2, max_length=80)
    os_info: str = Field(default="Linux", min_length=1, max_length=80)
    arch: str = Field(default="x86_64", min_length=1, max_length=32)
    cpu_cores: int = Field(..., ge=1, le=512)
    cpu_freq_mhz: float = Field(default=2400.0, ge=0.0, le=10000.0)
    total_ram_gb: float = Field(..., gt=0.1, le=4096.0)
    available_ram_gb: float = Field(..., ge=0.0, le=4096.0)
    cpu_usage_pct: float = Field(default=5.0, ge=0.0, le=100.0)
    max_concurrent_tasks: int = Field(default=2, ge=1, le=32)
    worker_mode: str = Field(default="external", max_length=32)
    is_managed_local: bool = False


class DeviceHeartbeatRequest(BaseModel):
    available_ram_gb: float = Field(..., ge=0.0, le=4096.0)
    cpu_usage_pct: float = Field(..., ge=0.0, le=100.0)
    cpu_freq_mhz: Optional[float] = Field(default=None, ge=0.0, le=10000.0)
    active_task_ids: list[str] = Field(default_factory=list)


class DeviceUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    availability: Optional[DeviceAvailability] = None
    max_concurrent_tasks: Optional[int] = Field(default=None, ge=1, le=32)


class WorkloadCreateRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    workload_type: AllowedWorkloadType
    submitted_by: str = Field(default="Researcher", min_length=2, max_length=80)
    priority: int = Field(default=5, ge=1, le=10)
    total_samples: int = Field(default=1_000_000, ge=10_000, le=25_000_000)
    chunk_size: int = Field(default=50_000, ge=5_000, le=2_000_000)
    parameters: dict[str, Any] = Field(default_factory=dict)


class TaskResultSubmitRequest(BaseModel):
    device_id: str = Field(..., min_length=1, max_length=64)
    execution_ms: float = Field(..., ge=0.0, le=3_600_000.0)
    result: dict[str, Any]


class TaskFailureSubmitRequest(BaseModel):
    device_id: str = Field(..., min_length=1, max_length=64)
    error_message: str = Field(..., min_length=1, max_length=500)


class LocalWorkerSpawnRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    contributor_name: str = Field(default="Local Node Operator", min_length=2, max_length=80)
    max_concurrent_tasks: int = Field(default=2, ge=1, le=8)


class SettingsUpdateRequest(BaseModel):
    profile: Optional[dict[str, Any]] = None
    device_preferences: Optional[dict[str, Any]] = None
    worker_config: Optional[dict[str, Any]] = None
    application: Optional[dict[str, Any]] = None
