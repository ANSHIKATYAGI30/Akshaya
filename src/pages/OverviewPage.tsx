import { ArrowRight } from 'lucide-react';
import { StatusText } from '../components/StatusText';
import { WORKLOAD_TYPE_LABELS, formatNumber, formatRelativeTime } from '../lib/format';
import type { Device, OverviewData, PageId } from '../lib/types';

interface OverviewPageProps {
  overview: OverviewData | null;
  devices: Device[];
  loading: boolean;
  error: string | null;
  onNavigate: (page: PageId, workloadId?: string) => void;
}

export function OverviewPage({
  overview,
  devices,
  loading,
  error,
  onNavigate,
}: OverviewPageProps) {
  if (loading && !overview) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-32 rounded-xl bg-[#101318] border border-white/[0.08]" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="p-6 rounded-xl bg-[#101318] border border-rose-500/40 text-sm text-rose-300">
        Could not load coordinator overview: {error}
      </div>
    );
  }

  const m = overview?.metrics;
  const recentWorkloads = overview?.recent_workloads ?? [];
  const recentActivity = overview?.recent_activity ?? [];
  const onlineNodes = devices.filter((d) => d.status !== 'offline');

  return (
    <div className="space-y-6">
      {/* Primary KPI Grid — 100% backed by SQLite */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] hover:border-white/[0.14] transition-colors">
          <div className="flex items-center justify-between text-xs text-[#B8C0CC]">
            <span>Registered Devices</span>
            <span className="font-mono text-[#00D9FF]">{formatNumber(m?.online_devices)} online</span>
          </div>
          <div className="mt-2.5 font-mono tabular-nums text-3xl font-bold text-white">
            {formatNumber(m?.total_devices)}
          </div>
          <div className="mt-2 text-xs text-[#8D96A5] font-mono tabular-nums">
            {formatNumber(m?.total_online_cores)} cores · {formatNumber(m?.available_online_ram_gb, 1)} GB free RAM
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] hover:border-white/[0.14] transition-colors">
          <div className="flex items-center justify-between text-xs text-[#B8C0CC]">
            <span>Online Workers</span>
            <span className="font-mono text-[#FFB000]">{formatNumber(m?.busy_devices)} busy</span>
          </div>
          <div className="mt-2.5 font-mono tabular-nums text-3xl font-bold text-[#00D9FF]">
            {formatNumber(m?.online_devices)}
          </div>
          <div className="mt-2 text-xs text-[#8D96A5] font-mono tabular-nums">
            Slot saturation: {formatNumber(m?.slot_utilization_pct, 1)}%
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] hover:border-white/[0.14] transition-colors">
          <div className="flex items-center justify-between text-xs text-[#B8C0CC]">
            <span>Active Workloads</span>
            <span className="font-mono text-[#B8C0CC]">{formatNumber(m?.completed_workloads)} completed</span>
          </div>
          <div className="mt-2.5 font-mono tabular-nums text-3xl font-bold text-white">
            {formatNumber(m?.active_workloads)}
          </div>
          <div className="mt-2 text-xs text-[#8D96A5] font-mono tabular-nums">
            {formatNumber(m?.active_tasks)} in-flight tasks · {formatNumber(m?.total_workloads)} total jobs
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] hover:border-white/[0.14] transition-colors">
          <div className="flex items-center justify-between text-xs text-[#B8C0CC]">
            <span>Completed Tasks</span>
            <span className="font-mono text-[#8D96A5]">{formatNumber(m?.failed_tasks)} failed</span>
          </div>
          <div className="mt-2.5 font-mono tabular-nums text-3xl font-bold text-white">
            {formatNumber(m?.completed_tasks)}
          </div>
          <div className="mt-2 text-xs text-[#8D96A5]">Verified chunk executions</div>
        </div>

        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] hover:border-white/[0.14] transition-colors">
          <div className="flex items-center justify-between text-xs text-[#B8C0CC]">
            <span>Compute Credits</span>
            <span className="font-mono text-[#FFB000]">COMPUTE CREDITS</span>
          </div>
          <div className="mt-2.5 font-mono tabular-nums text-3xl font-bold text-[#FFB000]">
            {formatNumber(m?.total_compute_credits, 2)}
          </div>
          <div className="mt-2 text-xs text-[#8D96A5]">Persistent ledger balance</div>
        </div>

        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] hover:border-white/[0.14] transition-colors">
          <div className="flex items-center justify-between text-xs text-[#B8C0CC]">
            <span>Network Utilization</span>
            <span className="font-mono tabular-nums text-[#00D9FF]">{formatNumber(m?.avg_cpu_pct, 1)}% avg CPU</span>
          </div>
          <div className="mt-2.5 font-mono tabular-nums text-3xl font-bold text-white">
            {formatNumber(m?.network_utilization_pct, 1)}%
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-[#0B0D10] overflow-hidden border border-white/[0.05]">
            <div
              className="h-full bg-[#00D9FF] transition-all duration-300"
              style={{ width: `${Math.min(100, m?.network_utilization_pct ?? 0)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Node Utilization + Recent Workloads */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Active Node Capacity
              </h2>
              <p className="text-xs text-[#B8C0CC]">Real-time CPU and RAM telemetry from connected workers</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('devices')}
              className="text-xs font-medium text-[#00D9FF] hover:underline whitespace-nowrap"
            >
              Manage Devices →
            </button>
          </div>

          {onlineNodes.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-[#B8C0CC]">
                No worker nodes are currently online.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('devices')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors"
              >
                <span>Register or Launch Worker</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {onlineNodes.slice(0, 6).map((dev) => {
                const memUsedPct =
                  dev.total_ram_gb > 0
                    ? Math.max(0, Math.min(100, ((dev.total_ram_gb - dev.available_ram_gb) / dev.total_ram_gb) * 100))
                    : 0;
                return (
                  <div key={dev.id} className="space-y-1.5 pb-3 border-b border-white/[0.06] last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-white truncate">{dev.name}</span>
                        <span className="text-[#6B7482]">·</span>
                        <StatusText status={dev.status} />
                      </div>
                      <span className="font-mono tabular-nums text-[#B8C0CC] shrink-0">
                        {dev.active_tasks}/{dev.max_concurrent_tasks} tasks
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-[11px] text-[#B8C0CC] font-mono tabular-nums">
                      <div>
                        <div className="flex justify-between mb-1">
                          <span>CPU ({dev.cpu_cores}c)</span>
                          <span>{dev.cpu_usage_pct.toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#0B0D10] overflow-hidden">
                          <div
                            className="h-full bg-[#FFB000] transition-all duration-300"
                            style={{ width: `${Math.min(100, dev.cpu_usage_pct)}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span>RAM ({dev.total_ram_gb.toFixed(1)}G)</span>
                          <span>{memUsedPct.toFixed(0)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#0B0D10] overflow-hidden">
                          <div
                            className="h-full bg-[#00D9FF] transition-all duration-300"
                            style={{ width: `${memUsedPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Recent Workloads
              </h2>
              <p className="text-xs text-[#B8C0CC]">Distributed jobs stored in SQLite</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('workloads')}
              className="text-xs font-medium text-[#FFB000] hover:underline whitespace-nowrap"
            >
              All Workloads →
            </button>
          </div>

          {recentWorkloads.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-[#B8C0CC]">No workloads have been submitted yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('workloads')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors"
              >
                <span>Submit Workload</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentWorkloads.map((wl) => (
                <button
                  key={wl.id}
                  type="button"
                  onClick={() => onNavigate('workload-detail', wl.id)}
                  className="w-full py-3 text-left hover:bg-white/[0.03] px-2 -mx-2 rounded-lg transition-colors flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{wl.name}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[#B8C0CC]">
                      <span>{WORKLOAD_TYPE_LABELS[wl.workload_type]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {wl.completed_chunks}/{wl.total_chunks} chunks
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusText status={wl.status} />
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-[#8D96A5]">
                      {wl.progress_pct.toFixed(0)}%
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Network Activity */}
      <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08]">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Recent Network Activity
            </h2>
            <p className="text-xs text-[#B8C0CC]">Live coordinator event log</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('activity')}
            className="text-xs font-medium text-[#00D9FF] hover:underline whitespace-nowrap"
          >
            Full Audit Log →
          </button>
        </div>

        {recentActivity.length === 0 ? (
          <p className="text-sm text-[#B8C0CC] py-6 text-center">
            No coordinator events recorded yet. Register a device or submit a workload to begin.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {recentActivity.slice(0, 8).map((log) => (
              <div key={log.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <span className="font-mono text-[#00D9FF] mr-2.5">{log.event_type}</span>
                  <span className="text-white/90">{log.message}</span>
                </div>
                <span className="font-mono tabular-nums text-[#8D96A5] shrink-0">
                  {formatRelativeTime(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
