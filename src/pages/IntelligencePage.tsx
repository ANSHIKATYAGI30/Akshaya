import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  HardDrive,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { StatusText } from '../components/StatusText';
import { api } from '../lib/api';
import { WORKLOAD_TYPE_LABELS, formatNumber, formatRelativeTime } from '../lib/format';
import type {
  AllocationRecommendationResponse,
  AllocationRecommendRequest,
  DeviceEvaluation,
  IntelligenceContext,
  IntelligenceStatus,
  PageId,
  WorkloadType,
} from '../lib/types';

interface IntelligencePageProps {
  onNavigate: (page: PageId) => void;
  liveVersion: number;
}

type InputMode = 'task' | 'workload' | 'custom';

function formatWorkloadType(type: string): string {
  return WORKLOAD_TYPE_LABELS[type as WorkloadType] ?? type;
}

function getSourceLabel(source: string): string {
  switch (source) {
    case 'database':
      return 'SQLite';
    case 'user_input':
      return 'User input';
    case 'scheduler_default':
      return 'Scheduler default';
    case 'estimated':
      return 'Estimated';
    default:
      return 'Unavailable';
  }
}

export function IntelligencePage({ onNavigate, liveVersion }: IntelligencePageProps) {
  const [status, setStatus] = useState<IntelligenceStatus | null>(null);
  const [context, setContext] = useState<IntelligenceContext | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [contextError, setContextError] = useState<string | null>(null);

  const [mode, setMode] = useState<InputMode>('custom');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [selectedWorkloadId, setSelectedWorkloadId] = useState('');
  const [customName, setCustomName] = useState('');
  const [customType, setCustomType] = useState<string>('monte_carlo_pi');
  const [priority, setPriority] = useState<string>('');
  const [requiredRamGb, setRequiredRamGb] = useState<string>('');
  const [estimatedCores, setEstimatedCores] = useState<string>('');
  const [estimatedDurationSec, setEstimatedDurationSec] = useState<string>('');
  const [complexityHint, setComplexityHint] = useState<'' | 'low' | 'moderate' | 'high'>('');
  const [includeAi, setIncludeAi] = useState(true);

  const [running, setRunning] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [result, setResult] = useState<AllocationRecommendationResponse | null>(null);

  const loadContext = useCallback(async () => {
    try {
      const [st, ctx] = await Promise.all([
        api.getIntelligenceStatus(),
        api.getIntelligenceContext(),
      ]);
      setStatus(st);
      setContext(ctx);
      setContextError(null);
      setSelectedTaskId((prev) => {
        if (prev && ctx.tasks.some((t) => t.id === prev)) return prev;
        return ctx.tasks[0]?.id ?? '';
      });
      setSelectedWorkloadId((prev) => {
        if (prev && ctx.workloads.some((w) => w.id === prev)) return prev;
        return ctx.workloads[0]?.id ?? '';
      });
    } catch (err) {
      setContextError(err instanceof Error ? err.message : 'Unable to load intelligence context.');
    } finally {
      setContextLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContext();
  }, [loadContext, liveVersion]);

  // Automatically default input mode to existing task or workload when records appear on first load
  const [modeInitialized, setModeInitialized] = useState(false);
  useEffect(() => {
    if (!context || modeInitialized) return;
    if (context.tasks.length > 0) {
      setMode('task');
    } else if (context.workloads.length > 0) {
      setMode('workload');
    } else {
      setMode('custom');
    }
    setModeInitialized(true);
  }, [context, modeInitialized]);

  const buildPayload = (): AllocationRecommendRequest => {
    const payload: AllocationRecommendRequest = {
      include_ai_explanation: includeAi,
    };

    if (mode === 'task' && selectedTaskId) {
      payload.task_id = selectedTaskId;
    } else if (mode === 'workload' && selectedWorkloadId) {
      payload.workload_id = selectedWorkloadId;
    } else {
      if (customName.trim()) payload.task_name = customName.trim();
      if (customType) payload.workload_type = customType;
    }

    if (priority.trim() !== '') {
      const parsed = Number.parseInt(priority, 10);
      if (Number.isFinite(parsed)) payload.priority = Math.max(1, Math.min(10, parsed));
    }
    if (requiredRamGb.trim() !== '') {
      const parsed = Number.parseFloat(requiredRamGb);
      if (Number.isFinite(parsed) && parsed > 0) payload.required_ram_gb = parsed;
    }
    if (estimatedCores.trim() !== '') {
      const parsed = Number.parseInt(estimatedCores, 10);
      if (Number.isFinite(parsed) && parsed >= 1) payload.estimated_cpu_cores = parsed;
    }
    if (estimatedDurationSec.trim() !== '') {
      const parsed = Number.parseFloat(estimatedDurationSec);
      if (Number.isFinite(parsed) && parsed >= 1) payload.estimated_duration_sec = parsed;
    }
    if (complexityHint) {
      payload.complexity_hint = complexityHint;
    }

    return payload;
  };

  const handleRecommend = async () => {
    setRunning(true);
    setRecError(null);
    try {
      const res = await api.requestAllocationRecommendation(buildPayload());
      setResult(res);
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Failed to generate recommendation.');
    } finally {
      setRunning(false);
    }
  };

  const canSubmit =
    !running &&
    ((mode === 'task' && Boolean(selectedTaskId)) ||
      (mode === 'workload' && Boolean(selectedWorkloadId)) ||
      mode === 'custom');

  const eligibleDevices: DeviceEvaluation[] = result
    ? [
        ...(result.recommended_device ? [result.recommended_device] : []),
        ...result.alternatives,
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Header Banner — AKSHAYA INTELLIGENCE */}
      <section className="p-6 rounded-xl bg-[#101318]/92 backdrop-blur-sm border border-white/[0.08]">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#00D9FF]">
              <BrainCircuit className="h-4 w-4 shrink-0" />
              <span>AKSHAYA Intelligence</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Smart Task Allocation
            </h1>
            <p className="text-sm text-[#B8C0CC] leading-relaxed">
              Evaluates real-time CPU utilization, free RAM, active task slots, and global allocation limits
              to recommend the most suitable computing device for a task.
            </p>
          </div>

          <div className="shrink-0 flex flex-col items-start lg:items-end gap-1.5 text-xs">
            <div className="inline-flex items-center gap-1.5 text-[#00D9FF] font-mono">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Recommendation Only · Read-Only</span>
            </div>
            <div className="text-[#8D96A5] font-mono tabular-nums">
              {status ? (
                <>
                  AI Engine: {status.ai_configured ? 'Configured' : 'Not configured'} · {status.model}
                </>
              ) : (
                'Checking AI status...'
              )}
            </div>
            {context && (
              <div className="text-[#8D96A5] font-mono tabular-nums">
                {formatNumber(context.device_summary.online + context.device_summary.busy)} active ·{' '}
                {formatNumber(context.device_summary.offline)} offline ·{' '}
                {formatNumber(context.device_summary.total)} total devices
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-white/[0.06] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#8D96A5]">
          <span>Never auto-assigns tasks</span>
          <span aria-hidden="true">·</span>
          <span>Never alters CPU/RAM limits or battery preferences</span>
          <span aria-hidden="true">·</span>
          <span>Battery telemetry: unavailable on current worker agents</span>
        </div>
      </section>

      {contextError && (
        <div className="p-4 rounded-xl bg-[#101318]/92 border border-rose-500/40 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-300">
          <span>Could not load task &amp; device context: {contextError}</span>
          <button
            type="button"
            onClick={loadContext}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/[0.06] hover:bg-white/[0.1] rounded-lg transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Task Selection & Parameter Form */}
      <section className="p-6 rounded-xl bg-[#101318]/92 backdrop-blur-sm border border-white/[0.08] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Task Input</h2>
            <p className="text-xs text-[#8D96A5] mt-0.5">
              Select a persisted task or workload from SQLite, or define custom task requirements.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-lg bg-[#0B0D10] border border-white/[0.08] self-start">
            {(
              [
                { id: 'task', label: 'Existing Task' },
                { id: 'workload', label: 'Existing Workload' },
                { id: 'custom', label: 'Custom Spec' },
              ] as Array<{ id: InputMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === tab.id
                    ? 'bg-[#181C24] text-white'
                    : 'text-[#8D96A5] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {contextLoading && !context ? (
          <div className="h-24 rounded-lg bg-[#0B0D10] border border-white/[0.06] animate-pulse" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {mode === 'task' && (
              <div className="md:col-span-2 lg:col-span-3 space-y-1.5">
                <label className="block text-xs font-medium text-[#B8C0CC]" htmlFor="intel-task-select">
                  Select Task ({context?.tasks.length ?? 0} in database)
                </label>
                {context && context.tasks.length > 0 ? (
                  <select
                    id="intel-task-select"
                    value={selectedTaskId}
                    onChange={(e) => setSelectedTaskId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-[#0B0D10] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#00D9FF]"
                  >
                    {context.tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.workload_name ?? t.workload_id} · Chunk #{t.chunk_index} ({t.status}) — {t.id}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="px-4 py-3 text-xs text-[#B8C0CC] bg-[#0B0D10] border border-white/[0.08] rounded-lg flex flex-wrap items-center justify-between gap-2">
                    <span>No tasks exist in SQLite yet. Submit a workload or switch to Custom Spec.</span>
                    <button
                      type="button"
                      onClick={() => setMode('custom')}
                      className="text-[#00D9FF] hover:underline whitespace-nowrap"
                    >
                      Use Custom Spec
                    </button>
                  </div>
                )}
              </div>
            )}

            {mode === 'workload' && (
              <div className="md:col-span-2 lg:col-span-3 space-y-1.5">
                <label className="block text-xs font-medium text-[#B8C0CC]" htmlFor="intel-workload-select">
                  Select Workload ({context?.workloads.length ?? 0} in database)
                </label>
                {context && context.workloads.length > 0 ? (
                  <select
                    id="intel-workload-select"
                    value={selectedWorkloadId}
                    onChange={(e) => setSelectedWorkloadId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-[#0B0D10] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#00D9FF]"
                  >
                    {context.workloads.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatWorkloadType(w.workload_type)} · Priority {w.priority}/10 · {w.status})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="px-4 py-3 text-xs text-[#B8C0CC] bg-[#0B0D10] border border-white/[0.08] rounded-lg flex flex-wrap items-center justify-between gap-2">
                    <span>No workloads exist in SQLite yet. Submit a workload or switch to Custom Spec.</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('workloads')}
                      className="text-[#FFB000] hover:underline whitespace-nowrap"
                    >
                      Go to Workloads
                    </button>
                  </div>
                )}
              </div>
            )}

            {mode === 'custom' && (
              <>
                <div className="md:col-span-2 space-y-1.5">
                  <label className="block text-xs font-medium text-[#B8C0CC]" htmlFor="intel-custom-name">
                    Task Name (optional)
                  </label>
                  <input
                    id="intel-custom-name"
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g., Matrix Norm Stress Batch"
                    className="w-full px-3 py-2.5 text-sm bg-[#0B0D10] border border-white/[0.12] rounded-lg text-white placeholder-[#6B7482] focus:outline-none focus:border-[#00D9FF]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#B8C0CC]" htmlFor="intel-custom-type">
                    Workload Type
                  </label>
                  <select
                    id="intel-custom-type"
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-[#0B0D10] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#00D9FF]"
                  >
                    {(context?.supported_workload_types ?? [
                      'monte_carlo_pi',
                      'monte_carlo_option_pricing',
                      'monte_carlo_integration',
                      'prime_range_sieve',
                      'matrix_benchmark',
                    ]).map((wt) => (
                      <option key={wt} value={wt}>
                        {formatWorkloadType(wt)}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#B8C0CC]" htmlFor="intel-priority">
                Priority (1–10, optional override)
              </label>
              <input
                id="intel-priority"
                type="number"
                min={1}
                max={10}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                placeholder="Inherited or 5"
                className="w-full px-3 py-2 text-sm font-mono bg-[#0B0D10] border border-white/[0.12] rounded-lg text-white placeholder-[#6B7482] focus:outline-none focus:border-[#00D9FF]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#B8C0CC]" htmlFor="intel-ram">
                Min RAM Required (GB, optional)
              </label>
              <input
                id="intel-ram"
                type="number"
                min={0.1}
                step={0.1}
                value={requiredRamGb}
                onChange={(e) => setRequiredRamGb(e.target.value)}
                placeholder="Scheduler minimum"
                className="w-full px-3 py-2 text-sm font-mono bg-[#0B0D10] border border-white/[0.12] rounded-lg text-white placeholder-[#6B7482] focus:outline-none focus:border-[#00D9FF]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#B8C0CC]" htmlFor="intel-cores">
                Target Logical Cores (optional)
              </label>
              <input
                id="intel-cores"
                type="number"
                min={1}
                max={256}
                value={estimatedCores}
                onChange={(e) => setEstimatedCores(e.target.value)}
                placeholder="Inferred from complexity"
                className="w-full px-3 py-2 text-sm font-mono bg-[#0B0D10] border border-white/[0.12] rounded-lg text-white placeholder-[#6B7482] focus:outline-none focus:border-[#00D9FF]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#B8C0CC]" htmlFor="intel-duration">
                Expected Duration (sec, optional)
              </label>
              <input
                id="intel-duration"
                type="number"
                min={1}
                value={estimatedDurationSec}
                onChange={(e) => setEstimatedDurationSec(e.target.value)}
                placeholder="Unavailable unless supplied"
                className="w-full px-3 py-2 text-sm font-mono bg-[#0B0D10] border border-white/[0.12] rounded-lg text-white placeholder-[#6B7482] focus:outline-none focus:border-[#00D9FF]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#B8C0CC]" htmlFor="intel-complexity">
                Complexity Hint (optional)
              </label>
              <select
                id="intel-complexity"
                value={complexityHint}
                onChange={(e) => setComplexityHint(e.target.value as '' | 'low' | 'moderate' | 'high')}
                className="w-full px-3 py-2 text-sm bg-[#0B0D10] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#00D9FF]"
              >
                <option value="">Auto-infer from task</option>
                <option value="low">Low</option>
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2.5 text-xs text-[#B8C0CC] py-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeAi}
                  onChange={(e) => setIncludeAi(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#00D9FF]"
                />
                <span>Include Gemini AI explanation</span>
              </label>
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.06]">
          <div className="text-xs text-[#8D96A5] font-mono tabular-nums">
            {context ? (
              <>
                Global limits: CPU ≤ {context.global_constraints.max_cpu_allocation_pct}% · Free RAM reserve ≥{' '}
                {context.global_constraints.min_free_ram_gb.toFixed(1)} GB
              </>
            ) : (
              'Reading global device preferences...'
            )}
          </div>

          <button
            type="button"
            onClick={handleRecommend}
            disabled={!canSubmit}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Evaluating Devices...
              </>
            ) : (
              <>
                <BrainCircuit className="h-4 w-4" />
                Generate Recommendation
              </>
            )}
          </button>
        </div>
      </section>

      {recError && (
        <div className="p-4 rounded-xl bg-[#101318]/92 border border-rose-500/40 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-300">
          <span>Recommendation failed: {recError}</span>
          <button
            type="button"
            onClick={handleRecommend}
            disabled={!canSubmit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/[0.06] hover:bg-white/[0.1] rounded-lg transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Results View */}
      {result && (
        <div className="space-y-6">
          {/* Task Information Panel */}
          <section className="p-5 rounded-xl bg-[#101318]/92 backdrop-blur-sm border border-white/[0.08]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-[#8D96A5]">
                  Task Information · {result.task_profile.source_kind}
                </div>
                <h2 className="font-display text-lg font-semibold text-white mt-1">
                  {result.task_profile.task_name}
                </h2>
                <div className="mt-1.5 text-xs text-[#B8C0CC] font-mono tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span>{formatWorkloadType(result.task_profile.workload_type)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Priority {result.task_profile.priority}/10</span>
                  <span aria-hidden="true">·</span>
                  <span>Complexity: {result.task_profile.complexity}</span>
                  <span aria-hidden="true">·</span>
                  <span>Min RAM {result.task_profile.required_ram_gb.toFixed(2)} GB</span>
                  <span aria-hidden="true">·</span>
                  <span>Target {result.task_profile.estimated_cpu_cores} core(s)</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Duration:{' '}
                    {result.task_profile.estimated_duration_sec !== null
                      ? `${result.task_profile.estimated_duration_sec}s`
                      : 'unavailable'}
                  </span>
                </div>
              </div>
              <div className="text-right text-xs font-mono tabular-nums text-[#8D96A5]">
                <div>Evaluated {result.total_devices_evaluated} device(s)</div>
                <div className="text-[#00D9FF]">{result.eligible_device_count} eligible</div>
                <div className="mt-0.5">{formatRelativeTime(result.generated_at)}</div>
              </div>
            </div>

            {result.task_profile.missing_fields.length > 0 && (
              <div className="mt-3 pt-3 border-t border-white/[0.06] text-xs text-[#B8C0CC] flex items-start gap-2">
                <Info className="h-3.5 w-3.5 text-[#FFB000] shrink-0 mt-0.5" />
                <span>
                  Missing or inferred task fields: {result.task_profile.missing_fields.join(' · ')}.
                </span>
              </div>
            )}

            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-3 border-t border-white/[0.06]">
              {result.task_profile.field_sources.map((fs) => (
                <div key={fs.field} className="text-[11px]">
                  <div className="text-[#8D96A5] truncate">{fs.field}</div>
                  <div
                    className={`font-mono ${
                      fs.source === 'database' || fs.source === 'user_input'
                        ? 'text-[#00D9FF]'
                        : fs.source === 'unavailable'
                        ? 'text-[#FFB000]'
                        : 'text-[#B8C0CC]'
                    }`}
                  >
                    {getSourceLabel(fs.source)}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Unavailable Resources Empty State */}
          {result.recommendation_status === 'no_suitable_device' && (
            <section className="p-6 rounded-xl bg-[#101318]/92 border border-[#FFB000]/40 space-y-3">
              <div className="flex items-center gap-2.5 text-[#FFB000]">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <h3 className="font-display text-lg font-semibold">No Suitable Device Available</h3>
              </div>
              <p className="text-sm text-[#B8C0CC] leading-relaxed">
                {result.unavailable_resources_message}
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('devices')}
                  className="px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors"
                >
                  Manage Devices
                </button>
                <button
                  type="button"
                  onClick={handleRecommend}
                  className="px-4 py-2 text-xs font-medium text-white bg-white/[0.06] hover:bg-white/[0.1] rounded-lg transition-colors"
                >
                  Re-check Availability
                </button>
              </div>
            </section>
          )}

          {/* Recommended Device + AI Explanation */}
          {result.recommended_device && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* Recommended Device */}
              <section className="xl:col-span-7 p-6 rounded-xl bg-[#101318]/92 backdrop-blur-sm border border-[#00D9FF]/40 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#00D9FF]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Recommended Device · Rank #1</span>
                    </div>
                    <h3 className="font-display text-2xl font-bold text-white mt-1">
                      {result.recommended_device.device_name}
                    </h3>
                    <div className="mt-1 text-xs font-mono text-[#8D96A5] flex flex-wrap items-center gap-x-2">
                      <span>{result.recommended_device.device_id}</span>
                      <span aria-hidden="true">·</span>
                      <span>Contributor: {result.recommended_device.contributor_name}</span>
                      <span aria-hidden="true">·</span>
                      <StatusText status={result.recommended_device.status} />
                      <span aria-hidden="true">·</span>
                      <span className="text-[#B8C0CC]">
                        {result.recommended_device.availability}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs text-[#8D96A5]">Suitability Score</div>
                    <div className="font-mono tabular-nums text-3xl font-bold text-[#00D9FF]">
                      {result.recommended_device.suitability_score.toFixed(1)}
                      <span className="text-sm font-normal text-[#8D96A5]"> / 100</span>
                    </div>
                  </div>
                </div>

                {/* Live Resource Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.06]">
                    <div className="text-[11px] text-[#8D96A5] flex items-center gap-1">
                      <Cpu className="h-3 w-3" /> CPU Load
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-white">
                      {result.recommended_device.cpu_usage_pct.toFixed(1)}%
                    </div>
                    <div className="text-[11px] font-mono text-[#8D96A5]">
                      {result.recommended_device.cpu_cores} logical cores
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.06]">
                    <div className="text-[11px] text-[#8D96A5] flex items-center gap-1">
                      <HardDrive className="h-3 w-3" /> Free RAM
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-white">
                      {result.recommended_device.available_ram_gb.toFixed(2)} GB
                    </div>
                    <div className="text-[11px] font-mono text-[#8D96A5]">
                      of {result.recommended_device.total_ram_gb.toFixed(2)} GB
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.06]">
                    <div className="text-[11px] text-[#8D96A5]">Task Slots</div>
                    <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-white">
                      {result.recommended_device.active_tasks} / {result.recommended_device.max_concurrent_tasks}
                    </div>
                    <div className="text-[11px] font-mono text-[#8D96A5]">active / max</div>
                  </div>

                  <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.06]">
                    <div className="text-[11px] text-[#8D96A5]">History</div>
                    <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-white">
                      {result.recommended_device.total_tasks_completed}
                    </div>
                    <div className="text-[11px] font-mono text-[#8D96A5]">verified tasks</div>
                  </div>
                </div>

                {/* Suitability Score Breakdown */}
                <div className="space-y-2.5 pt-1">
                  <div className="text-xs font-medium text-[#B8C0CC]">Score Breakdown</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                    {[
                      {
                        label: 'CPU headroom',
                        value: result.recommended_device.score_breakdown.cpu_headroom_score,
                        max: 30,
                      },
                      {
                        label: 'Core capacity',
                        value: result.recommended_device.score_breakdown.core_capacity_score,
                        max: 20,
                      },
                      {
                        label: 'RAM fit',
                        value: result.recommended_device.score_breakdown.ram_fit_score,
                        max: 20,
                      },
                      {
                        label: 'Slot availability',
                        value: result.recommended_device.score_breakdown.slot_availability_score,
                        max: 15,
                      },
                      {
                        label: 'Priority alignment',
                        value: result.recommended_device.score_breakdown.priority_alignment_score,
                        max: 10,
                      },
                      {
                        label: 'Verified history',
                        value: result.recommended_device.score_breakdown.reliability_score,
                        max: 5,
                      },
                    ].map((row) => {
                      const pct = Math.max(0, Math.min(100, (row.value / row.max) * 100));
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span className="text-[#8D96A5]">{row.label}</span>
                            <span className="text-white">
                              {row.value.toFixed(1)} / {row.max}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#0B0D10] overflow-hidden border border-white/[0.05]">
                            <div
                              className="h-full rounded-full bg-[#00D9FF]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/[0.06] text-[11px] text-[#8D96A5]">
                  Unavailable metrics: {result.recommended_device.unavailable_metrics.join(' · ')}
                </div>
              </section>

              {/* AI Explanation Panel */}
              <section className="xl:col-span-5 p-6 rounded-xl bg-[#101318]/92 backdrop-blur-sm border border-white/[0.08] flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-wider text-[#FFB000]">
                        {result.ai_explanation.status === 'available'
                          ? 'AI Explanation (Gemini)'
                          : 'Explanation Status'}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                        {result.ai_explanation.status === 'available'
                          ? 'Grounded Allocation Rationale'
                          : 'Deterministic Ranking Active'}
                      </h3>
                    </div>
                    {result.ai_explanation.latency_ms !== null && (
                      <span className="text-[11px] font-mono tabular-nums text-[#8D96A5] shrink-0">
                        {Math.round(result.ai_explanation.latency_ms)} ms
                      </span>
                    )}
                  </div>

                  {result.ai_explanation.status === 'available' ? (
                    <div className="space-y-3">
                      <p className="text-sm text-[#D6DCE5] leading-relaxed">
                        {result.ai_explanation.summary}
                      </p>

                      {result.ai_explanation.rationale_points.length > 0 && (
                        <ul className="space-y-1.5 text-xs text-[#B8C0CC]">
                          {result.ai_explanation.rationale_points.map((pt, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="text-[#00D9FF] mt-0.5" aria-hidden="true">
                                •
                              </span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {result.ai_explanation.caveats.length > 0 && (
                        <div className="p-3 rounded-lg bg-[#0B0D10] border border-[#FFB000]/25 space-y-1">
                          <div className="text-[11px] font-mono text-[#FFB000] uppercase tracking-wider">
                            Data Caveats
                          </div>
                          {result.ai_explanation.caveats.map((c, idx) => (
                            <p key={idx} className="text-xs text-[#B8C0CC]">
                              {c}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-[#0B0D10] border border-white/[0.08] space-y-2">
                      <div className="flex items-center gap-2 text-xs font-mono text-[#FFB000]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span className="uppercase">{result.ai_explanation.status}</span>
                      </div>
                      <p className="text-xs text-[#B8C0CC] leading-relaxed">
                        {result.ai_explanation.error_message ||
                          'No AI narrative was returned. Deterministic resource filtering and scoring remain intact.'}
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-white/[0.06] text-[11px] text-[#8D96A5] space-y-1">
                  <div>Method: {result.ranking_method}</div>
                  {result.ai_explanation.model && (
                    <div className="font-mono">Model: {result.ai_explanation.model}</div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* Resource Comparison across Eligible Devices */}
          {eligibleDevices.length > 0 && (
            <section className="p-6 rounded-xl bg-[#101318]/92 backdrop-blur-sm border border-white/[0.08] space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Eligible Device Comparison ({eligibleDevices.length})
                </h3>
                <p className="text-xs text-[#8D96A5] mt-0.5">
                  Side-by-side comparison of live CPU headroom, available RAM, slot load, and composite score.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[#8D96A5] font-mono">
                      <th className="py-2.5 pr-4 font-medium">Rank</th>
                      <th className="py-2.5 pr-4 font-medium">Device</th>
                      <th className="py-2.5 pr-4 font-medium">Status</th>
                      <th className="py-2.5 pr-4 font-medium">CPU Load</th>
                      <th className="py-2.5 pr-4 font-medium">Free RAM</th>
                      <th className="py-2.5 pr-4 font-medium">Slots</th>
                      <th className="py-2.5 pr-4 font-medium w-44">Suitability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {eligibleDevices.map((dev) => (
                      <tr key={dev.device_id} className="hover:bg-white/[0.02]">
                        <td className="py-3 pr-4 font-mono tabular-nums text-white">#{dev.rank}</td>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-white">{dev.device_name}</div>
                          <div className="font-mono text-[11px] text-[#8D96A5]">{dev.device_id}</div>
                        </td>
                        <td className="py-3 pr-4">
                          <StatusText status={dev.status} />
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[#B8C0CC]">
                          {dev.cpu_usage_pct.toFixed(1)}% ({dev.cpu_cores}c)
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[#B8C0CC]">
                          {dev.available_ram_gb.toFixed(2)} / {dev.total_ram_gb.toFixed(2)} GB
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[#B8C0CC]">
                          {dev.active_tasks} / {dev.max_concurrent_tasks}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            <div className="flex-1 h-1.5 rounded-full bg-[#0B0D10] overflow-hidden border border-white/[0.05]">
                              <div
                                className={`h-full rounded-full ${
                                  dev.rank === 1 ? 'bg-[#00D9FF]' : 'bg-[#397B91]'
                                }`}
                                style={{ width: `${Math.min(100, dev.suitability_score)}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums text-white w-10 text-right">
                              {dev.suitability_score.toFixed(1)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Alternative Recommendations */}
          {result.alternatives.length > 0 && (
            <section className="p-6 rounded-xl bg-[#101318]/92 backdrop-blur-sm border border-white/[0.08] space-y-3">
              <h3 className="font-display text-base font-semibold text-white">
                Alternative Recommendations ({result.alternatives.length})
              </h3>
              <div className="divide-y divide-white/[0.06]">
                {result.alternatives.map((alt) => {
                  const aiNote = result.ai_explanation.alternative_notes[alt.device_id];
                  return (
                    <div key={alt.device_id} className="py-3.5 first:pt-1 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-mono text-[#8D96A5]">#{alt.rank}</span>
                          <span className="font-medium text-white">{alt.device_name}</span>
                          <span className="font-mono text-xs text-[#8D96A5]">{alt.device_id}</span>
                        </div>
                        <span className="font-mono tabular-nums text-xs text-[#00D9FF]">
                          Score {alt.suitability_score.toFixed(1)} / 100
                        </span>
                      </div>
                      {alt.lower_rank_reason && (
                        <p className="text-xs text-[#B8C0CC]">{alt.lower_rank_reason}</p>
                      )}
                      {aiNote && (
                        <p className="text-xs text-[#00D9FF]/90">AI note: {aiNote}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Excluded / Filtered-Out Devices */}
          {result.excluded_devices.length > 0 && (
            <section className="p-6 rounded-xl bg-[#101318]/92 backdrop-blur-sm border border-white/[0.08] space-y-3">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Excluded by Safety Rules ({result.excluded_devices.length})
                </h3>
                <p className="text-xs text-[#8D96A5] mt-0.5">
                  Devices that did not satisfy mandatory availability, capacity, RAM, or CPU rules.
                </p>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {result.excluded_devices.map((ex) => (
                  <div key={ex.device_id} className="py-3.5 first:pt-1 last:pb-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                        <span className="font-medium text-white text-sm">{ex.device_name}</span>
                        <span className="font-mono text-[#8D96A5]">{ex.device_id}</span>
                      </div>
                      <span className="font-mono tabular-nums text-[#8D96A5]">
                        {ex.status} · {ex.availability} · CPU {ex.cpu_usage_pct.toFixed(1)}% · Free RAM{' '}
                        {ex.available_ram_gb.toFixed(2)} GB · Slots {ex.active_tasks}/{ex.max_concurrent_tasks}
                      </span>
                    </div>
                    <ul className="pl-5 space-y-0.5 text-xs text-rose-300/90">
                      {ex.reasons.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
