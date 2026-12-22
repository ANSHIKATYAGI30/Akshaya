import { useCallback, useEffect, useState } from 'react';
import { ConsoleLayout } from './components/ConsoleLayout';
import { useAkshayaWebSocket, type WsEventMessage } from './hooks/useAkshayaSync';
import { api } from './lib/api';
import type { ActivityLog, ComputeTask, Device, OverviewData, PageId, Workload } from './lib/types';
import { ActivityLogsPage } from './pages/ActivityLogsPage';
import { ContributionsPage } from './pages/ContributionsPage';
import { DevicesPage } from './pages/DevicesPage';
import { IntelligencePage } from './pages/IntelligencePage';
import { LandingPage } from './pages/LandingPage';
import { NetworkExplorerPage } from './pages/NetworkExplorerPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { TaskMonitorPage } from './pages/TaskMonitorPage';
import { WorkloadDetailPage } from './pages/WorkloadDetailPage';
import { WorkloadsPage } from './pages/WorkloadsPage';

const PAGE_META: Record<PageId, { title: string; subtitle: string }> = {
  landing: { title: 'AKSHAYA', subtitle: "The People's AI Supercomputer" },
  overview: {
    title: 'Overview Dashboard',
    subtitle: 'Real-time coordinator telemetry across devices, workloads, and credits',
  },
  devices: {
    title: 'Devices & Worker Nodes',
    subtitle: 'Register contributor machines, inspect psutil capacity, and manage worker processes',
  },
  network: {
    title: 'Network Explorer',
    subtitle: 'Interactive distributed topology connecting worker nodes to the FastAPI coordinator',
  },
  workloads: {
    title: 'Workloads',
    subtitle: 'Submit supported mathematical workloads for distributed partitioning',
  },
  'workload-detail': {
    title: 'Workload Details',
    subtitle: 'Chunk progress, assigned workers, and validated mathematical aggregation',
  },
  tasks: {
    title: 'Task Monitor',
    subtitle: 'Live WebSocket execution feed, task leases, and retry tracking',
  },
  contributions: {
    title: 'Contributions',
    subtitle: 'Persistent COMPUTE CREDITS ledger and contributor rankings',
  },
  activity: {
    title: 'Activity Logs',
    subtitle: 'Timestamped record of registrations, heartbeats, assignments, and retries',
  },
  intelligence: {
    title: 'Smart Task Allocation',
    subtitle: 'AKSHAYA Intelligence — read-only device recommendation and suitability ranking',
  },
  settings: {
    title: 'Settings',
    subtitle: 'User profile, device limits, worker intervals, and scheduler lease thresholds',
  },
};

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('landing');
  const [selectedWorkloadId, setSelectedWorkloadId] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [workloads, setWorkloads] = useState<Workload[]>([]);
  const [tasks, setTasks] = useState<ComputeTask[]>([]);
  const [liveLogs, setLiveLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveVersion, setLiveVersion] = useState(0);

  const fetchAll = useCallback(async () => {
    try {
      const [ov, devRes, wlRes, tskRes, actRes] = await Promise.all([
        api.getOverview(),
        api.getDevices(),
        api.getWorkloads(),
        api.getTasks({ limit: 200 }),
        api.getActivityLogs('all', 120),
      ]);
      setOverview(ov);
      setDevices(devRes.devices);
      setWorkloads(wlRes.workloads);
      setTasks(tskRes.tasks);
      setLiveLogs(actRes.logs);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AKSHAYA coordinator');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleWsEvent = useCallback(
    (evt: WsEventMessage) => {
      const { type, data } = evt;
      setLiveVersion((v) => v + 1);

      if (type === 'device:registered' || type === 'device:updated' || type === 'device:heartbeat') {
        const dev = data as Device;
        setDevices((prev) => {
          const idx = prev.findIndex((d) => d.id === dev.id);
          if (idx === -1) return [dev, ...prev];
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...dev };
          return copy;
        });
      } else if (type === 'device:removed') {
        const removed = data as { id: string };
        setDevices((prev) => prev.filter((d) => d.id !== removed.id));
      } else if (type === 'workload:created' || type === 'workload:updated') {
        const wl = data as Workload;
        setWorkloads((prev) => {
          const idx = prev.findIndex((w) => w.id === wl.id);
          if (idx === -1) return [wl, ...prev];
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...wl };
          return copy;
        });
        api
          .getOverview()
          .then(setOverview)
          .catch(() => {});
      } else if (type === 'task:updated') {
        const t = data as ComputeTask;
        setTasks((prev) => {
          const idx = prev.findIndex((x) => x.id === t.id);
          if (idx === -1) return [t, ...prev];
          const copy = [...prev];
          copy[idx] = t;
          return copy;
        });
      } else if (type === 'tasks:batch_updated') {
        const payload = data as { tasks: ComputeTask[] };
        if (Array.isArray(payload.tasks)) {
          setTasks(payload.tasks);
        }
      } else if (type === 'activity:logged') {
        const log = data as ActivityLog;
        setLiveLogs((prev) => {
          if (prev.some((l) => l.id === log.id)) return prev;
          return [log, ...prev].slice(0, 150);
        });
        api
          .getOverview()
          .then(setOverview)
          .catch(() => {});
      } else if (type === 'contribution:recorded') {
        api
          .getOverview()
          .then(setOverview)
          .catch(() => {});
      }
    },
    []
  );

  const { connected: wsConnected } = useAkshayaWebSocket(handleWsEvent);

  const navigate = (page: PageId, workloadId?: string) => {
    if (workloadId) {
      setSelectedWorkloadId(workloadId);
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (activePage === 'landing') {
    return <LandingPage onNavigate={(p) => navigate(p)} />;
  }

  const meta = PAGE_META[activePage];

  return (
    <ConsoleLayout
      activePage={activePage}
      onNavigate={(p) => navigate(p)}
      wsConnected={wsConnected}
      pageTitle={meta.title}
      pageSubtitle={meta.subtitle}
      primaryAction={
        activePage !== 'workloads' ? (
          <button
            type="button"
            onClick={() => navigate('workloads')}
            className="px-4 py-2 text-xs font-semibold bg-[#FFB000] text-[#050505] rounded-lg hover:bg-[#FFC033] transition-colors whitespace-nowrap shrink-0"
          >
            Submit Workload
          </button>
        ) : undefined
      }
    >
      {activePage === 'overview' && (
        <OverviewPage
          overview={overview}
          devices={devices}
          loading={loading}
          error={error}
          onNavigate={navigate}
        />
      )}
      {activePage === 'devices' && <DevicesPage devices={devices} onRefresh={fetchAll} />}
      {activePage === 'network' && (
        <NetworkExplorerPage
          devices={devices}
          tasks={tasks}
          onNavigate={(p) => navigate(p)}
        />
      )}
      {activePage === 'workloads' && (
        <WorkloadsPage
          workloads={workloads}
          onSelectWorkload={(id) => navigate('workload-detail', id)}
          onRefresh={fetchAll}
        />
      )}
      {activePage === 'workload-detail' && (
        <WorkloadDetailPage
          workloadId={selectedWorkloadId}
          liveVersion={liveVersion}
          onBack={() => navigate('workloads')}
        />
      )}
      {activePage === 'tasks' && (
        <TaskMonitorPage
          tasks={tasks}
          onSelectWorkload={(id) => navigate('workload-detail', id)}
        />
      )}
      {activePage === 'contributions' && <ContributionsPage liveVersion={liveVersion} />}
      {activePage === 'activity' && <ActivityLogsPage liveLogs={liveLogs} />}
      {activePage === 'intelligence' && (
        <IntelligencePage onNavigate={(p) => navigate(p)} liveVersion={liveVersion} />
      )}
      {activePage === 'settings' && <SettingsPage />}
    </ConsoleLayout>
  );
}
