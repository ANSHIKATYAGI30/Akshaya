import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatTimestamp } from '../lib/format';
import type { ActivityLog } from '../lib/types';

interface ActivityLogsPageProps {
  liveLogs: ActivityLog[];
}

const EVENT_FILTERS = [
  { id: 'all', label: 'All Events' },
  { id: 'device_registered', label: 'Registrations' },
  { id: 'worker_heartbeat', label: 'Heartbeats' },
  { id: 'task_assigned', label: 'Assignments' },
  { id: 'task_completed', label: 'Completions' },
  { id: 'task_retry', label: 'Retries' },
  { id: 'worker_offline', label: 'Disconnects' },
];

export function ActivityLogsPage({ liveLogs }: ActivityLogsPageProps) {
  const [filter, setFilter] = useState('all');
  const [logs, setLogs] = useState<ActivityLog[]>(liveLogs);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getActivityLogs(filter, 200)
      .then((res) => {
        if (active) setLogs(res.logs);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filter, liveLogs.length]);

  const eventColor = (type: string) => {
    if (type.includes('completed')) return 'text-emerald-400';
    if (type.includes('retry') || type.includes('assigned')) return 'text-[#FFB000]';
    if (type.includes('failed') || type.includes('offline')) return 'text-rose-400';
    return 'text-[#00D9FF]';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0D10] border border-white/[0.08] rounded-lg w-fit">
        {EVENT_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === f.id
                ? 'bg-[#101318] text-white border border-white/[0.1]'
                : 'text-[#B8C0CC] hover:text-white border border-transparent'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] overflow-hidden">
        {loading && logs.length === 0 ? (
          <div className="p-8 text-sm text-[#B8C0CC]">Loading activity logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#B8C0CC]">
            No activity logs recorded yet. Events appear automatically as devices register, heartbeat, and execute tasks.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-[#B8C0CC] bg-[#0B0D10]">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Event Type</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#8D96A5] whitespace-nowrap">
                      {formatTimestamp(log.created_at)}
                    </td>
                    <td className={`py-2.5 px-4 font-mono whitespace-nowrap ${eventColor(log.event_type)}`}>
                      {log.event_type}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#B8C0CC] whitespace-nowrap">
                      {log.actor_type}
                      {log.actor_id ? `:${log.actor_id}` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-white/90">{log.message}</td>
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
