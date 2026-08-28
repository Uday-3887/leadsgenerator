import { useState } from 'react';
import { AlertTriangle, Database, Download, FileSpreadsheet, FileText, FolderDown, KeyRound, ScrollText, ShieldCheck } from 'lucide-react';
import { useStore } from '../lib/store';
import { Btn, Card, Chip, L, Modal, PageHead, Toggle, inp } from '../components/ui';
import { downloadText, escCSV, fmtDateTime, hasSocial, normalizeEmail, normalizePhone, normalizeUrl, stamp, timeAgo } from '../lib/engine';
import { exportCSV, exportWorkbook } from '../lib/exporters';
import type { Settings } from '../lib/types';

/* ================= Exports ================= */

export function ExportsPage() {
  const { state, dispatch } = useStore();
  const sets = [
    { label: 'All Leads', desc: 'Complete normalized & scored base', rows: state.leads, base: 'all_leads', tone: 'cyan' },
    { label: 'Verified', desc: 'Listing + website agree', rows: state.leads.filter((l) => l.verification_status === 'Verified'), base: 'verified_leads', tone: 'green' },
    { label: 'With Emails', desc: 'Public email extracted & validated', rows: state.leads.filter((l) => normalizeEmail(l.email)), base: 'leads_with_emails', tone: 'blue' },
    { label: 'With Phones', desc: 'Normalized to +91 format', rows: state.leads.filter((l) => normalizePhone(l.phone)), base: 'leads_with_phones', tone: 'teal' },
    { label: 'With Websites', desc: 'Normalized domains', rows: state.leads.filter((l) => normalizeUrl(l.website)), base: 'leads_with_websites', tone: 'amber' },
    { label: 'Social Profiles', desc: 'FB / IG / LI / other discovered', rows: state.leads.filter(hasSocial), base: 'social_profiles', tone: 'violet' },
  ] as const;

  const doCSV = (rows: typeof state.leads, base: string) => {
    const f = exportCSV(rows, base);
    dispatch({ type: 'LOG_EXPORT', kind: 'CSV', filename: f, rows: rows.length, note: base });
  };
  const doXLSX = () => {
    const f = exportWorkbook(state);
    dispatch({ type: 'LOG_EXPORT', kind: 'Excel', filename: f, rows: state.leads.length, note: '7 sheets' });
  };

  return (
    <div>
      <PageHead title="Exports" kicker="UTF-8 CSV · pandas-style multi-sheet workbook">
        <Btn variant="primary" onClick={doXLSX}><FileSpreadsheet size={14} /> Excel Workbook · 7 sheets</Btn>
      </PageHead>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sets.map((s, i) => (
          <div key={s.base} className="anim-rise flex flex-col rounded-lg border border-line bg-panel/90 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber/40" style={{ animationDelay: `${i * 40}ms` }}>
            <div className="flex items-center justify-between">
              <span className="font-display text-[24px] font-bold tabular text-ink">{s.rows.length.toLocaleString('en-IN')}</span>
              <Chip tone={s.tone}>{s.label.toUpperCase()}</Chip>
            </div>
            <p className="mt-1 flex-1 text-[11px] font-semibold text-muted">{s.desc}</p>
            <Btn className="mt-3" onClick={() => doCSV(s.rows, s.base)}><FileText size={13} /> Export CSV</Btn>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Workbook Contents" action={<Chip tone="green">frozen headers · filters · auto width</Chip>}>
          <div className="grid grid-cols-2 gap-2">
            {['All Leads', 'Verified Leads', 'With Emails', 'With Phones', 'With Websites', 'Social Profiles', 'Summary'].map((s, i) => (
              <div key={s} className="flex items-center gap-2 rounded-md border border-linesoft bg-panel2/50 px-3 py-2">
                <FileSpreadsheet size={13} className="text-emerald-300" />
                <span className="text-[11px] font-bold text-ink">{s}</span>
                <span className="ml-auto font-mono text-[8.5px] font-semibold uppercase text-faint">sheet {i + 1}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 font-mono text-[10px] font-semibold leading-relaxed text-faint">
            filename → <span className="text-amber-300">lead_harvest_{stamp()}.xlsx</span> · CSV → <span className="text-amber-300">{'{segment}'}_{stamp()}.csv</span>
          </p>
        </Card>

        <Card title="Export Activity" action={<FolderDown size={13} className="text-muted" />} pad={false}>
          <div className="max-h-[280px] overflow-y-auto p-2">
            {state.exports.length === 0 && <p className="p-5 text-center font-mono text-[11px] text-faint">no exports yet — downloads are logged here</p>}
            {state.exports.map((e) => (
              <div key={e.id} className="flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-panel2/60">
                {e.kind === 'CSV' ? <FileText size={14} className="shrink-0 text-cyan-300" /> : <FileSpreadsheet size={14} className="shrink-0 text-emerald-300" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[11px] font-semibold text-ink">{e.filename}</p>
                  <p className="font-mono text-[9px] font-medium text-faint">{e.rows} rows · {e.note}</p>
                </div>
                <span className="shrink-0 font-mono text-[9.5px] font-semibold text-faint">{timeAgo(e.ts)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ================= Settings ================= */

export function SettingsPage() {
  const { state, dispatch } = useStore();
  const s = state.settings;
  const [confirm, setConfirm] = useState(false);

  const num = (v: string, fb: number) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : fb;
  };
  const set = (patch: Partial<Settings>) => dispatch({ type: 'SET_SETTINGS', patch });

  const rows: [keyof Settings, string, string, number, number][] = [
    ['maxConcurrentRequests', 'MAX_CONCURRENT_REQUESTS', 'Parallel workers across sources', 1, 20],
    ['maxRequestsPerDomain', 'MAX_REQUESTS_PER_DOMAIN', 'Burst ceiling per domain', 1, 10],
    ['minDomainDelay', 'MIN_DOMAIN_DELAY', 'Seconds between same-domain hits', 1, 30],
    ['requestTimeout', 'REQUEST_TIMEOUT', 'Per-request timeout (s)', 5, 60],
    ['maxRetries', 'MAX_RETRIES', 'Retry attempts before Dead', 1, 10],
    ['domainCooldownSeconds', 'DOMAIN_COOLDOWN_SECONDS', 'Cooldown after HTTP 429', 30, 600],
    ['minRetryDelay', 'MIN_RETRY_DELAY', 'Base backoff delay (s) · doubles + jitter', 1, 60],
    ['maxContactPages', 'MAX_CONTACT_PAGES', 'Pages crawled per business website', 1, 10],
  ];

  return (
    <div>
      <PageHead title="Settings" kicker="environment-driven configuration · applied live">
        <Chip tone="cyan">demo time ×10 compressed</Chip>
      </PageHead>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Rate Limits & Retry" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {rows.map(([key, env, desc, min, max]) => (
              <div key={key} className="rounded-md border border-linesoft bg-panel2/50 p-3">
                <L label={env} hint={desc}>
                  <input
                    className={inp} inputMode="numeric"
                    value={String(s[key] as number)}
                    onChange={(e) => set({ [key]: Math.min(max, Math.max(min, num(e.target.value, s[key] as number))) } as Partial<Settings>)}
                  />
                </L>
              </div>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-2 text-[10.5px] font-semibold text-faint">
            <ShieldCheck size={11} className="text-emerald-300" /> Backoff = base × 2^attempt + jitter · Retry-After header always takes precedence · values mirror <code className="text-cyan-300">.env.example</code>
          </p>
        </Card>

        <div className="space-y-4">
          <Card title="Source Toggles" action={<KeyRound size={12} className="text-muted" />}>
            <div className="space-y-2">
              {state.sources.map((src) => (
                <div key={src.key} className="flex items-center justify-between gap-2 rounded-md border border-linesoft bg-panel2/50 px-3 py-2">
                  <div>
                    <p className="text-[11.5px] font-bold text-ink">{src.name}</p>
                    <p className="font-mono text-[8.5px] font-semibold uppercase tracking-wider text-faint">ENABLE_{src.key.toUpperCase()}</p>
                  </div>
                  <Toggle on={state.settings.enable[src.key]} onChange={() => dispatch({ type: 'TOGGLE_SOURCE', key: src.key })} />
                </div>
              ))}
            </div>
          </Card>

          <Card title="Database">
            <div className="flex items-center gap-3 rounded-md border border-linesoft bg-panel2/50 p-3">
              <Database size={18} className="text-amber-300" />
              <div className="flex-1">
                <p className="text-[11.5px] font-bold text-ink">SQLite (browser store)</p>
                <p className="font-mono text-[9px] font-semibold text-faint">sqlite:///./data/leads.db · {state.leads.length} leads persisted</p>
              </div>
              <Chip tone="green">attached</Chip>
            </div>
            <p className="mt-2 text-[10px] font-semibold leading-relaxed text-faint">
              Architecture maps 1:1 to SQLAlchemy tables (leads, search_jobs, search_queries, retry_queue, logs). PostgreSQL / Supabase swap via <code className="text-cyan-300">DATABASE_URL</code>.
            </p>
          </Card>

          <Card title="Danger Zone" className="border-red-400/25">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold text-muted">Wipe store and reseed the demo dataset.</p>
              <Btn variant="danger" size="sm" onClick={() => setConfirm(true)}><AlertTriangle size={11} /> Reset</Btn>
            </div>
          </Card>
        </div>
      </div>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Reset demo data?"
        footer={<>
          <Btn onClick={() => setConfirm(false)}>Keep data</Btn>
          <Btn variant="danger" onClick={() => { dispatch({ type: 'RESET' }); setConfirm(false); }}>Reset everything</Btn>
        </>}>
        <p className="text-sm font-medium text-muted">All leads, jobs, retry items and logs will be replaced with the original demo dataset. This cannot be undone.</p>
      </Modal>
    </div>
  );
}

/* ================= Logs ================= */

export function LogsPage() {
  const { state } = useStore();
  const [status, setStatus] = useState('All');
  const [src, setSrc] = useState('All');
  const [q, setQ] = useState('');

  const srcs = Array.from(new Set(state.logs.map((l) => l.source))).sort();
  const list = state.logs.filter((l) =>
    (status === 'All' || l.status === status) &&
    (src === 'All' || l.source === src) &&
    (!q.trim() || l.text.toLowerCase().includes(q.toLowerCase()) || (l.query ?? '').toLowerCase().includes(q.toLowerCase()))
  );

  const exportLogs = () => {
    const rows = [
      'Timestamp,Job,Source,Query,Action,Status,HTTP,Retry,Count,Message',
      ...list.map((l) => [new Date(l.ts).toISOString(), l.job_id ?? '', l.source, l.query ?? '', l.action, l.status, l.http ?? '', l.retry ?? '', l.count ?? '', `"${l.text.replace(/"/g, '""')}"`].map(escCSV).join(',')),
    ].join('\n');
    downloadText(`leadharvest_logs_${stamp()}.csv`, rows);
  };

  return (
    <div>
      <PageHead title="Logs" kicker="structured · secrets filtered · logs/app.log">
        <Btn onClick={exportLogs}><Download size={13} /> Export {list.length}</Btn>
      </PageHead>

      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-linesoft p-3">
          <input className={`${inp} min-w-[200px] flex-1`} placeholder="Filter messages & queries…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className={`${inp} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="All">Status: All</option><option>OK</option><option>INFO</option><option>WARN</option><option>ERROR</option>
          </select>
          <select className={`${inp} w-auto`} value={src} onChange={(e) => setSrc(e.target.value)}>
            <option value="All">Source: All</option>{srcs.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div className="max-h-[64vh] overflow-y-auto font-mono text-[10.5px] leading-relaxed">
          {list.length === 0 && <p className="p-6 text-center font-body text-xs text-faint">No log entries match.</p>}
          {list.map((l) => (
            <div key={l.id} className="flex items-start gap-3 border-b border-linesoft/50 px-4 py-1.5 transition-colors hover:bg-panel2/50">
              <span className="w-[86px] shrink-0 tabular text-faint">{fmtDateTime(l.ts)}</span>
              <span className={`w-[44px] shrink-0 font-bold ${l.status === 'ERROR' ? 'text-red-300' : l.status === 'WARN' ? 'text-amber-300' : l.status === 'OK' ? 'text-emerald-300' : 'text-cyan-300'}`}>{l.status}</span>
              <span className="w-[120px] shrink-0 truncate font-semibold text-cyan-300/80">{l.source}</span>
              {l.http && <Chip tone={l.http < 400 ? 'green' : l.http === 429 ? 'amber' : 'red'}>{l.http}</Chip>}
              {l.retry !== null && <Chip tone="slate">retry {l.retry}</Chip>}
              <span className="min-w-0 flex-1 text-muted">
                {l.job_id && <span className="text-faint">{l.job_id} · </span>}
                {l.query && <span className="text-ink/80">"{l.query}" · </span>}
                {l.text}
                {l.count !== null && <span className="text-emerald-300"> · {l.count}</span>}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <p className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-faint">
        <ScrollText size={12} className="text-emerald-300" /> Passwords, tokens and DB credentials are masked before logging — env-only secrets, never written to disk.
      </p>
    </div>
  );
}
