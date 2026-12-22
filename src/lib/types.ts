export type PageId =
  | 'landing'
  | 'overview'
  | 'devices'
  | 'network'
  | 'workloads'
  | 'workload-detail'
  | 'tasks'
  | 'contributions'
  | 'activity'
  | 'intelligence'
  | 'settings';

export type DeviceStatus = 'online' | 'busy' | 'offline';
export type DeviceAvailability = 'available' | 'paused' | 'draining';

export interface Device {
  id: string;
  name: string;
  contributor_name: string;
  os_info: string;
  arch: string;
  cpu_cores: number;
  cpu_freq_mhz: number;
  total_ram_gb: number;
  available_ram_gb: number;
  cpu_usage_pct: number;
  status: DeviceStatus;
  availability: DeviceAvailability;
  max_concurrent_tasks: number;
  active_tasks: number;
  worker_mode: string;
  is_managed_local: boolean;
  local_pid?: number | null;
  last_heartbeat: string;
  registered_at: string;
  total_tasks_completed: number;
  compute_credits: number;
}

export type WorkloadType =
  | 'monte_carlo_pi'
  | 'monte_carlo_option_pricing'
  | 'monte_carlo_integration'
  | 'prime_range_sieve'
  | 'matrix_benchmark';

export type WorkloadStatus = 'pending' | 'running' | 'completed' | 'failed';
export type TaskStatus = 'pending' | 'assigned' | 'running' | 'completed' | 'failed';

export interface WorkloadCatalogItem {
  type: WorkloadType;
  title: string;
  description: string;
  default_samples: number;
  default_chunk_size: number;
  parameters: Record<string, number>;
}

export interface Workload {
  id: string;
  name: string;
  workload_type: WorkloadType;
  submitted_by: string;
  priority: number;
  status: WorkloadStatus;
  total_samples: number;
  chunk_size: number;
  total_chunks: number;
  completed_chunks: number;
  failed_chunks: number;
  progress_pct: number;
  parameters: Record<string, unknown>;
  result: Record<string, unknown> | null;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  tasks?: ComputeTask[];
  assigned_workers?: Device[];
}

export interface ComputeTask {
  id: string;
  workload_id: string;
  workload_name?: string | null;
  chunk_index: number;
  workload_type: WorkloadType;
  payload: Record<string, unknown>;
  status: TaskStatus;
  assigned_device_id: string | null;
  assigned_device_name?: string | null;
  lease_expires_at: string | null;
  attempts: number;
  max_attempts: number;
  execution_ms: number | null;
  result: Record<string, unknown> | null;
  error_message: string | null;
  created_at: string;
  assigned_at: string | null;
  completed_at: string | null;
}

