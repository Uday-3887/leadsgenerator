import { useEffect, useState } from 'react';
import {
  BarChart3, Bell, Clock, Columns, Database, FileDown, Inbox as InboxIcon, LayoutDashboard,
  Megaphone, Radar, ScrollText, Settings as SettingsIcon, Zap, CheckCheck,
} from 'lucide-react';
import { StoreProvider, useStore } from './lib/store';
import { Avatar, Chip } from './components/ui';
import { timeAgo } from './lib/engine';
import type { Toast } from './lib/types';
import Dashboard from './pages/Dashboard';
import Generate from './pages/Generate';
import Leads from './pages/Leads';
import Pipeline from './pages/Pipeline';
import Campaigns from './pages/Campaigns';
import Followups from './pages/Followups';
import InboxPage from './pages/Inbox';
import Reports from './pages/Reports';
import Exports from './pages/Exports';
import Automation from './pages/Automation';
import { SettingsPage, LogsPage } from './pages/System';

type Route = 'dashboard' | 'generate' | 'leads' | 'pipeline' | 'campaigns' | 'followups' | 'inbox' | 'reports' | 'exports' | 'automation' | 'settings' | 'logs';

const Logo = () => (
  <svg width="30" height="30" viewBox="0 0 32 32" className="shrink-0">
    <rect width="32" height="32" rx="8" fill="#152238" />
    <rect width="32" height="32" rx="8" fill="none" stroke="#223154" />
    <path d="M8 22V10l8 6 8-6v12" stroke="#FFB224" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="16" cy="16" r="2" fill="#4CC9F0" />
  </svg>
);

