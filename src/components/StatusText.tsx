interface StatusTextProps {
  status: string;
}

const STATUS_STYLE: Record<string, { color: string; label: string }> = {
  online: { color: 'text-[#00D9FF]', label: 'Online' },
  busy: { color: 'text-[#FFB000]', label: 'Busy' },
  offline: { color: 'text-[#737C8C]', label: 'Offline' },
  pending: { color: 'text-[#B8C0CC]', label: 'Pending' },
  assigned: { color: 'text-[#00D9FF]', label: 'Assigned' },
  running: { color: 'text-[#FFB000]', label: 'Running' },
  completed: { color: 'text-emerald-400', label: 'Completed' },
  failed: { color: 'text-rose-400', label: 'Failed' },
  available: { color: 'text-[#00D9FF]', label: 'Available' },
  paused: { color: 'text-[#737C8C]', label: 'Paused' },
  draining: { color: 'text-[#FFB000]', label: 'Draining' },
};

export function StatusText({ status }: StatusTextProps) {
  const cfg = STATUS_STYLE[status.toLowerCase()] ?? { color: 'text-[#B8C0CC]', label: status };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.color}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