export interface ActivityLog {
  id: number;
  event_type: string;
  actor_type: string;
  actor_id: string | null;
  message: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface OverviewData {
  metrics: {
    total_devices: number;
    online_devices: number;
    busy_devices: number;
    total_online_cores: number;
    total_online_ram_gb: number;
    available_online_ram_gb: number;
    active_workloads: number;
    completed_workloads: number;
    total_workloads: number;
    completed_tasks: number;
    active_tasks: number;
    failed_tasks: number;
    total_compute_credits: number;
    network_utilization_pct: number;
    slot_utilization_pct: number;
    avg_cpu_pct: number;
  };
  recent_activity: ActivityLog[];
  recent_workloads: Workload[];
}

export interface ContributionsData {
  totals: {
    total_compute_credits: number;
    total_samples_processed: number;
    total_cpu_time_ms: number;
    total_records: number;
  };
  contributors: Array<{
    contributor_name: string;
    device_count: number;
    tasks_completed: number;
    total_compute_credits: number;
    total_samples: number;
    total_cpu_ms: number;
  }>;
  devices: Array<{
    device_id: string;
    device_name: string;
    contributor_name: string;
    status: DeviceStatus;
    total_tasks_completed: number;
    compute_credits: number;
  }>;
  history: Array<{
    id: string;
    device_id: string;
    device_name: string;
    contributor_name: string;
    workload_id: string;
    workload_name: string;
    task_id: string;
    compute_credits: number;
    cpu_time_ms: number;
    samples_processed: number;
    created_at: string;
  }>;
}

export interface AkshayaSettings {
  profile: {
    display_name: string;
    organization: string;
    email: string;
    default_contributor: string;
  };
  device_preferences: {
    max_cpu_allocation_pct: number;
    min_free_ram_gb: number;
    auto_accept_tasks: boolean;
    pause_on_battery: boolean;
  };
  worker_config: {
    heartbeat_interval_sec: number;
    poll_interval_sec: number;
    default_max_concurrent_tasks: number;
  };
  application: {
    heartbeat_timeout_sec: number;
    task_lease_duration_sec: number;
    default_max_attempts: number;
    default_chunk_size: number;
  };
}

export interface IntelligenceStatus {
  enabled: boolean;
  read_only_mode: boolean;
  ai_provider: string;
  ai_configured: boolean;
  model: string;
  timeout_sec: number;
  safety_guarantees: string[];
  telemetry_availability: {
    battery_status: string;
    per_device_cpu_limit: string;
    per_device_ram_reserve: string;
    network_latency_ms: string;
    gpu_metrics: string;
  };
}

export interface IntelligenceContext {
  tasks: Array<{
    id: string;
    workload_id: string;
    workload_name: string | null;
    chunk_index: number;
    workload_type: string;
    status: string;
    assigned_device_name: string | null;
    samples: number;
  }>;
  workloads: Array<{
    id: string;
    name: string;
    workload_type: string;
    priority: number;
    status: string;
    total_samples: number;
    total_chunks: number;
    completed_chunks: number;
  }>;
  device_summary: {
    total: number;
    online: number;
    busy: number;
    offline: number;
    available_flag: number;
  };
  global_constraints: {
    max_cpu_allocation_pct: number;
    min_free_ram_gb: number;
    pause_on_battery: boolean;
  };
  telemetry_availability: Record<string, string>;
  supported_workload_types: string[];
}

export interface AllocationRecommendRequest {
  task_id?: string;
  workload_id?: string;
  task_name?: string;
  workload_type?: string;
  priority?: number;
  required_ram_gb?: number;
  estimated_cpu_cores?: number;
  estimated_duration_sec?: number;
  complexity_hint?: 'low' | 'moderate' | 'high';
  include_ai_explanation?: boolean;
}

export interface RequirementSource {
  field: string;
  source: 'database' | 'user_input' | 'scheduler_default' | 'estimated' | 'unavailable';
  note: string;
}

export interface TaskRequirementProfile {
  source_kind: 'task' | 'workload' | 'custom';
  source_id: string | null;
  task_name: string;
  workload_type: string;
  priority: number;
  required_ram_gb: number;
  estimated_cpu_cores: number;
  estimated_duration_sec: number | null;
  complexity: 'low' | 'moderate' | 'high';
  total_samples: number | null;
  total_chunks: number | null;
  current_status: string | null;
  field_sources: RequirementSource[];
  missing_fields: string[];
}

export interface DeviceEvaluation {
  device_id: string;
  device_name: string;
  contributor_name: string;
  status: string;
  availability: string;
  cpu_cores: number;
  cpu_usage_pct: number;
  available_ram_gb: number;
  total_ram_gb: number;
  active_tasks: number;
  max_concurrent_tasks: number;
  total_tasks_completed: number;
  last_heartbeat: string;
  suitability_score: number;
  score_breakdown: {
    cpu_headroom_score: number;
    core_capacity_score: number;
    ram_fit_score: number;
    slot_availability_score: number;
    reliability_score: number;
    priority_alignment_score: number;
    total_score: number;
  };
  rank: number;
  lower_rank_reason: string | null;
  unavailable_metrics: string[];
}

export interface ExcludedDevice {
  device_id: string;
  device_name: string;
  status: string;
  availability: string;
  cpu_usage_pct: number;
  available_ram_gb: number;
  active_tasks: number;
  max_concurrent_tasks: number;
  reasons: string[];
}

export interface AllocationRecommendationResponse {
  recommendation_status: 'recommended' | 'no_suitable_device';
  read_only_notice: string;
  generated_at: string;
  task_profile: TaskRequirementProfile;
  constraints: {
    max_cpu_allocation_pct: number;
    min_free_ram_gb: number;
    pause_on_battery: boolean;
    pause_on_battery_enforced: boolean;
    pause_on_battery_note: string;
  };
  total_devices_evaluated: number;
  eligible_device_count: number;
  recommended_device: DeviceEvaluation | null;
  alternatives: DeviceEvaluation[];
  excluded_devices: ExcludedDevice[];
  ranking_method: string;
  ai_explanation: {
    status: 'available' | 'skipped' | 'unavailable' | 'error';
    model: string | null;
    latency_ms: number | null;
    summary: string | null;
    recommended_device_id: string | null;
    rationale_points: string[];
    alternative_notes: Record<string, string>;
    caveats: string[];
    error_message: string | null;
  };
  unavailable_resources_message: string | null;
}

