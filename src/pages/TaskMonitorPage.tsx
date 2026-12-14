import { useState } from 'react';
import { StatusText } from '../components/StatusText';
import { WORKLOAD_TYPE_LABELS, formatDurationMs, formatRelativeTime } from '../lib/format';
import type { ComputeTask, TaskStatus } from '../lib/types';

interface TaskMonitorPageProps {
  tasks: ComputeTask[];
  onSelectWorkload: (workloadId: string) => void;
}

export function TaskMonitorPage({ tasks, onSelectWorkload }: TaskMonitorPageProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [search, setSearch] = useState('');

  const filtered = tasks.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        t.id.toLowerCase().includes(q) ||
        (t.workload_name ?? '').toLowerCase().includes(q) ||
        (t.assigned_device_name ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const retryCount = tasks.filter((t) => t.attempts > 1).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0D10] border border-white/[0.08] rounded-lg w-fit">
          {(['all', 'pending', 'assigned', 'running', 'completed', 'failed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-[#101318] text-white border border-white/[0.1]'
                  : 'text-[#B8C0CC] hover:text-white border border-transparent'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <span className="text-xs text-[#B8C0CC] font-mono tabular-nums whitespace-nowrap">
            Retried chunks: <strong className="text-[#FFB000]">{retryCount}</strong>
          </span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter task, workload, worker..."
            className="px-3 py-1.5 text-xs bg-[#0B0D10] border border-white/[0.1] rounded-lg text-white placeholder:text-[#6B7482] focus:outline-none focus:border-[#00D9FF] w-56"
          />
        </div>
      </div>

      <div className="rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#B8C0CC]">
            {tasks.length === 0
              ? 'No distributed tasks have been queued yet. Submit a workload to observe live task leases.'
              : 'No tasks match the current filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-[#B8C0CC] bg-[#0B0D10]">
                  <th className="py-3 px-4">Task / Chunk</th>
                  <th className="py-3 px-4">Workload</th>
                  <th className="py-3 px-4">Assigned Worker</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Attempts / Retries</th>
                  <th className="py-3 px-4 text-right">Lease / Exec</th>
                  <th className="py-3 px-4 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono text-white">{t.id}</div>
                      <div className="text-[#8D96A5]">
                        Chunk #{t.chunk_index} · {WORKLOAD_TYPE_LABELS[t.workload_type]}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectWorkload(t.workload_id)}
                        className="text-white hover:text-[#00D9FF] text-left font-medium transition-colors"
                      >
                        {t.workload_name ?? t.workload_id}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-[#B8C0CC]">
                      {t.assigned_device_name ?? t.assigned_device_id ?? 'Queued'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={t.status} />
                      {t.error_message && (
                        <div className="mt-0.5 text-[11px] text-rose-400 max-w-[220px] truncate" title={t.error_message}>
                          {t.error_message}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <span className={t.attempts > 1 ? 'text-[#FFB000] font-semibold' : 'text-white'}>
                        {t.attempts} / {t.max_attempts}
                      </span>
                      {t.attempts > 1 && <div className="text-[11px] text-[#FFB000]/80">Reassigned</div>}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B8C0CC]">
                      {t.execution_ms !== null
                        ? formatDurationMs(t.execution_ms)
                        : t.lease_expires_at
                          ? 'Active lease'
                          : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#8D96A5]">
                      {formatRelativeTime(t.completed_at ?? t.assigned_at ?? t.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
