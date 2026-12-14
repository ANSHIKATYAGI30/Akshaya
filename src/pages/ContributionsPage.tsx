import { useEffect, useState } from 'react';
import { StatusText } from '../components/StatusText';
import { api } from '../lib/api';
import { formatDurationMs, formatNumber, formatRelativeTime } from '../lib/format';
import type { ContributionsData } from '../lib/types';

interface ContributionsPageProps {
  liveVersion: number;
}

export function ContributionsPage({ liveVersion }: ContributionsPageProps) {
  const [data, setData] = useState<ContributionsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getContributions()
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load contributions.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [liveVersion]);

  if (loading && !data) {
    return <div className="h-48 rounded-xl bg-[#101318] border border-white/[0.08] animate-pulse" />;
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl bg-[#101318] border border-rose-500/40 text-sm text-rose-300">
        {error ?? 'Failed to load contribution records.'}
      </div>
    );
  }

  const maxCredits = Math.max(1, ...data.contributors.map((c) => c.total_compute_credits));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08]">
          <div className="text-xs text-[#B8C0CC]">Total COMPUTE CREDITS Earned</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-[#FFB000]">
            {formatNumber(data.totals.total_compute_credits, 2)}
          </div>
        </div>
        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08]">
          <div className="text-xs text-[#B8C0CC]">Verified Task Credits Recorded</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-white">
            {formatNumber(data.totals.total_records)}
          </div>
        </div>
        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08]">
          <div className="text-xs text-[#B8C0CC]">Samples Processed</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-white">
            {formatNumber(data.totals.total_samples_processed)}
          </div>
        </div>
        <div className="p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08]">
          <div className="text-xs text-[#B8C0CC]">Aggregate Worker CPU Time</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-[#00D9FF]">
            {formatDurationMs(data.totals.total_cpu_time_ms)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Contributor Compute Credits Leaderboard
          </h2>
          {data.contributors.length === 0 ? (
            <p className="text-sm text-[#B8C0CC] py-6">
              No compute credits recorded yet. Submit a workload with connected workers to earn COMPUTE CREDITS.
            </p>
          ) : (
            <div className="space-y-4">
              {data.contributors.map((c) => {
                const pct = (c.total_compute_credits / maxCredits) * 100;
                return (
                  <div key={c.contributor_name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-medium text-white">{c.contributor_name}</span>
                        <span className="text-[#8D96A5] ml-2 font-mono tabular-nums">
                          {c.tasks_completed} tasks · {c.device_count} node(s)
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-[#FFB000]">
                        {formatNumber(c.total_compute_credits, 2)} COMPUTE CREDITS
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#0B0D10] overflow-hidden">
                      <div className="h-full bg-[#FFB000]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Device Credit Balances
          </h2>
          {data.devices.length === 0 ? (
            <p className="text-sm text-[#B8C0CC] py-6">No registered devices.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {data.devices.map((d) => (
                <div key={d.device_id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-white">{d.device_name}</div>
                    <div className="text-[#B8C0CC]">{d.contributor_name}</div>
                  </div>
                  <div className="flex items-center gap-4">
                    <StatusText status={d.status} />
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-[#FFB000] font-semibold">
                        {formatNumber(d.compute_credits, 2)}
                      </div>
                      <div className="text-[#8D96A5]">{d.total_tasks_completed} tasks</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08]">
          <h2 className="font-display text-base font-semibold text-white">
            Persistent Contribution Ledger
          </h2>
        </div>
        {data.history.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#B8C0CC]">
            Contribution records will appear here as tasks are verified and credited.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-[#B8C0CC] bg-[#0B0D10]">
                  <th className="py-3 px-4">Record ID</th>
                  <th className="py-3 px-4">Contributor</th>
                  <th className="py-3 px-4">Device</th>
                  <th className="py-3 px-4">Workload</th>
                  <th className="py-3 px-4 text-right">Samples</th>
                  <th className="py-3 px-4 text-right">CPU Time</th>
                  <th className="py-3 px-4 text-right">COMPUTE CREDITS</th>
                  <th className="py-3 px-4 text-right">Recorded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {data.history.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 px-4 font-mono text-[#8D96A5]">{item.id}</td>
                    <td className="py-2.5 px-4 text-white font-medium">{item.contributor_name}</td>
                    <td className="py-2.5 px-4 text-[#B8C0CC]">{item.device_name}</td>
                    <td className="py-2.5 px-4 text-[#B8C0CC]">{item.workload_name}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-white">
                      {formatNumber(item.samples_processed)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#B8C0CC]">
                      {formatDurationMs(item.cpu_time_ms)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#FFB000] font-semibold">
                      +{formatNumber(item.compute_credits, 2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#8D96A5]">
                      {formatRelativeTime(item.created_at)}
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
