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
