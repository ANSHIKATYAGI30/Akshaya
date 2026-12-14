import { useState, type FormEvent } from 'react';
import { Copy, Pause, Play, Plus, Power, Terminal, Trash2, Zap } from 'lucide-react';
import { StatusText } from '../components/StatusText';
import { api } from '../lib/api';
import { formatNumber, formatRelativeTime } from '../lib/format';
import type { Device } from '../lib/types';

interface DevicesPageProps {
  devices: Device[];
  onRefresh: () => void;
}

export function DevicesPage({ devices, onRefresh }: DevicesPageProps) {
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showSpawnModal, setShowSpawnModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'busy' | 'offline'>('all');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [regName, setRegName] = useState('');
  const [regContributor, setRegContributor] = useState('');
  const [regOs, setRegOs] = useState('Linux 6.1');
  const [regArch, setRegArch] = useState('x86_64');
  const [regCores, setRegCores] = useState(8);
  const [regRam, setRegRam] = useState(16);
  const [regMaxTasks, setRegMaxTasks] = useState(2);
  const [submitting, setSubmitting] = useState(false);

  const [spawnName, setSpawnName] = useState('');
  const [spawnContributor, setSpawnContributor] = useState('');
  const [spawnMaxTasks, setSpawnMaxTasks] = useState(2);

  const filteredDevices = devices.filter((d) =>
    statusFilter === 'all' ? true : d.status === statusFilter
  );

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (regName.trim().length < 2) {
      setFeedback({ type: 'err', text: 'Device name must be at least 2 characters.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.registerDevice({
        name: regName.trim(),
        contributor_name: regContributor.trim() || 'Community Contributor',
        os_info: regOs.trim() || 'Linux',
        arch: regArch.trim() || 'x86_64',
        cpu_cores: Number(regCores),
        total_ram_gb: Number(regRam),
        available_ram_gb: Number(regRam) * 0.8,
        max_concurrent_tasks: Number(regMaxTasks),
      });
      setShowRegisterModal(false);
      setRegName('');
      setRegContributor('');
      setFeedback({ type: 'ok', text: 'Device registered with coordinator.' });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Registration failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSpawnSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (spawnName.trim().length < 2) {
      setFeedback({ type: 'err', text: 'Worker node name must be at least 2 characters.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.spawnLocalWorker({
        name: spawnName.trim(),
        contributor_name: spawnContributor.trim() || 'Local Operator',
        max_concurrent_tasks: Number(spawnMaxTasks),
      });
      setShowSpawnModal(false);
      setSpawnName('');
      setSpawnContributor('');
      setFeedback({
        type: 'ok',
        text: `Launched local Python worker process (PID ${res.worker.pid}).`,
      });
      setTimeout(onRefresh, 800);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to launch worker.' });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleAvailability = async (dev: Device) => {
    setBusyId(dev.id);
    try {
      const next = dev.availability === 'available' ? 'paused' : 'available';
      await api.updateDevice(dev.id, { availability: next });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleStopWorker = async (dev: Device) => {
    setBusyId(dev.id);
    try {
      await api.stopLocalWorker(dev.id);
      setFeedback({ type: 'ok', text: `Stopped worker '${dev.name}'.` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to stop worker.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleSimulateCrash = async (dev: Device) => {
    setBusyId(dev.id);
    try {
      const res = await api.simulateWorkerCrash(dev.id);
      setFeedback({ type: 'ok', text: res.message });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Crash simulation failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDevice = async (dev: Device) => {
    setBusyId(dev.id);
    try {
      await api.deleteDevice(dev.id);
      setFeedback({ type: 'ok', text: `Removed device '${dev.name}'.` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const copyCliCommand = () => {
    const cmd = `python worker/agent.py --coordinator http://127.0.0.1:8001 --name "My-Workstation" --contributor "Your Name"`;
    navigator.clipboard?.writeText(cmd).then(() => {
      setFeedback({ type: 'ok', text: 'Copied worker agent CLI command to clipboard.' });
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#0B0D10] border border-white/[0.08] rounded-lg w-fit">
          {(['all', 'online', 'busy', 'offline'] as const).map((tab) => (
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
            onClick={() => setShowRegisterModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#101318] border border-white/[0.12] text-white rounded-lg hover:border-[#00D9FF]/60 transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[#00D9FF]" />
            <span>Register Device</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSpawnModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors whitespace-nowrap"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Launch Local Worker</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-[#0B161A] border-[#00D9FF]/30 text-[#00D9FF]'
              : 'bg-rose-950/30 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[#B8C0CC] hover:text-white ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Remote Python Worker Agent CLI Banner */}
      <div className="p-4 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Terminal className="h-4 w-4 text-[#00D9FF] mt-0.5 shrink-0" />
          <div className="space-y-1">
            <div className="text-xs font-medium text-white">
              Connect an independent Python worker from any terminal
            </div>
            <code className="block font-mono text-xs text-[#B8C0CC] break-all">
              python worker/agent.py --coordinator http://127.0.0.1:8001 --name &quot;My-Workstation&quot; --contributor &quot;Your Name&quot;
            </code>
          </div>
        </div>
        <button
          type="button"
          onClick={copyCliCommand}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0D10] border border-white/[0.12] text-[#B8C0CC] rounded-lg hover:text-white hover:border-white/[0.2] shrink-0 whitespace-nowrap"
        >
          <Copy className="h-3.5 w-3.5" />
          <span>Copy Command</span>
        </button>
      </div>

      {/* Devices Table */}
      <div className="rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] overflow-hidden">
        {filteredDevices.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-[#B8C0CC]">
              {devices.length === 0
                ? 'No devices are currently registered. Launch a local Python worker or register a device to join the network.'
                : 'No devices match the selected status filter.'}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowRegisterModal(true)}
                className="px-4 py-2 text-xs font-medium bg-[#0B0D10] border border-white/[0.12] text-white rounded-lg hover:border-[#00D9FF]/60"
              >
                Register Device
              </button>
              <button
                type="button"
                onClick={() => setShowSpawnModal(true)}
                className="px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors"
              >
                Launch Local Worker
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-[#B8C0CC] bg-[#0B0D10]">
                  <th className="py-3 px-4">Device / Contributor</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Availability</th>
                  <th className="py-3 px-4 text-right">CPU Capacity</th>
                  <th className="py-3 px-4 text-right">Memory (Free / Total)</th>
                  <th className="py-3 px-4 text-right">Active Slots</th>
                  <th className="py-3 px-4 text-right">Credits</th>
                  <th className="py-3 px-4 text-right">Last Heartbeat</th>
                  <th className="py-3 px-4 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filteredDevices.map((dev) => (
                  <tr key={dev.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">{dev.name}</div>
                      <div className="text-xs text-[#B8C0CC]">
                        {dev.contributor_name} · <span className="font-mono text-[#8D96A5]">{dev.id}</span>
                        {dev.local_pid ? ` · PID ${dev.local_pid}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={dev.status} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={dev.availability} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-white">
                      <div>{dev.cpu_cores} cores</div>
                      <div className="text-[#8D96A5]">{dev.cpu_usage_pct.toFixed(1)}% load</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-white">
                      <div>{dev.available_ram_gb.toFixed(1)} / {dev.total_ram_gb.toFixed(1)} GB</div>
                      <div className="text-[#8D96A5]">{dev.os_info}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-white">
                      {dev.active_tasks} / {dev.max_concurrent_tasks}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#FFB000] font-semibold">
                      {formatNumber(dev.compute_credits, 2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#B8C0CC]">
                      {formatRelativeTime(dev.last_heartbeat)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === dev.id}
                          onClick={() => toggleAvailability(dev)}
                          title={dev.availability === 'available' ? 'Pause task scheduling' : 'Resume task scheduling'}
                          className="p-1.5 rounded-md bg-[#0B0D10] border border-white/[0.1] text-[#B8C0CC] hover:text-white disabled:opacity-40"
                        >
                          {dev.availability === 'available' ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {dev.local_pid && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === dev.id}
                              onClick={() => handleStopWorker(dev)}
                              title="Stop local worker gracefully (SIGTERM)"
                              className="p-1.5 rounded-md bg-[#0B0D10] border border-white/[0.1] text-[#B8C0CC] hover:text-[#FFB000] disabled:opacity-40"
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === dev.id}
                              onClick={() => handleSimulateCrash(dev)}
                              title="Simulate abrupt disconnect (SIGKILL) to test lease expiry & retry"
                              className="px-2 py-1 rounded-md bg-rose-950/40 border border-rose-500/30 text-[11px] font-medium text-rose-300 hover:bg-rose-900/40 disabled:opacity-40 whitespace-nowrap"
                            >
                              Kill Node
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={busyId === dev.id}
                          onClick={() => handleDeleteDevice(dev)}
                          title="Remove device"
                          className="p-1.5 rounded-md bg-[#0B0D10] border border-white/[0.1] text-[#B8C0CC] hover:text-rose-400 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Register Device Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-[#101318] border border-white/[0.12] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">Register Compute Device</h3>
            <form onSubmit={handleRegisterSubmit} className="space-y-3">
              <div>
                <label className="block text-xs text-[#B8C0CC] mb-1">Device Name</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Lab-Workstation-01"
                  className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B8C0CC] mb-1">Contributor Name</label>
                <input
                  type="text"
                  required
                  value={regContributor}
                  onChange={(e) => setRegContributor(e.target.value)}
                  placeholder="e.g. Contributor Name"
                  className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#B8C0CC] mb-1">OS</label>
                  <input
                    type="text"
                    value={regOs}
                    onChange={(e) => setRegOs(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#B8C0CC] mb-1">Architecture</label>
                  <input
                    type="text"
                    value={regArch}
                    onChange={(e) => setRegArch(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-[#B8C0CC] mb-1">CPU Cores</label>
                  <input
                    type="number"
                    min={1}
                    max={256}
                    value={regCores}
                    onChange={(e) => setRegCores(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#B8C0CC] mb-1">RAM (GB)</label>
                  <input
                    type="number"
                    min={1}
                    max={1024}
                    step={0.5}
                    value={regRam}
                    onChange={(e) => setRegRam(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#B8C0CC] mb-1">Max Slots</label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={regMaxTasks}
                    onChange={(e) => setRegMaxTasks(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#B8C0CC] bg-[#0B0D10] border border-white/[0.1] rounded-lg hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] disabled:opacity-50"
                >
                  {submitting ? 'Registering...' : 'Register Device'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Launch Local Worker Modal */}
      {showSpawnModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-[#101318] border border-white/[0.12] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">Launch Local Python Worker</h3>
              <p className="mt-1 text-xs text-[#B8C0CC]">
                Starts an independent Python agent subprocess using psutil to monitor host resources and execute distributed chunks.
              </p>
            </div>
            <form onSubmit={handleSpawnSubmit} className="space-y-3">
              <div>
                <label className="block text-xs text-[#B8C0CC] mb-1">Worker Node Name</label>
                <input
                  type="text"
                  required
                  value={spawnName}
                  onChange={(e) => setSpawnName(e.target.value)}
                  placeholder="e.g. Local-Worker-01"
                  className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B8C0CC] mb-1">Contributor Attribution</label>
                <input
                  type="text"
                  required
                  value={spawnContributor}
                  onChange={(e) => setSpawnContributor(e.target.value)}
                  placeholder="e.g. Local Operator"
                  className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B8C0CC] mb-1">Max Concurrent Tasks</label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={spawnMaxTasks}
                  onChange={(e) => setSpawnMaxTasks(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowSpawnModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#B8C0CC] bg-[#0B0D10] border border-white/[0.1] rounded-lg hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] disabled:opacity-50"
                >
                  {submitting ? 'Launching...' : 'Start Worker Agent'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