function Shell() {
  const { state, dispatch } = useStore();
  const [route, setRoute] = useState<Route>(() => (localStorage.getItem('leadflow-route') as Route) || 'dashboard');
  const [bellOpen, setBellOpen] = useState(false);

  useEffect(() => { localStorage.setItem('leadflow-route', route); }, [route]);

  const me = state.users.find((u) => u.id === state.currentUserId) ?? state.users[0];
  const dueCount = state.followups.filter((f) => f.status === 'Pending' && new Date(f.due_at).getTime() <= Date.now()).length;
  const pendingReplies = state.replies.filter((r) => !r.processed).length;
  const unread = state.notifications.filter((n) => !n.read).length;

  const NAV: { k: Route; label: string; icon: React.ReactNode; badge?: number; badgeTone?: string; section: string }[] = [
    { k: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={15} />, section: 'Overview' },
    { k: 'generate', label: 'Generate Leads', icon: <Radar size={15} />, section: 'Overview' },
    { k: 'leads', label: 'Lead Database', icon: <Database size={15} />, badge: state.leads.length, section: 'CRM' },
    { k: 'pipeline', label: 'CRM Pipeline', icon: <Columns size={15} />, section: 'CRM' },
    { k: 'campaigns', label: 'Campaigns', icon: <Megaphone size={15} />, badge: state.campaigns.filter((c) => c.status === 'Active').length, badgeTone: 'green', section: 'Outreach' },
    { k: 'followups', label: 'Follow-ups', icon: <Clock size={15} />, badge: dueCount || undefined, badgeTone: 'red', section: 'Outreach' },
    { k: 'inbox', label: 'Inbox', icon: <InboxIcon size={15} />, badge: pendingReplies || undefined, badgeTone: 'amber', section: 'Outreach' },
    { k: 'reports', label: 'Reports', icon: <BarChart3 size={15} />, section: 'Insights' },
    { k: 'exports', label: 'Exports', icon: <FileDown size={15} />, section: 'Insights' },
    { k: 'automation', label: 'Automation', icon: <Zap size={15} />, section: 'System' },
    { k: 'settings', label: 'Settings', icon: <SettingsIcon size={15} />, section: 'System' },
    { k: 'logs', label: 'Logs', icon: <ScrollText size={15} />, section: 'System' },
  ];

  const page = {
    dashboard: <Dashboard />, generate: <Generate />, leads: <Leads />, pipeline: <Pipeline />,
    campaigns: <Campaigns />, followups: <Followups />, inbox: <InboxPage />, reports: <Reports />,
    exports: <Exports />, automation: <Automation />, settings: <SettingsPage />, logs: <LogsPage />,
  }[route];

  const sections = Array.from(new Set(NAV.map((n) => n.section)));

  return (
    <div className="flex min-h-screen">
      {/* sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[218px] shrink-0 flex-col border-r border-line bg-panel/70 backdrop-blur md:flex">
        <div className="flex items-center gap-2.5 border-b border-linesoft px-4 py-4">
          <Logo />
          <div>
            <p className="font-display text-[15px] font-bold leading-tight tracking-tight text-ink">LeadFlow <span className="text-amber">OS</span></p>
            <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-faint">Business Automation</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-2.5 py-3">
          {sections.map((sec) => (
            <div key={sec} className="mb-3">
              <p className="mb-1 px-2 text-[9px] font-bold uppercase tracking-[0.16em] text-faint/70">{sec}</p>
              {NAV.filter((n) => n.section === sec).map((n) => (
                <button
                  key={n.k}
                  onClick={() => setRoute(n.k)}
                  className={`focusable group mb-0.5 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-left text-[12.5px] font-bold transition-all duration-150 ${
                    route === n.k ? 'bg-amber/12 text-amber-300 shadow-[inset_2px_0_0_#FFB224]' : 'text-muted hover:bg-panel2 hover:text-ink'
                  }`}
                >
                  <span className={route === n.k ? 'text-amber' : 'text-faint group-hover:text-muted'}>{n.icon}</span>
                  <span className="flex-1">{n.label}</span>
                  {n.badge !== undefined && n.badge > 0 && (
                    <span className={`rounded-md px-1.5 py-0.5 font-display text-[9.5px] font-bold tabular ${
                      n.badgeTone === 'red' ? 'bg-red-400/15 text-red-300' : n.badgeTone === 'green' ? 'bg-emerald-400/15 text-emerald-300' : n.badgeTone === 'amber' ? 'bg-amber/15 text-amber-300' : 'bg-panel2 text-faint'
                    }`}>
                      {n.badge > 999 ? '999+' : n.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-linesoft p-3">
          <div className="flex items-center gap-2.5 rounded-lg border border-linesoft bg-panel2/60 px-2.5 py-2">
            <Avatar name={me.name} color={me.color} size={30} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-bold text-ink">{me.name}</p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-faint">{me.role}</p>
            </div>
            <span className={`h-2 w-2 rounded-full ${state.settings.engineOn ? 'dot-live bg-emerald-400' : 'bg-faint'}`} title={state.settings.engineOn ? 'Engine running' : 'Engine stopped'} />
          </div>
        </div>
      </aside>

      {/* main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* topbar */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-bg/85 px-4 py-2.5 backdrop-blur md:px-6">
          <div className="flex items-center gap-2 md:hidden"><Logo /></div>
          <div className="min-w-0">
            <p className="font-display text-[15px] font-bold leading-tight text-ink capitalize">
              {NAV.find((n) => n.k === route)?.label}
            </p>
            <p className="hidden text-[10px] font-semibold text-faint sm:block">
              {state.settings.company} · {me.role === 'Admin' ? 'full control' : 'sales workspace'}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <span className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold sm:flex ${
              state.settings.engineOn ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300' : 'border-line bg-panel2 text-faint'
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${state.settings.engineOn ? 'dot-live bg-emerald-400' : 'bg-faint'}`} />
              ENGINE {state.settings.engineOn ? 'LIVE' : 'PAUSED'}
            </span>

            {/* notifications */}
            <div className="relative">
              <button
                onClick={() => setBellOpen((o) => !o)}
                className="focusable relative rounded-lg border border-line bg-panel2 p-2 text-muted transition-colors hover:border-amber/40 hover:text-ink"
                aria-label="Notifications"
              >
                <Bell size={15} />
                {unread > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 font-display text-[9px] font-bold text-white">
                    {unread}
                  </span>
                )}
              </button>
              {bellOpen && (
                <>
                  <button className="fixed inset-0 z-30 cursor-default" onClick={() => setBellOpen(false)} aria-label="Close notifications" />
                  <div className="anim-pop absolute right-0 z-40 mt-2 w-[330px] rounded-xl border border-line bg-panel shadow-2xl">
                    <div className="flex items-center justify-between border-b border-linesoft px-4 py-2.5">
                      <span className="font-display text-xs font-bold text-ink">Notifications</span>
                      <button onClick={() => dispatch({ type: 'NOTIF_READ', all: true })} className="focusable text-[10px] font-bold text-amber-300 hover:underline">
                        <span className="inline-flex items-center gap-1"><CheckCheck size={11} /> mark all read</span>
                      </button>
                    </div>
                    <div className="max-h-[330px] overflow-y-auto p-1.5">
                      {state.notifications.slice(0, 10).map((n) => (
                        <div key={n.id} className={`rounded-lg px-3 py-2 ${n.read ? '' : 'bg-amber/8'}`}>
                          <p className={`text-[11px] font-semibold leading-snug ${n.read ? 'text-muted' : 'text-ink'}`}>{n.text}</p>
                          <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wide text-faint">{n.kind} · {timeAgo(n.ts)}</p>
                        </div>
                      ))}
                      {state.notifications.length === 0 && <p className="p-4 text-center text-[11px] text-faint">No notifications.</p>}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* user switch */}
            <select
              value={me.id}
              onChange={(e) => dispatch({ type: 'SET_USER', id: e.target.value })}
              className="focusable rounded-lg border border-line bg-panel2 px-2 py-1.5 text-[11px] font-bold text-ink"
              title="Switch user (role-based access demo)"
            >
              {state.users.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.role}</option>)}
            </select>
          </div>
        </header>

        {/* mobile nav */}
        <div className="flex gap-1 overflow-x-auto border-b border-line bg-panel/60 px-3 py-2 md:hidden">
          {NAV.map((n) => (
            <button
              key={n.k}
              onClick={() => setRoute(n.k)}
              className={`focusable shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${route === n.k ? 'bg-amber text-[#1a1200]' : 'bg-panel2 text-muted'}`}
            >
              {n.label}
            </button>
          ))}
        </div>

        <main className="mx-auto w-full max-w-[1460px] flex-1 px-4 py-5 md:px-6">
          <div key={route} className="anim-rise">{page}</div>
        </main>

        <footer className="border-t border-linesoft px-6 py-3 text-[10px] font-semibold text-faint">
          LeadFlow OS · end-to-end business automation · lead discovery → CRM → outreach → replies → pipeline → reports · demo intervals compressed · compliance guards enforced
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
          className={`anim-toast pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-panel/95 px-3.5 py-3 text-left text-[12px] font-bold shadow-2xl backdrop-blur ${tone[t.tone]}`}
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
