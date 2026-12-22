from typing import Literal, Optional
from pydantic import BaseModel, Field


class AllocationRecommendRequest(BaseModel):
    task_id: Optional[str] = Field(default=None, description="Existing task ID from SQLite tasks table.")
    workload_id: Optional[str] = Field(default=None, description="Existing workload ID from SQLite workloads table.")
    # Optional custom / override task specification when not selecting an existing DB item
    task_name: Optional[str] = Field(default=None, max_length=120)
    workload_type: Optional[str] = Field(default=None, max_length=64)
    priority: Optional[int] = Field(default=None, ge=1, le=10)
    required_ram_gb: Optional[float] = Field(default=None, ge=0.05, le=1024.0)
    estimated_cpu_cores: Optional[int] = Field(default=None, ge=1, le=256)
    estimated_duration_sec: Optional[float] = Field(default=None, ge=1.0, le=86400.0)
    complexity_hint: Optional[Literal["low", "moderate", "high"]] = None
    include_ai_explanation: bool = True


class RequirementSource(BaseModel):
    field: str
    source: Literal["database", "user_input", "scheduler_default", "estimated", "unavailable"]
    note: str


class TaskRequirementProfile(BaseModel):
    source_kind: Literal["task", "workload", "custom"]
    source_id: Optional[str] = None
    task_name: str
    workload_type: str
    priority: int
    required_ram_gb: float
    estimated_cpu_cores: int
    estimated_duration_sec: Optional[float] = None
    complexity: Literal["low", "moderate", "high"]
    total_samples: Optional[int] = None
    total_chunks: Optional[int] = None
    current_status: Optional[str] = None
    field_sources: list[RequirementSource] = Field(default_factory=list)
    missing_fields: list[str] = Field(default_factory=list)


class ScoreBreakdown(BaseModel):
    cpu_headroom_score: float
    core_capacity_score: float
    ram_fit_score: float
    slot_availability_score: float
    reliability_score: float
    priority_alignment_score: float
    total_score: float


class DeviceTelemetryAvailability(BaseModel):
    battery_status: Literal["unavailable"] = "unavailable"
    per_device_cpu_limit: Literal["using_global_setting"] = "using_global_setting"
    per_device_ram_reserve: Literal["using_global_setting"] = "using_global_setting"
    network_latency_ms: Literal["unavailable"] = "unavailable"
    gpu_metrics: Literal["unavailable"] = "unavailable"


class DeviceEvaluation(BaseModel):
    device_id: str
    device_name: str
    contributor_name: str
    status: str
    availability: str
    cpu_cores: int
    cpu_usage_pct: float
    available_ram_gb: float
    total_ram_gb: float
    active_tasks: int
    max_concurrent_tasks: int
    total_tasks_completed: int
    last_heartbeat: str
    suitability_score: float
    score_breakdown: ScoreBreakdown
    rank: int
    lower_rank_reason: Optional[str] = None
    unavailable_metrics: list[str] = Field(default_factory=list)


class ExcludedDevice(BaseModel):
    device_id: str
    device_name: str
    status: str
    availability: str
    cpu_usage_pct: float
    available_ram_gb: float
    active_tasks: int
    max_concurrent_tasks: int
    reasons: list[str]


class GlobalConstraintsSnapshot(BaseModel):
    max_cpu_allocation_pct: float
    min_free_ram_gb: float
    pause_on_battery: bool
    pause_on_battery_enforced: bool = False
    pause_on_battery_note: str = "Battery status is not reported by worker heartbeats; cannot verify battery state."


class IntelligenceStatusResponse(BaseModel):
    enabled: bool = True
    read_only_mode: bool = True
    ai_provider: str = "Google Gemini API (server-side)"
    ai_configured: bool
    model: str
    timeout_sec: float
    safety_guarantees: list[str]
    telemetry_availability: DeviceTelemetryAvailability


class AIExplanation(BaseModel):
    status: Literal["available", "skipped", "unavailable", "error"]
    model: Optional[str] = None
    latency_ms: Optional[float] = None
    summary: Optional[str] = None
    recommended_device_id: Optional[str] = None
    rationale_points: list[str] = Field(default_factory=list)
    alternative_notes: dict[str, str] = Field(default_factory=dict)
    caveats: list[str] = Field(default_factory=list)
    error_message: Optional[str] = None


class AllocationRecommendationResponse(BaseModel):
    recommendation_status: Literal["recommended", "no_suitable_device"]
    read_only_notice: str
    generated_at: str
    task_profile: TaskRequirementProfile
    constraints: GlobalConstraintsSnapshot
    total_devices_evaluated: int
    eligible_device_count: int
    recommended_device: Optional[DeviceEvaluation] = None
    alternatives: list[DeviceEvaluation] = Field(default_factory=list)
    excluded_devices: list[ExcludedDevice] = Field(default_factory=list)
    ranking_method: str
    ai_explanation: AIExplanation
    unavailable_resources_message: Optional[str] = None
