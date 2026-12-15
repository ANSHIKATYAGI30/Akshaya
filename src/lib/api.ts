const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || ''
).replace(/\/+$/, '');

import type {
  ActivityLog,
  AkshayaSettings,
  ComputeTask,
  ContributionsData,
  Device,
  DeviceAvailability,
  OverviewData,
  Workload,
  WorkloadCatalogItem,
  WorkloadType,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${url}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body && typeof body.detail === 'string') {
        detail = body.detail;
      }
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(detail);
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
};
