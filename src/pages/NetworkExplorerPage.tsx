import { useMemo, useState } from 'react';
import { StatusText } from '../components/StatusText';
import { formatNumber, formatRelativeTime } from '../lib/format';
import type { ComputeTask, Device, PageId } from '../lib/types';

interface NetworkExplorerPageProps {
  devices: Device[];
  tasks: ComputeTask[];
  onNavigate: (page: PageId) => void;
}

export function NetworkExplorerPage({ devices, tasks, onNavigate }: NetworkExplorerPageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedId) ?? devices[0] ?? null,
    [devices, selectedId]
  );

  const activeTasksByDevice = useMemo(() => {
    const map: Record<string, ComputeTask[]> = {};
    for (const t of tasks) {
      if ((t.status === 'assigned' || t.status === 'running') && t.assigned_device_id) {
        if (!map[t.assigned_device_id]) map[t.assigned_device_id] = [];
        map[t.assigned_device_id].push(t);
      }
    }
    return map;
  }, [tasks]);

  // Compute radial node coordinates strictly from real registered devices
  const positionedNodes = useMemo(() => {
    const cx = 400;
    const cy = 260;
    const count = devices.length;
    if (count === 0) return [];
    return devices.map((dev, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      const radius = count > 8 ? 195 : 168;
      return {
        device: dev,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      };
    });
  }, [devices]);

  const statusStroke = (status: Device['status']) => {
    if (status === 'busy') return '#FFB000';
    if (status === 'online') return '#00D9FF';
    return '#4B5563';
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Interactive Topology Canvas */}
      <div className="xl:col-span-8 p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Distributed Network Topology
            </h2>
            <p className="text-xs text-[#B8C0CC]">
              Live topology of registered contributor devices connected to the coordinator
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#B8C0CC]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#00D9FF]" /> Online
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#FFB000]" /> Busy
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#4B5563]" /> Offline
            </span>
          </div>
        </div>

        <div className="relative w-full aspect-[16/10] min-h-[380px] rounded-lg bg-[#050505]/90 border border-white/[0.07] overflow-hidden">
          {devices.length === 0 ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              <svg viewBox="0 0 240 120" className="w-48 h-24 mb-3 opacity-80" aria-hidden="true">
                <circle cx="120" cy="60" r="38" fill="none" stroke="#1E242D" strokeDasharray="4 6" />
                <circle cx="120" cy="60" r="22" fill="#101318" stroke="#FFB000" strokeWidth="1.5" />
                <text
                  x="120"
                  y="63"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="8"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  COORDINATOR
                </text>
              </svg>
              <p className="font-display text-sm font-semibold text-white">
                No connected worker devices
              </p>
              <p className="mt-1 text-xs text-[#B8C0CC] max-w-sm">
                The coordinator is active and listening. Register a device or launch a Python worker agent to populate the network topology.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('devices')}
                className="mt-4 px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors"
              >
                Go to Devices
              </button>
            </div>
          ) : (
            <svg viewBox="0 0 800 520" className="w-full h-full">
              <defs>
                <pattern id="topology-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                  <circle cx="1" cy="1" r="1" fill="#1B2029" />
                </pattern>
              </defs>
              <rect width="800" height="520" fill="url(#topology-grid)" />

              {/* Orbit Guide */}
              <circle
                cx="400"
                cy="260"
                r={devices.length > 8 ? 195 : 168}
                fill="none"
                stroke="#1A202B"
                strokeDasharray="4 6"
              />

              {/* Connection Links: Cyan for active/online, Amber highlight for busy, Muted grey for offline */}
              {positionedNodes.map(({ device, x, y }) => {
                const isOffline = device.status === 'offline';
                const isBusy = device.status === 'busy';
                const isSelected = selectedDevice?.id === device.id;
                return (
                  <line
                    key={`link-${device.id}`}
                    x1="400"
                    y1="260"
                    x2={x}
                    y2={y}
                    stroke={isOffline ? '#374151' : isBusy ? '#FFB000' : '#00D9FF'}
                    strokeOpacity={isOffline ? 0.55 : isSelected ? 0.95 : 0.65}
                    strokeWidth={isSelected ? 2.5 : isBusy ? 2 : 1.5}
                    strokeDasharray={isOffline ? '4 5' : undefined}
                  />
                );
              })}

              {/* Central Coordinator Hub */}
              <g>
                <circle cx="400" cy="260" r="42" fill="#0B0D10" stroke="#FFB000" strokeWidth="1.75" />
                <circle cx="400" cy="260" r="34" fill="#101318" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                <text
                  x="400"
                  y="257"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="Space Grotesk, sans-serif"
                >
                  COORDINATOR
                </text>
                <text
                  x="400"
                  y="273"
                  textAnchor="middle"
                  fill="#00D9FF"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  FastAPI
                </text>
              </g>

              {/* Real Registered Worker Nodes */}
              {positionedNodes.map(({ device, x, y }) => {
                const color = statusStroke(device.status);
                const isSelected = selectedDevice?.id === device.id;
                return (
                  <g
                    key={device.id}
                    onClick={() => setSelectedId(device.id)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle
                        cx={x}
                        cy={y}
                        r="31"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="1.25"
                        strokeOpacity="0.7"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r="24"
                      fill="#101318"
                      stroke={color}
                      strokeWidth={isSelected ? 2.5 : 1.75}
                    />
                    <text
                      x={x}
                      y={y + 3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="10.5"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {device.cpu_cores}c
                    </text>
                    <text
                      x={x}
                      y={y + 40}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="11"
                      fontWeight="500"
                      fontFamily="Inter, sans-serif"
                    >
                      {device.name.length > 18 ? `${device.name.slice(0, 16)}…` : device.name}
                    </text>
                    <text
                      x={x}
                      y={y + 53}
                      textAnchor="middle"
                      fill={color}
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {device.status.toUpperCase()} · {device.active_tasks}/{device.max_concurrent_tasks}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>

      {/* Selected Node Inspector */}
      <div className="xl:col-span-4 p-5 rounded-xl bg-[#101318]/90 backdrop-blur-sm border border-white/[0.08] flex flex-col justify-between space-y-5">
        {selectedDevice ? (
          <>
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-white truncate">
                    {selectedDevice.name}
                  </h3>
                  <p className="text-xs text-[#B8C0CC] font-mono truncate">{selectedDevice.id}</p>
                </div>
                <StatusText status={selectedDevice.status} />
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                  <dt className="text-[#B8C0CC]">Contributor</dt>
                  <dd className="mt-1 font-medium text-white truncate">{selectedDevice.contributor_name}</dd>
                </div>
                <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                  <dt className="text-[#B8C0CC]">Availability</dt>
                  <dd className="mt-1"><StatusText status={selectedDevice.availability} /></dd>
                </div>
                <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                  <dt className="text-[#B8C0CC]">CPU Load</dt>
                  <dd className="mt-1 font-mono tabular-nums text-white">
                    {selectedDevice.cpu_usage_pct.toFixed(1)}% ({selectedDevice.cpu_cores} cores)
                  </dd>
                </div>
                <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                  <dt className="text-[#B8C0CC]">Available RAM</dt>
                  <dd className="mt-1 font-mono tabular-nums text-white">
                    {selectedDevice.available_ram_gb.toFixed(2)} / {selectedDevice.total_ram_gb.toFixed(2)} GB
                  </dd>
                </div>
                <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                  <dt className="text-[#B8C0CC]">Tasks Completed</dt>
                  <dd className="mt-1 font-mono tabular-nums text-white">
                    {formatNumber(selectedDevice.total_tasks_completed)}
                  </dd>
                </div>
                <div className="p-3 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                  <dt className="text-[#B8C0CC]">Compute Credits</dt>
                  <dd className="mt-1 font-mono tabular-nums text-[#FFB000] font-semibold">
                    {formatNumber(selectedDevice.compute_credits, 2)}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2 pt-2">
                <div className="text-xs font-medium text-white">Active Leased Tasks</div>
                {(activeTasksByDevice[selectedDevice.id] ?? []).length === 0 ? (
                  <p className="text-xs text-[#8D96A5]">No tasks currently leased to this node.</p>
                ) : (
                  <div className="space-y-1.5">
                    {(activeTasksByDevice[selectedDevice.id] ?? []).map((t) => (
                      <div
                        key={t.id}
                        className="px-3 py-2 rounded-lg bg-[#0B0D10] border border-white/[0.07] flex items-center justify-between text-xs"
                      >
                        <span className="font-mono text-white truncate">{t.id}</span>
                        <StatusText status={t.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.08] text-xs text-[#B8C0CC] flex items-center justify-between">
              <span>OS: {selectedDevice.os_info} ({selectedDevice.arch})</span>
              <span className="font-mono tabular-nums text-[#00D9FF]">
                {formatRelativeTime(selectedDevice.last_heartbeat)}
              </span>
            </div>
          </>
        ) : (
          <div className="text-xs text-[#B8C0CC] py-12 text-center space-y-2">
            <div className="font-display text-sm font-semibold text-white">Node Inspector</div>
            <p>Connect or register a worker node to inspect real-time CPU, RAM, and lease details.</p>
          </div>
        )}
      </div>
    </div>
  );
}
