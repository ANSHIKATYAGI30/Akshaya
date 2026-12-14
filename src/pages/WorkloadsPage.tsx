import { useEffect, useState, type FormEvent } from 'react';
import { Play, Plus } from 'lucide-react';
import { StatusText } from '../components/StatusText';
import { api } from '../lib/api';
import { WORKLOAD_TYPE_LABELS, formatNumber, formatRelativeTime } from '../lib/format';
import type { Workload, WorkloadCatalogItem, WorkloadStatus, WorkloadType } from '../lib/types';

interface WorkloadsPageProps {
  workloads: Workload[];
  onSelectWorkload: (workloadId: string) => void;
  onRefresh: () => void;
}

export function WorkloadsPage({ workloads, onSelectWorkload, onRefresh }: WorkloadsPageProps) {
  const [catalog, setCatalog] = useState<WorkloadCatalogItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | WorkloadStatus>('all');
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  const [name, setName] = useState('Monte Carlo Pi — 1M Distributed Samples');
  const [workloadType, setWorkloadType] = useState<WorkloadType>('monte_carlo_pi');
  const [submittedBy, setSubmittedBy] = useState('');
  const [priority, setPriority] = useState(7);
  const [totalSamples, setTotalSamples] = useState(1_000_000);
  const [chunkSize, setChunkSize] = useState(50_000);
  const [spotPrice, setSpotPrice] = useState(100);
  const [strikePrice, setStrikePrice] = useState(105);
  const [lowerBound, setLowerBound] = useState(0);
  const [upperBound, setUpperBound] = useState(3.14159);
  const [matrixDim, setMatrixDim] = useState(48);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    api
      .getWorkloadCatalog()
      .then((res) => setCatalog(res.catalog))
      .catch(() => {});
  }, []);

  const handleSelectType = (t: WorkloadType) => {
    setWorkloadType(t);
    const found = catalog.find((c) => c.type === t);
    if (found) {
      setName(`${found.title} Batch`);
      setTotalSamples(found.default_samples);
      setChunkSize(found.default_chunk_size);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) {
      setErrorMsg('Workload name must be at least 3 characters.');
      return;
    }
    if (totalSamples < 10_000 || totalSamples > 25_000_000) {
      setErrorMsg('Total samples must be between 10,000 and 25,000,000.');
      return;
    }
    if (chunkSize < 5_000 || chunkSize > totalSamples) {
      setErrorMsg('Chunk size must be at least 5,000 and not exceed total samples.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const parameters: Record<string, number> = {};
    if (workloadType === 'monte_carlo_option_pricing') {
      parameters.spot_price = Number(spotPrice);
      parameters.strike_price = Number(strikePrice);
      parameters.rate = 0.045;
      parameters.volatility = 0.22;
      parameters.maturity_years = 1.0;
    } else if (workloadType === 'monte_carlo_integration') {
      parameters.lower_bound = Number(lowerBound);
      parameters.upper_bound = Number(upperBound);
    } else if (workloadType === 'matrix_benchmark') {
      parameters.matrix_dim = Number(matrixDim);
    }

    try {
      const res = await api.createWorkload({
        name: name.trim(),
        workload_type: workloadType,
        submitted_by: submittedBy.trim() || 'Operator',
        priority: Number(priority),
        total_samples: Number(totalSamples),
        chunk_size: Number(chunkSize),
        parameters,
      });
      setShowSubmitModal(false);
      onRefresh();
      onSelectWorkload(res.workload.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit workload.');
    } finally {
      setSubmitting(false);
    }
  };

  const runQuickMonteCarlo = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.createWorkload({
        name: `Monte Carlo Pi (1M Samples · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
        workload_type: 'monte_carlo_pi',
        submitted_by: 'Operator',
        priority: 8,
        total_samples: 1_000_000,
        chunk_size: 50_000,
        parameters: {},
      });
      onRefresh();
      onSelectWorkload(res.workload.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit workload.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredWorkloads = workloads.filter((w) =>
    statusFilter === 'all' ? true : w.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#0B0D10] border border-white/[0.08] rounded-lg w-fit">
          {(['all', 'pending', 'running', 'completed', 'failed'] as const).map((tab) => (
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

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={runQuickMonteCarlo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#101318] border border-white/[0.12] text-white rounded-lg hover:border-[#00D9FF]/60 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 text-[#00D9FF]" />
            <span>Submit 1M Monte Carlo Pi</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Submit Workload</span>
          </button>
        </div>
      </div>

      {errorMsg && !showSubmitModal && (
        <div className="px-4 py-3 rounded-lg bg-rose-950/30 border border-rose-500/30 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {catalog.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {catalog.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => {
                handleSelectType(item.type);
                setShowSubmitModal(true);
              }}
              className="p-4 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] hover:border-[#FFB000]/50 text-left transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="font-display text-xs font-semibold text-white">{item.title}</div>
                <p className="mt-1.5 text-xs text-[#B8C0CC] line-clamp-2">{item.description}</p>
              </div>
              <div className="mt-3 text-[11px] font-mono tabular-nums text-[#00D9FF]">
                {formatNumber(item.default_samples)} samples default
              </div>
            </button>
          ))}
        </div>
      )}

      <div className="rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] overflow-hidden">
        {filteredWorkloads.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-[#B8C0CC]">
              No workloads found. Submit a supported mathematical workload to partition tasks across connected workers.
            </p>
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors"
            >
              Submit Workload
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-[#B8C0CC] bg-[#0B0D10]">
                  <th className="py-3 px-4">Workload</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Priority</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4 text-right">Samples</th>
                  <th className="py-3 px-4 text-right">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filteredWorkloads.map((wl) => (
                  <tr
                    key={wl.id}
                    onClick={() => onSelectWorkload(wl.id)}
                    className="hover:bg-white/[0.03] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">{wl.name}</div>
                      <div className="text-xs text-[#B8C0CC]">
                        by {wl.submitted_by} · <span className="font-mono text-[#8D96A5]">{wl.id}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#B8C0CC]">
                      {WORKLOAD_TYPE_LABELS[wl.workload_type]}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={wl.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-white">
                      P{wl.priority}
                    </td>
                    <td className="py-3 px-4 min-w-[180px]">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#B8C0CC] mb-1">
                        <span>
                          {wl.completed_chunks}/{wl.total_chunks} chunks
                        </span>
                        <span>{wl.progress_pct.toFixed(0)}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#0B0D10] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            wl.status === 'failed'
                              ? 'bg-rose-500'
                              : wl.status === 'completed'
                                ? 'bg-[#00D9FF]'
                                : 'bg-[#FFB000]'
                          }`}
                          style={{ width: `${wl.progress_pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-white">
                      {formatNumber(wl.total_samples)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#8D96A5]">
                      {formatRelativeTime(wl.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-[#101318] border border-white/[0.12] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Submit Supported Workload
              </h3>
              <p className="mt-1 text-xs text-[#B8C0CC]">
                Only predefined vetted computational kernels are accepted for distributed execution.
              </p>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs text-[#B8C0CC] mb-1">Workload Type</label>
                <select
                  value={workloadType}
                  onChange={(e) => handleSelectType(e.target.value as WorkloadType)}
                  className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
                >
                  {Object.entries(WORKLOAD_TYPE_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-[#B8C0CC] mb-1">Workload Title</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#B8C0CC] mb-1">Submitted By</label>
                  <input
                    type="text"
                    required
                    value={submittedBy}
                    onChange={(e) => setSubmittedBy(e.target.value)}
                    placeholder="e.g. Your Name"
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#B8C0CC] mb-1">Priority (1–10)</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#B8C0CC] mb-1">Total Samples / Iterations</label>
                  <input
                    type="number"
                    min={10000}
                    max={25000000}
                    step={10000}
                    value={totalSamples}
                    onChange={(e) => setTotalSamples(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#B8C0CC] mb-1">Chunk Size</label>
                  <input
                    type="number"
                    min={5000}
                    max={2000000}
                    step={5000}
                    value={chunkSize}
                    onChange={(e) => setChunkSize(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                  />
                </div>
              </div>

              {workloadType === 'monte_carlo_option_pricing' && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs text-[#B8C0CC] mb-1">Spot Price ($)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={spotPrice}
                      onChange={(e) => setSpotPrice(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#B8C0CC] mb-1">Strike Price ($)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={strikePrice}
                      onChange={(e) => setStrikePrice(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                    />
                  </div>
                </div>
              )}

              {workloadType === 'monte_carlo_integration' && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs text-[#B8C0CC] mb-1">Lower Bound (a)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={lowerBound}
                      onChange={(e) => setLowerBound(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#B8C0CC] mb-1">Upper Bound (b)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={upperBound}
                      onChange={(e) => setUpperBound(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                    />
                  </div>
                </div>
              )}

              {workloadType === 'matrix_benchmark' && (
                <div className="pt-1">
                  <label className="block text-xs text-[#B8C0CC] mb-1">Matrix Dimension (N x N)</label>
                  <input
                    type="number"
                    min={8}
                    max={96}
                    value={matrixDim}
                    onChange={(e) => setMatrixDim(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#B8C0CC] bg-[#0B0D10] border border-white/[0.1] rounded-lg hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] disabled:opacity-50"
                >
                  {submitting ? 'Partitioning...' : 'Submit & Distribute'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
