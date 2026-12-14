import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { StatusText } from '../components/StatusText';
import { api } from '../lib/api';
import {
  WORKLOAD_TYPE_LABELS,
  formatDurationMs,
  formatTimestamp,
} from '../lib/format';
import type { Workload } from '../lib/types';

interface WorkloadDetailPageProps {
  workloadId: string | null;
  liveVersion: number;
  onBack: () => void;
}

export function WorkloadDetailPage({ workloadId, liveVersion, onBack }: WorkloadDetailPageProps) {
  const [detail, setDetail] = useState<Workload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!workloadId) return;
    let active = true;
    api
      .getWorkloadDetail(workloadId)
      .then((res) => {
        if (active) {
          setDetail(res.workload);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load workload.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workloadId, liveVersion]);

  if (!workloadId) {
    return (
      <div className="p-8 rounded-xl bg-[#101318] border border-white/[0.08] text-center space-y-3">
        <p className="text-sm text-[#B8C0CC]">Select a workload from the Workloads page to inspect execution chunks and aggregated results.</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg"
        >
          Back to Workloads
        </button>
      </div>
    );
  }

  if (loading && !detail) {
    return <div className="h-48 rounded-xl bg-[#101318] border border-white/[0.08] animate-pulse" />;
  }

  if (error || !detail) {
    return (
      <div className="p-6 rounded-xl bg-[#101318] border border-rose-500/40 text-sm text-rose-300 space-y-3">
        <div>{error ?? 'Workload not found.'}</div>
        <button type="button" onClick={onBack} className="text-xs text-white underline">
          Return to Workloads
        </button>
      </div>
    );
  }

  const tasks = detail.tasks ?? [];
  const workers = detail.assigned_workers ?? [];
  const res = detail.result as Record<string, unknown> | null;
  const workerBreakdown = Array.isArray(res?.worker_breakdown)
    ? (res.worker_breakdown as Array<{ device_id: string; chunks: number; execution_ms: number }>)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#B8C0CC] hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Workloads</span>
        </button>
        <StatusText status={detail.status} />
      </div>

      <div className="p-6 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-white">{detail.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#B8C0CC]">
              <span className="font-mono text-[#00D9FF]">{detail.id}</span>
              <span aria-hidden="true">·</span>
              <span>{WORKLOAD_TYPE_LABELS[detail.workload_type]}</span>
              <span aria-hidden="true">·</span>
              <span>Submitted by {detail.submitted_by}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Priority P{detail.priority}</span>
            </div>
          </div>

          <div className="text-left md:text-right">
            <div className="text-xs text-[#B8C0CC]">Execution Progress</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-white">
              {detail.completed_chunks} / {detail.total_chunks} chunks ({detail.progress_pct.toFixed(0)}%)
            </div>
          </div>
        </div>

        <div className="h-2 w-full rounded-full bg-[#0B0D10] overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              detail.status === 'failed'
                ? 'bg-rose-500'
                : detail.status === 'completed'
                  ? 'bg-[#00D9FF]'
                  : 'bg-[#FFB000]'
            }`}
            style={{ width: `${detail.progress_pct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Aggregated Output
          </h2>

          {!res ? (
            <div className="py-8 text-sm text-[#B8C0CC]">
              Waiting for all {detail.total_chunks} chunks to complete and pass validation before final aggregation.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-[#0B0D10] border border-white/[0.08]">
                <div className="text-xs text-[#B8C0CC]">{String(res.primary_metric_label ?? 'Result')}</div>
                <div className="mt-1 font-mono tabular-nums text-3xl font-bold text-[#FFB000]">
                  {String(res.primary_metric_value)}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                {Object.entries(res)
                  .filter(
                    ([k]) =>
                      ![
                        'workload_type',
                        'primary_metric_label',
                        'primary_metric_value',
                        'worker_breakdown',
                      ].includes(k)
                  )
                  .map(([key, val]) => (
                    <div key={key} className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                      <div className="text-[#B8C0CC] capitalize">{key.replace(/_/g, ' ')}</div>
                      <div className="mt-1 font-mono tabular-nums text-white break-all">
                        {Array.isArray(val) ? `[${val.join(', ')}]` : String(val)}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Assigned Workers ({workers.length})
          </h2>
          {workers.length === 0 && workerBreakdown.length === 0 ? (
            <p className="text-sm text-[#B8C0CC] py-4">No worker nodes assigned yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {workers.map((w) => {
                const stats = workerBreakdown.find((b) => b.device_id === w.id);
                return (
                  <div key={w.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-white">{w.name}</div>
                      <div className="text-[#B8C0CC]">{w.contributor_name}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <StatusText status={w.status} />
                      {stats && (
                        <div className="mt-1 text-[#8D96A5]">
                          {stats.chunks} chunks · {formatDurationMs(stats.execution_ms)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08]">
          <h2 className="font-display text-base font-semibold text-white">
            Task Chunk Execution History
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-medium text-[#B8C0CC] bg-[#0B0D10]">
                <th className="py-2.5 px-4">Chunk</th>
                <th className="py-2.5 px-4">Task ID</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Assigned Worker</th>
                <th className="py-2.5 px-4 text-right">Attempts</th>
                <th className="py-2.5 px-4 text-right">Exec Time</th>
                <th className="py-2.5 px-4 text-right">Completed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {tasks.map((t) => (
                <tr key={t.id} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-[#B8C0CC]">
                    #{t.chunk_index}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-white">{t.id}</td>
                  <td className="py-2.5 px-4">
                    <StatusText status={t.status} />
                  </td>
                  <td className="py-2.5 px-4 text-[#B8C0CC]">
                    {t.assigned_device_name ?? t.assigned_device_id ?? 'Unassigned'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-white">
                    {t.attempts}/{t.max_attempts}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-white">
                    {formatDurationMs(t.execution_ms)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#8D96A5]">
                    {formatTimestamp(t.completed_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
