import { useEffect, useState } from 'react';
import {
  Briefcase, Database, FileDown, LayoutDashboard, ListChecks, Map, Radar, ScrollText, Settings as SettingsIcon,
} from 'lucide-react';
import { StoreProvider, useStore } from './lib/store';
import { Chip, Progress } from './components/ui';
import type { Toast } from './lib/types';
import Dashboard from './pages/Dashboard';
import Generate from './pages/Generate';
import Leads from './pages/Leads';
import { SourcesPage, JobsPage } from './pages/SourcesJobs';
import { ExportsPage, SettingsPage, LogsPage } from './pages/Ops';

type Route = 'dashboard' | 'generate' | 'leads' | 'sources' | 'jobs' | 'exports' | 'settings' | 'logs';

const Logo = () => (
  <svg width="32" height="32" viewBox="0 0 32 32" className="shrink-0">
    <rect width="32" height="32" rx="7" fill="#152b31" />
    <rect width="32" height="32" rx="7" fill="none" stroke="#1e3a41" />
    <circle cx="16" cy="13" r="5.5" fill="none" stroke="#F5B841" strokeWidth="2.4" />
    <path d="M16 18.5V26M11 26h10" stroke="#6BC6E8" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

/* faint topo-contour ambient layer */
const Contours = () => (
  <svg className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-[0.16]" aria-hidden>
    <defs>
      <radialGradient id="fade" cx="75%" cy="15%" r="70%">
        <stop offset="0%" stopColor="white" />
        <stop offset="100%" stopColor="white" stopOpacity="0" />
      </radialGradient>
      <mask id="cfade"><rect width="100%" height="100%" fill="url(#fade)" /></mask>
    </defs>
    <g mask="url(#cfade)" fill="none" stroke="#2DD4BF" strokeWidth="1">
      <path d="M-50 120 C 200 40, 420 200, 700 110 S 1200 60, 1500 150" />
      <path d="M-50 160 C 210 80, 430 240, 710 150 S 1210 100, 1520 190" />
      <path d="M-50 200 C 220 120, 440 280, 720 190 S 1220 140, 1540 230" />
      <path d="M-50 250 C 240 170, 460 330, 740 240 S 1240 190, 1560 280" opacity="0.7" />
      <path d="M-50 310 C 260 230, 480 390, 760 300 S 1260 250, 1580 340" opacity="0.5" />
      <path d="M-50 380 C 280 300, 500 460, 780 370 S 1280 320, 1600 410" opacity="0.35" />
    </g>
  </svg>
);

function Shell() {
  const { state, dispatch } = useStore();
  const [route, setRoute] = useState<Route>(() => (localStorage.getItem('leadharvest-route') as Route) || 'dashboard');
  useEffect(() => { localStorage.setItem('leadharvest-route', route); }, [route]);

  const activeJob = state.jobs.find((j) => ['Running', 'Paused', 'Queued'].includes(j.status));
  const retryOpen = state.retry.filter((r) => r.status === 'Waiting').length;

  const NAV: { k: Route; label: string; icon: React.ReactNode; badge?: number; badgeTone?: 'amber' | 'red' | 'slate' }[] = [
    { k: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={15} /> },
    { k: 'generate', label: 'Generate Leads', icon: <Radar size={15} />, badge: activeJob ? 1 : undefined, badgeTone: 'amber' },
    { k: 'leads', label: 'Lead Database', icon: <Database size={15} />, badge: state.leads.length, badgeTone: 'slate' },
    { k: 'sources', label: 'Sources', icon: <Map size={15} /> },
    { k: 'jobs', label: 'Jobs', icon: <Briefcase size={15} />, badge: retryOpen || undefined, badgeTone: 'red' },
    { k: 'exports', label: 'Exports', icon: <FileDown size={15} /> },
    { k: 'settings', label: 'Settings', icon: <SettingsIcon size={15} /> },
    { k: 'logs', label: 'Logs', icon: <ScrollText size={15} /> },
  ];

  const page = {
    dashboard: <Dashboard />, generate: <Generate />, leads: <Leads />, sources: <SourcesPage />,
    jobs: <JobsPage />, exports: <ExportsPage />, settings: <SettingsPage />, logs: <LogsPage />,
  }[route];

  return (
    <div className="flex min-h-screen">
      <Contours />
      {/* sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[212px] shrink-0 flex-col border-r border-line bg-panel/75 backdrop-blur md:flex">
        <div className="flex items-center gap-2.5 border-b border-linesoft px-4 py-4">
          <Logo />
          <div>
            <p className="font-display text-[15px] font-bold leading-tight tracking-wide text-ink">LEAD<span className="text-amber">HARVEST</span></p>
            <p className="font-mono text-[8px] font-semibold uppercase tracking-[0.2em] text-faint">public data automation</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-2.5 py-3">
          <p className="mb-2 px-2 font-mono text-[8.5px] font-semibold uppercase tracking-[0.2em] text-faint/70">Operations</p>
          {NAV.map((n) => (
            <button
              key={n.k}
              onClick={() => setRoute(n.k)}
              className={`focusable group mb-0.5 flex w-full items-center gap-2.5 rounded-md px-2.5 py-[7.5px] text-left text-[12px] font-bold transition-all duration-150 ${
                route === n.k ? 'bg-amber/12 text-amber-300 shadow-[inset_2px_0_0_#F5B841]' : 'text-muted hover:bg-panel2 hover:text-ink'
              }`}
            >
              <span className={route === n.k ? 'text-amber' : 'text-faint group-hover:text-muted'}>{n.icon}</span>
              <span className="flex-1">{n.label}</span>
              {n.badge !== undefined && n.badge > 0 && (
                <span className={`rounded-[4px] px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular ${
                  n.badgeTone === 'red' ? 'bg-red-400/15 text-red-300' : n.badgeTone === 'amber' ? 'bg-amber/15 text-amber-300' : 'bg-panel2 text-faint'
                }`}>
                  {n.badge > 999 ? '999+' : n.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="border-t border-linesoft p-3">
          <div className="rounded-md border border-linesoft bg-panel2/60 px-3 py-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">Engine</span>
              <span className={`flex items-center gap-1.5 font-mono text-[9.5px] font-bold ${state.engineOn ? 'text-emerald-300' : 'text-faint'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${state.engineOn ? 'dot-live bg-emerald-400' : 'bg-faint'}`} />
                {state.engineOn ? 'LIVE' : 'PAUSED'}
              </span>
            </div>
            <button
              onClick={() => dispatch({ type: 'SET_ENGINE', on: !state.engineOn })}
              className="focusable mt-2 w-full rounded-[4px] border border-line bg-panel py-1 font-display text-[10px] font-bold uppercase tracking-widest text-muted transition-colors hover:border-amber/50 hover:text-amber-300"
            >
              {state.engineOn ? 'Pause engine' : 'Resume engine'}
            </button>
          </div>
        </div>
      </aside>

      {/* main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-bg/85 px-4 py-2.5 backdrop-blur md:px-6">
          <div className="flex items-center gap-2 md:hidden"><Logo /></div>
          <div className="hidden min-w-0 items-center gap-2 sm:flex">
            <ListChecks size={13} className="text-faint" />
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
              no api keys · sqlite · playwright adapters
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2.5">
            {activeJob && (
              <button onClick={() => setRoute('generate')} className="focusable hidden w-[230px] rounded-md border border-amber/30 bg-amber/8 px-3 py-1.5 text-left transition-colors hover:bg-amber/15 lg:block">
                <div className="flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-wider text-amber-300">
                  <span>{activeJob.id} · {activeJob.status}</span>
                  <span className="tabular">{activeJob.progress}%</span>
                </div>
                <div className="mt-1"><Progress value={activeJob.progress} h={4} striped={activeJob.status === 'Running'} /></div>
              </button>
            )}
            <Chip tone={retryOpen > 0 ? 'amber' : 'green'}>
              retry {retryOpen}
            </Chip>
            <Chip tone="cyan">{state.leads.length} leads</Chip>
          </div>
        </header>

        {/* mobile nav */}
        <div className="flex gap-1 overflow-x-auto border-b border-line bg-panel/60 px-3 py-2 md:hidden">
          {NAV.map((n) => (
            <button key={n.k} onClick={() => setRoute(n.k)}
              className={`focusable shrink-0 rounded-md px-3 py-1.5 font-display text-[10.5px] font-bold uppercase tracking-wide transition-colors ${route === n.k ? 'bg-amber text-[#241a00]' : 'bg-panel2 text-muted'}`}>
              {n.label}
            </button>
          ))}
        </div>

        <main className="mx-auto w-full max-w-[1460px] flex-1 px-4 py-5 md:px-6">
          <div key={route} className="anim-rise">{page}</div>
        </main>

        <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-linesoft px-6 py-3 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-faint">
          <span>LeadHarvest · public-data lead automation</span>
          <span className="hidden sm:inline">query → collect → enrich → normalize → dedupe → score → store → export</span>
          <span className="ml-auto text-amber-300/70">zero api keys required</span>
        </footer>
      </div>

      <ToastHost />
    </div>
  );
}

function ToastHost() {
  const { state, dispatch } = useStore();
  useEffect(() => {
    if (state.toasts.length === 0) return;
    const timers = state.toasts.map((t) => setTimeout(() => dispatch({ type: 'DISMISS_TOAST', id: t.id }), 4200));
    return () => timers.forEach(clearTimeout);
  }, [state.toasts, dispatch]);

  const tone: Record<Toast['tone'], string> = {
    success: 'border-emerald-400/40 text-emerald-200',
    info: 'border-cyan-400/40 text-cyan-200',
    warn: 'border-amber-400/40 text-amber-200',
    danger: 'border-red-400/40 text-red-200',
  };
  const dot: Record<Toast['tone'], string> = { success: 'bg-emerald-400', info: 'bg-cyan-400', warn: 'bg-amber', danger: 'bg-red-400' };

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex w-[320px] flex-col gap-2">
      {state.toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dispatch({ type: 'DISMISS_TOAST', id: t.id })}
          className={`anim-toast pointer-events-auto flex items-start gap-2.5 rounded-md border bg-panel/95 px-3.5 py-3 text-left text-[11.5px] font-bold shadow-2xl backdrop-blur ${tone[t.tone]}`}
        >
          <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${dot[t.tone]}`} />
          {t.text}
        </button>
      ))}
    </div>
  );
}

const App = () => (
  <StoreProvider>
    <Shell />
  </StoreProvider>
);

export default App;
