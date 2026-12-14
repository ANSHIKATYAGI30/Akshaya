import { useEffect, useState } from 'react';
import { ArrowRight, Cpu, Globe, Layers, Menu, ShieldCheck, X } from 'lucide-react';
import { AtmosphericBackdrop } from '../components/AtmosphericBackdrop';
import { api } from '../lib/api';
import { formatNumber } from '../lib/format';
import type { OverviewData, PageId } from '../lib/types';

interface LandingPageProps {
  onNavigate: (page: PageId) => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getOverview()
      .then((data) => {
        if (active) {
          setOverview(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Coordinator unavailable');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const m = overview?.metrics;

  return (
    <div className="relative min-h-screen bg-[#050505] text-white flex flex-col">
      <AtmosphericBackdrop variant="landing" />

      {/* Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#050505]/85 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <polygon
                points="12,2 21,7 21,17 12,22 3,17 3,7"
                stroke="#FFB000"
                strokeWidth="1.75"
              />
              <circle cx="12" cy="12" r="2.75" fill="#00D9FF" />
            </svg>
            <span>AKSHAYA</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#B8C0CC]">
            <a href="#architecture" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Architecture
            </a>
            <a href="#pipeline" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Pipeline
            </a>
            <a href="#benefits" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Benefits
            </a>
            <button
              type="button"
              onClick={() => onNavigate('network')}
              className="hover:text-[#00D9FF] transition-colors whitespace-nowrap shrink-0"
            >
              Network Explorer
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('overview')}
              className="px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors whitespace-nowrap shrink-0"
            >
              Open Console
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="md:hidden p-2 text-[#B8C0CC] hover:text-white"
              aria-label="Toggle navigation"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="md:hidden border-t border-white/[0.08] bg-[#0B0D10] px-6 py-4 space-y-3 text-sm text-[#B8C0CC]">
            <a
              href="#architecture"
              onClick={() => setMobileNavOpen(false)}
              className="block hover:text-white"
            >
              Architecture
            </a>
            <a
              href="#pipeline"
              onClick={() => setMobileNavOpen(false)}
              className="block hover:text-white"
            >
              Pipeline
            </a>
            <a
              href="#benefits"
              onClick={() => setMobileNavOpen(false)}
              className="block hover:text-white"
            >
              Benefits
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                onNavigate('network');
              }}
              className="block text-left hover:text-[#00D9FF]"
            >
              Network Explorer
            </button>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="top" className="relative z-10 max-w-[1200px] mx-auto w-full px-6 pt-16 pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-1">
              <div className="font-mono text-xs tracking-wider text-[#00D9FF] uppercase">
                AKSHAYA · Distributed Compute Infrastructure
              </div>
              <div className="text-sm font-medium text-[#FFB000]">
                The People&apos;s AI Supercomputer.
              </div>
            </div>

            <h1 className="font-display text-[clamp(2.4rem,4.4vw,3.75rem)] font-bold leading-[1.06] tracking-tight text-white [text-wrap:balance]">
              Turn idle personal computers into shared scientific compute.
            </h1>

            <p className="text-base leading-relaxed text-[#B8C0CC] max-w-2xl">
              Personal laptops and desktops spend most of the day underutilized. AKSHAYA connects
              voluntary contributor machines to a central Python coordinator that partitions vetted
              computational workloads, dispatches resource-aware task leases, recovers from dropped
              workers, and verifies aggregate results.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('overview')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('network')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#101318]/90 border border-white/[0.14] rounded-lg hover:border-[#00D9FF]/60 hover:text-[#00D9FF] transition-colors whitespace-nowrap shrink-0"
              >
                <Globe className="h-4 w-4 text-[#00D9FF]" />
                <span>Explore Network</span>
              </button>
            </div>
          </div>

          {/* Live Coordinator Telemetry Card — Sourced strictly from SQLite via /api/overview */}
          <div className="lg:col-span-5">
            <div className="p-6 rounded-xl bg-[#101318]/90 backdrop-blur-md border border-white/[0.1] space-y-5">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    Live Coordinator State
                  </h2>
                  <p className="text-xs text-[#B8C0CC]">
                    Persisted telemetry from SQLite backend
                  </p>
                </div>
                <span
                  className={`font-mono text-xs ${
                    error ? 'text-rose-400' : loading ? 'text-[#B8C0CC]' : 'text-[#00D9FF]'
                  }`}
                >
                  {error ? 'Offline' : loading ? 'Syncing' : 'Connected'}
                </span>
              </div>

              {error ? (
                <div className="py-6 text-xs text-rose-300">
                  Unable to reach coordinator endpoint ({error}). Start the FastAPI backend to view live metrics.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                    <div className="text-xs text-[#B8C0CC]">Online Nodes</div>
                    <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-[#00D9FF]">
                      {loading ? '—' : `${formatNumber(m?.online_devices)} / ${formatNumber(m?.total_devices)}`}
                    </div>
                  </div>
                  <div className="p-4 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                    <div className="text-xs text-[#B8C0CC]">Logical Cores</div>
                    <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-white">
                      {loading ? '—' : formatNumber(m?.total_online_cores)}
                    </div>
                  </div>
                  <div className="p-4 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                    <div className="text-xs text-[#B8C0CC]">Completed Tasks</div>
                    <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-white">
                      {loading ? '—' : formatNumber(m?.completed_tasks)}
                    </div>
                  </div>
                  <div className="p-4 rounded-lg bg-[#0B0D10] border border-white/[0.07]">
                    <div className="text-xs text-[#B8C0CC]">Compute Credits</div>
                    <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-[#FFB000]">
                      {loading ? '—' : formatNumber(m?.total_compute_credits, 2)}
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-1 flex items-center justify-between text-xs text-[#B8C0CC]">
                <span>Active workloads: <strong className="font-mono text-white">{loading || error ? '0' : formatNumber(m?.active_workloads)}</strong></span>
                <button
                  type="button"
                  onClick={() => onNavigate('devices')}
                  className="text-[#00D9FF] hover:underline font-medium"
                >
                  Register a device →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture & Problem Statement */}
      <section id="architecture" className="relative z-10 border-t border-white/[0.08] bg-[#0B0D10]/48 backdrop-blur-[1.5px]">
        <div className="max-w-[1200px] mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5">
            <div className="h-full min-h-[260px] rounded-xl overflow-hidden border border-white/[0.1] bg-[#101318]">
              <img
                src="/src/assets/images/compute_node_hardware_1797252674981.jpg"
                alt="Contributor workstation and laptop running AKSHAYA worker agent"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Coordinated parallel compute without centralized cloud lock-in.
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-[#B8C0CC]">
              Modern workstations ship with multi-core processors and gigabytes of idle memory,
              while students and independent researchers remain bottlenecked on single-machine
              simulations. AKSHAYA bridges that gap with deterministic task partitioning and
              lease-backed execution.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-white/[0.08]">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Vetted Kernel Isolation
                </h3>
                <p className="mt-1.5 text-sm text-[#B8C0CC] leading-relaxed">
                  Workers execute strictly predefined, bounded computational kernels rather than
                  arbitrary user-submitted code.
                </p>
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Lease-Backed Recovery
                </h3>
                <p className="mt-1.5 text-sm text-[#B8C0CC] leading-relaxed">
                  Missed heartbeats trigger automatic lease expiration and safe reassignment of
                  unfinished chunks to healthy nodes.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Four-Stage Pipeline */}
      <section id="pipeline" className="relative z-10 max-w-[1200px] mx-auto w-full px-6 py-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Deterministic four-stage execution pipeline
          </h2>
          <p className="mt-2 text-sm text-[#B8C0CC]">
            Every workload transitions cleanly from submission through distributed execution to verified aggregation.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              num: '01.',
              title: 'Register & Heartbeat',
              body: 'Python worker agents report live CPU cores, available RAM, and periodic heartbeats via psutil.',
            },
            {
              num: '02.',
              title: 'Partition Workloads',
              body: 'Large simulations (such as 1,000,000 Monte Carlo samples) are split into bounded numerical chunks.',
            },
            {
              num: '03.',
              title: 'Resource-Aware Lease',
              body: 'The scheduler scores online workers by spare CPU headroom and free memory before leasing tasks.',
            },
            {
              num: '04.',
              title: 'Aggregate & Credit',
              body: 'Results pass invariant validation, merge into final metrics, and award persistent COMPUTE CREDITS.',
            },
          ].map((step) => (
            <div
              key={step.num}
              className="p-6 rounded-xl bg-[#101318]/90 border border-white/[0.08] hover:border-white/[0.16] transition-colors"
            >
              <div className="font-mono text-xs font-semibold text-[#00D9FF]">{step.num}</div>
              <h3 className="mt-2.5 font-display text-base font-semibold text-white">
                {step.title}
              </h3>
              <p className="mt-2 text-sm text-[#B8C0CC] leading-relaxed">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Benefits */}
      <section id="benefits" className="relative z-10 border-t border-white/[0.08] bg-[#0B0D10]/48 backdrop-blur-[1.5px]">
        <div className="max-w-[1200px] mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-7 rounded-xl bg-[#101318] border border-white/[0.08] space-y-4">
            <div className="flex items-center gap-2.5 text-[#FFB000]">
              <Cpu className="h-5 w-5" />
              <span className="font-mono text-xs font-semibold tracking-wide uppercase">
                For Device Contributors
              </span>
            </div>
            <h3 className="font-display text-xl font-bold text-white">
              Contribute spare capacity with full local control
            </h3>
            <ul className="space-y-2.5 text-sm text-[#B8C0CC]">
              <li>Pause or drain your node immediately from the Devices console.</li>
              <li>Real-time psutil telemetry prevents overloading constrained hardware.</li>
              <li>Verified chunks write persistent COMPUTE CREDITS to SQLite.</li>
            </ul>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('devices')}
                className="text-sm font-medium text-[#FFB000] hover:underline"
              >
                Open Devices Console →
              </button>
            </div>
          </div>

          <div className="p-7 rounded-xl bg-[#101318] border border-white/[0.08] space-y-4">
            <div className="flex items-center gap-2.5 text-[#00D9FF]">
              <Layers className="h-5 w-5" />
              <span className="font-mono text-xs font-semibold tracking-wide uppercase">
                For Compute Users
              </span>
            </div>
            <h3 className="font-display text-xl font-bold text-white">
              Submit parallel workloads with live observability
            </h3>
            <ul className="space-y-2.5 text-sm text-[#B8C0CC]">
              <li>Dispatch Monte Carlo Pi, option pricing, integration, and prime sieves.</li>
              <li>Monitor task assignments and chunk completions over WebSockets.</li>
              <li>Automatic retry recovery ensures disconnected nodes never stall jobs.</li>
            </ul>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('workloads')}
                className="text-sm font-medium text-[#00D9FF] hover:underline"
              >
                Open Workloads Console →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#050505]/62 backdrop-blur-sm mt-auto">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#8D96A5]">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-4 w-4 text-[#00D9FF]" />
            <span>AKSHAYA — The People&apos;s AI Supercomputer</span>
          </div>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => onNavigate('overview')} className="hover:text-white transition-colors">
              Overview
            </button>
            <button type="button" onClick={() => onNavigate('network')} className="hover:text-[#00D9FF] transition-colors">
              Network Explorer
            </button>
            <button type="button" onClick={() => onNavigate('contributions')} className="hover:text-white transition-colors">
              Compute Credits
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
