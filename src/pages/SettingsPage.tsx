import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import type { AkshayaSettings } from '../lib/types';

export function SettingsPage() {
  const [settings, setSettings] = useState<AkshayaSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => setSettings(res.settings))
      .catch((err) =>
        setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load settings.' })
      );
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.settings);
      setMessage({ type: 'ok', text: 'Settings persisted to SQLite coordinator database.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return <div className="h-64 rounded-xl bg-[#101318] border border-white/[0.08] animate-pulse" />;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      {message && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs ${
            message.type === 'ok'
              ? 'bg-[#0B161A] border-[#00D9FF]/30 text-[#00D9FF]'
              : 'bg-rose-950/30 border-rose-500/30 text-rose-300'
          }`}
        >
          {message.text}
        </div>
      )}

      <section className="p-6 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">User Profile Settings</h2>
          <p className="text-xs text-[#B8C0CC]">Identity and attribution used when submitting workloads or registering nodes</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Display Name</label>
            <input
              type="text"
              value={settings.profile.display_name}
              onChange={(e) =>
                setSettings({ ...settings, profile: { ...settings.profile, display_name: e.target.value } })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Organization / Lab</label>
            <input
              type="text"
              value={settings.profile.organization}
              onChange={(e) =>
                setSettings({ ...settings, profile: { ...settings.profile, organization: e.target.value } })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Contact Email</label>
            <input
              type="email"
              value={settings.profile.email}
              onChange={(e) =>
                setSettings({ ...settings, profile: { ...settings.profile, email: e.target.value } })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Default Contributor Label</label>
            <input
              type="text"
              value={settings.profile.default_contributor}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  profile: { ...settings.profile, default_contributor: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white focus:outline-none focus:border-[#FFB000]"
            />
          </div>
        </div>
      </section>

      <section className="p-6 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">Device Preferences</h2>
          <p className="text-xs text-[#B8C0CC]">Resource guardrails for contributor workstations</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Max CPU Allocation (%)</label>
            <input
              type="number"
              min={10}
              max={100}
              value={settings.device_preferences.max_cpu_allocation_pct}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  device_preferences: {
                    ...settings.device_preferences,
                    max_cpu_allocation_pct: Number(e.target.value),
                  },
                })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Minimum Free RAM Reserve (GB)</label>
            <input
              type="number"
              min={0.25}
              max={64}
              step={0.25}
              value={settings.device_preferences.min_free_ram_gb}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  device_preferences: {
                    ...settings.device_preferences,
                    min_free_ram_gb: Number(e.target.value),
                  },
                })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-6 pt-1 text-xs text-[#B8C0CC]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.device_preferences.auto_accept_tasks}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  device_preferences: {
                    ...settings.device_preferences,
                    auto_accept_tasks: e.target.checked,
                  },
                })
              }
              className="rounded border-white/20 bg-[#050505] accent-[#FFB000]"
            />
            <span>Auto-accept vetted workloads when idle</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.device_preferences.pause_on_battery}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  device_preferences: {
                    ...settings.device_preferences,
                    pause_on_battery: e.target.checked,
                  },
                })
              }
              className="rounded border-white/20 bg-[#050505] accent-[#FFB000]"
            />
            <span>Pause laptop contributions when running on battery</span>
          </label>
        </div>
      </section>

      <section className="p-6 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Worker &amp; Coordinator Configuration
          </h2>
          <p className="text-xs text-[#B8C0CC]">
            Active scheduler lease timeouts, heartbeat thresholds, and retry parameters enforced by the FastAPI backend
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Heartbeat Interval (s)</label>
            <input
              type="number"
              min={1}
              max={60}
              value={settings.worker_config.heartbeat_interval_sec}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  worker_config: {
                    ...settings.worker_config,
                    heartbeat_interval_sec: Number(e.target.value),
                  },
                })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Heartbeat Timeout (s)</label>
            <input
              type="number"
              min={6}
              max={120}
              value={settings.application.heartbeat_timeout_sec}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  application: {
                    ...settings.application,
                    heartbeat_timeout_sec: Number(e.target.value),
                  },
                })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Task Lease Duration (s)</label>
            <input
              type="number"
              min={8}
              max={300}
              value={settings.application.task_lease_duration_sec}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  application: {
                    ...settings.application,
                    task_lease_duration_sec: Number(e.target.value),
                  },
                })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8C0CC] mb-1">Max Retry Attempts</label>
            <input
              type="number"
              min={1}
              max={10}
              value={settings.application.default_max_attempts}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  application: {
                    ...settings.application,
                    default_max_attempts: Number(e.target.value),
                  },
                })
              }
              className="w-full px-3 py-2 text-sm bg-[#050505] border border-white/[0.12] rounded-lg text-white font-mono"
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
