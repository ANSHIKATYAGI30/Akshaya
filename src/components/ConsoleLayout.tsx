import { useState, type ReactNode } from 'react';
import {
  Activity,
  Award,
  BrainCircuit,
  Globe,
  HardDrive,
  Layers,
  LayoutDashboard,
  ListChecks,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import type { PageId } from '../lib/types';
import { AtmosphericBackdrop } from './AtmosphericBackdrop';

interface ConsoleLayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  wsConnected: boolean;
  pageTitle: string;
  pageSubtitle: string;
  primaryAction?: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'devices', label: 'Devices', icon: HardDrive },
  { id: 'network', label: 'Network Explorer', icon: Globe },
  { id: 'workloads', label: 'Workloads', icon: Layers },
  { id: 'tasks', label: 'Task Monitor', icon: ListChecks },
  { id: 'contributions', label: 'Contributions', icon: Award },
  { id: 'activity', label: 'Activity Logs', icon: Activity },
  { id: 'intelligence', label: 'Intelligence', icon: BrainCircuit },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function ConsoleLayout({
  activePage,
  onNavigate,
  wsConnected,
  pageTitle,
  pageSubtitle,
  primaryAction,
  children,
}: ConsoleLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const normalizedActive: PageId = activePage === 'workload-detail' ? 'workloads' : activePage;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0B0D10]/84 backdrop-blur-md border-r border-white/[0.08]">
      <div>
        <div className="flex items-center justify-between px-5 h-16 border-b border-white/[0.08]">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB000] rounded"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <polygon
                points="12,2 21,7 21,17 12,22 3,17 3,7"
                stroke="#FFB000"
                strokeWidth="1.75"
              />
              <circle cx="12" cy="12" r="2.75" fill="#00D9FF" />
            </svg>
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
              AKSHAYA
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-[#B8C0CC] hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="px-3 py-4 space-y-1" aria-label="Console navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = normalizedActive === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#101318] text-white border border-white/[0.12]'
                    : 'text-[#B8C0CC] hover:text-white hover:bg-[#101318]/60 border border-transparent'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#FFB000]' : 'text-[#6B7482]'}`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-white/[0.08] space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#B8C0CC]">WebSocket Link</span>
          <span
            className={`inline-flex items-center gap-1.5 font-mono tabular-nums ${
              wsConnected ? 'text-[#00D9FF]' : 'text-[#FFB000]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                wsConnected ? 'bg-[#00D9FF]' : 'bg-[#FFB000]'
              }`}
              aria-hidden="true"
            />
            {wsConnected ? 'Live' : 'Reconnecting'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="w-full text-left text-xs text-[#8D96A5] hover:text-white transition-colors"
        >
          ← Public Overview
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-[#050505] text-white flex">
      <AtmosphericBackdrop variant="console" />

      {/* Desktop Sidebar */}
      <aside className="relative z-20 hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/75"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-[#050505]/72 backdrop-blur-md border-b border-white/[0.08] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#B8C0CC] hover:text-white rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#8D96A5]">
                <span>Console</span>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-white truncate">{pageTitle}</span>
              </div>
              <p className="text-xs text-[#B8C0CC] truncate hidden sm:block">{pageSubtitle}</p>
            </div>
          </div>

          {primaryAction && <div className="shrink-0">{primaryAction}</div>}
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
