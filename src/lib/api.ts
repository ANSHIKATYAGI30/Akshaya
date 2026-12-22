import type {
  ActivityLog,
  AkshayaSettings,
  AllocationRecommendationResponse,
  AllocationRecommendRequest,
  ComputeTask,
  ContributionsData,
  Device,
  DeviceAvailability,
  IntelligenceContext,
  IntelligenceStatus,
  OverviewData,
  Workload,
  WorkloadCatalogItem,
  WorkloadType,
} from './types';

const DEFAULT_PRODUCTION_API_URL = 'https://akshaya-jgrc.onrender.com';

function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    return configured;
  }
  if (typeof window !== 'undefined' && window.location.hostname === 'akshaya-mu.vercel.app') {
    return DEFAULT_PRODUCTION_API_URL;
  }
  return '';
}

export const API_BASE_URL = resolveApiBaseUrl();

export function getWebSocketUrl(path = '/ws/events'): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE_URL) {
    try {
      const parsed = new URL(API_BASE_URL);
      parsed.protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      parsed.pathname = `${parsed.pathname.replace(/\/+$/, '')}${normalizedPath}`;
      parsed.search = '';
      parsed.hash = '';
      return parsed.toString();
    } catch {
      // Fall through to current-origin WebSocket URL if API_BASE_URL is malformed
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${normalizedPath}`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const target = `${API_BASE_URL}${url}`;
  let res: Response;
  try {
    res = await fetch(target, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new Error(
      API_BASE_URL
        ? `Unable to reach the AKSHAYA backend at ${API_BASE_URL}. Verify the backend server is running and CORS is configured.`
        : 'Unable to reach the AKSHAYA backend API. Verify the FastAPI server is running.'
    );
  }

  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let detail: string | null = null;
    if (contentType.includes('application/json')) {
      try {
        const body = await res.json();
        if (body && typeof body.detail === 'string') {
          detail = body.detail;
        }
      } catch {
        // fall through to status-based error
      }
    }

    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error(
        detail ??
          `AKSHAYA backend is temporarily unavailable (HTTP ${res.status}). Check that the FastAPI server is running.`
      );
    }

    if (res.status === 404) {
      throw new Error(
        detail && detail !== 'Not Found'
          ? detail
          : `Endpoint not found (${url}). Verify the FastAPI router is mounted and VITE_API_BASE_URL points to the backend.`
      );
    }

    throw new Error(detail ?? `Request failed (HTTP ${res.status}) for ${url}.`);
  }

  if (!contentType.includes('application/json')) {
    throw new Error(
      `Expected JSON from ${url} but received '${contentType || 'unknown'}'. Check API proxy routing or VITE_API_BASE_URL.`
    );
  }

  return res.json() as Promise<T>;
}

export const api = {
  getOverview: () => requestJson<OverviewData>('/api/overview'),

  getDevices: () => requestJson<{ devices: Device[] }>('/api/devices'),

  registerDevice: (payload: {
    name: string;
    contributor_name: string;
    os_info: string;
    arch: string;
    cpu_cores: number;
    total_ram_gb: number;
    available_ram_gb: number;
    max_concurrent_tasks: number;
  }) =>
    requestJson<{ device: Device }>('/api/devices/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDevice: (
    deviceId: string,
    payload: { availability?: DeviceAvailability; max_concurrent_tasks?: number; name?: string }
  ) =>
    requestJson<{ device: Device }>(`/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteDevice: (deviceId: string) =>
    requestJson<{ deleted: string }>(`/api/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    }),

  spawnLocalWorker: (payload: {
    name: string;
    contributor_name: string;
    max_concurrent_tasks: number;
  }) =>
    requestJson<{ worker: { device_id: string; pid: number; name: string } }>('/api/workers/spawn-local', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  stopLocalWorker: (deviceId: string) =>
    requestJson<{ stopped: string }>(`/api/workers/${encodeURIComponent(deviceId)}/stop-local`, {
      method: 'POST',
    }),

  simulateWorkerCrash: (deviceId: string) =>
    requestJson<{ device_id: string; status: string; message: string }>(
      `/api/workers/${encodeURIComponent(deviceId)}/simulate-crash`,
      { method: 'POST' }
    ),

  getWorkloadCatalog: () =>
    requestJson<{ catalog: WorkloadCatalogItem[] }>('/api/workloads/catalog'),

  getWorkloads: (status = 'all') =>
    requestJson<{ workloads: Workload[] }>(`/api/workloads?status=${encodeURIComponent(status)}`),

  getWorkloadDetail: (workloadId: string) =>
    requestJson<{ workload: Workload }>(`/api/workloads/${encodeURIComponent(workloadId)}`),

  createWorkload: (payload: {
    name: string;
    workload_type: WorkloadType;
    submitted_by: string;
    priority: number;
    total_samples: number;
    chunk_size: number;
    parameters: Record<string, number>;
  }) =>
    requestJson<{ workload: Workload }>('/api/workloads', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTasks: (params?: { status?: string; workload_id?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.workload_id) q.set('workload_id', params.workload_id);
    if (params?.limit) q.set('limit', String(params.limit));
    return requestJson<{ tasks: ComputeTask[] }>(`/api/tasks?${q.toString()}`);
  },

  getContributions: () => requestJson<ContributionsData>('/api/contributions'),

  getActivityLogs: (eventType = 'all', limit = 150) =>
    requestJson<{ logs: ActivityLog[] }>(
      `/api/activity?event_type=${encodeURIComponent(eventType)}&limit=${limit}`
    ),

  getSettings: () => requestJson<{ settings: AkshayaSettings }>('/api/settings'),

  updateSettings: (payload: Partial<AkshayaSettings>) =>
    requestJson<{ settings: AkshayaSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getIntelligenceStatus: () => requestJson<IntelligenceStatus>('/api/intelligence/status'),

  getIntelligenceContext: () => requestJson<IntelligenceContext>('/api/intelligence/context'),

  requestAllocationRecommendation: (payload: AllocationRecommendRequest) =>
    requestJson<AllocationRecommendationResponse>('/api/intelligence/recommend', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
