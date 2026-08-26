import { useMemo, useState } from 'react';
import { Pause, Play, PlayCircle, Radar, RefreshCw, Square, XCircle, Globe2, Search } from 'lucide-react';
import { useIsAdmin, useStore } from '../lib/store';
import { Btn, Card, Chip, L, PageHead, Progress, inp } from '../components/ui';
import { CATEGORIES, CITIES, expandQueries, fmtDateTime } from '../lib/engine';
import type { GenFilters, Job } from '../lib/types';

const DEFAULT_FILTERS: GenFilters = {
  hasPhone: false, hasEmail: false, hasWebsite: false,
  minRating: 0, minReviews: 0, crawlWebsites: true, verifyContacts: true,
};

const JOB_TONE: Record<Job['status'], string> = {
  Queued: 'slate', Running: 'amber', Paused: 'blue', Completed: 'green', Stopped: 'orange', Failed: 'red',
};

export default function Generate() {
  const { state, dispatch } = useStore();
  const isAdmin = useIsAdmin();
  const [category, setCategory] = useState<string>('Web Design Companies');
  const [location, setLocation] = useState<string>('Pune');
  const [target, setTarget] = useState('300');
  const [filters, setFilters] = useState<GenFilters>(DEFAULT_FILTERS);
  const [err, setErr] = useState<string | null>(null);

  const active = state.jobs.find((j) => j.type === 'Lead Scrape' && ['Running', 'Paused', 'Queued'].includes(j.status));
  const queries = useMemo(() => expandQueries(category, location), [category, location]);
  const targetN = parseInt(target, 10);

  const start = () => {
    if (!Number.isFinite(targetN) || targetN < 10 || targetN > 2000) {
      setErr('Target must be between 10 and 2000 leads.');
      return;
    }
    setErr(null);
    dispatch({ type: 'START_JOB', category, location, target: targetN, filters });
  };

  const jobStats = active
    ? [
        { k: 'Target', v: active.target, tone: 'text-ink' },
        { k: 'Raw Leads', v: active.raw, tone: 'text-muted' },
        { k: 'Unique Leads', v: active.unique, tone: 'text-amber-300' },
        { k: 'Verified', v: active.verified, tone: 'text-emerald-300' },
        { k: 'Emails Found', v: active.emails, tone: 'text-cyan-300' },
        { k: 'Phones Found', v: active.phones, tone: 'text-cyan-300' },
      ]
    : [];

  const pct = active ? Math.min(100, (active.unique / Math.max(1, active.target)) * 100) : 0;

  return (
    <div>
      <PageHead title="Generate Leads" sub="Public-source discovery · query expansion · normalize → validate → dedupe → score">
        {!isAdmin && <Chip tone="orange">Admin role required to run jobs</Chip>}
      </PageHead>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        {/* form */}
        <div className="xl:col-span-2">
          <Card title="Search Configuration" action={<Chip tone="cyan">{queries.length} queries will expand</Chip>}>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <L label="Business Category">
                  <select className={inp} value={category} onChange={(e) => setCategory(e.target.value)}>
                    {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </L>
                <L label="Location">
                  <select className={inp} value={location} onChange={(e) => setLocation(e.target.value)}>
                    {CITIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </L>
              </div>
              <L label="Target Leads" hint="10 – 2000, no hard cap">
                <input className={inp} inputMode="numeric" value={target} onChange={(e) => { setTarget(e.target.value.replace(/\D/g, '')); setErr(null); }} placeholder="e.g. 500" />
              </L>
              {err && <p className="rounded-md border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-300">{err}</p>}

              <div>
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Filters</span>
                <div className="grid grid-cols-3 gap-2">
                  {([['hasPhone', 'Has Phone'], ['hasEmail', 'Has Email'], ['hasWebsite', 'Has Website']] as const).map(([key, label]) => (
                    <label key={key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-panel2 px-2.5 py-2 text-[11px] font-bold text-muted transition-colors hover:border-amber/40">
                      <input
                        type="checkbox"
                        checked={filters[key]}
                        onChange={(e) => setFilters({ ...filters, [key]: e.target.checked })}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <L label="Minimum Rating" hint={filters.minRating > 0 ? `${filters.minRating.toFixed(1)} ★` : 'any'}>
                  <input type="range" min={0} max={5} step={0.5} value={filters.minRating} onChange={(e) => setFilters({ ...filters, minRating: parseFloat(e.target.value) })} className="w-full" />
                </L>
                <L label="Min Review Count">
                  <input className={inp} inputMode="numeric" value={filters.minReviews || ''} onChange={(e) => setFilters({ ...filters, minReviews: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) })} placeholder="e.g. 20" />
                </L>
              </div>

              <div className="space-y-2">
                {([['crawlWebsites', 'Crawl business websites (/contact, /about)'], ['verifyContacts', 'Verify contact details (syntax + format)']] as const).map(([key, label]) => (
                  <label key={key} className="flex cursor-pointer items-center gap-2.5 text-[12px] font-semibold text-muted">
                    <input type="checkbox" checked={filters[key]} onChange={(e) => setFilters({ ...filters, [key]: e.target.checked })} />
                    {label}
                  </label>
                ))}
              </div>

              <Btn variant="primary" className="w-full py-2.5" onClick={start} disabled={!isAdmin || !!active}>
                <Radar size={15} /> Start Lead Generation
              </Btn>
              {active && <p className="text-center text-[11px] font-semibold text-faint">A job is already in progress — pause or stop it to start another.</p>}
              <Btn variant="soft" className="w-full" onClick={() => dispatch({ type: 'START_ENRICH', category, location })} disabled={!isAdmin}>
                <Globe2 size={14} /> Run Website Enrichment on existing leads
              </Btn>
            </div>
          </Card>

          <Card title="Query Expansion Preview" className="mt-4">
            <p className="mb-2 text-[11px] font-semibold text-faint">
              Synonyms × location subdivisions → {queries.length} search queries
            </p>
            <div className="flex flex-wrap gap-1.5">
              {queries.slice(0, 10).map((q) => (
                <span key={q} className="flex items-center gap-1 rounded-md border border-line bg-panel2 px-2 py-1 text-[10px] font-semibold text-muted">
                  <Search size={10} className="text-cyan-400" /> {q}
                </span>
              ))}
              {queries.length > 10 && <Chip tone="slate">+{queries.length - 10} more</Chip>}
            </div>
          </Card>
        </div>

        {/* live job + history */}
        <div className="space-y-4 xl:col-span-3">
          {active ? (
            <Card
              title={<span className="flex items-center gap-2">{active.id} <Chip tone={JOB_TONE[active.status]}>{active.status}</Chip></span>}
              action={
                <div className="flex gap-1.5">
                  {active.status === 'Running' && (
                    <Btn size="sm" onClick={() => dispatch({ type: 'PAUSE_JOB', id: active.id })}><Pause size={13} /> Pause</Btn>
                  )}
                  {active.status === 'Paused' && (
                    <Btn size="sm" variant="success" onClick={() => dispatch({ type: 'RESUME_JOB', id: active.id })}><Play size={13} /> Resume</Btn>
                  )}
                  <Btn size="sm" variant="danger" onClick={() => dispatch({ type: 'STOP_JOB', id: active.id })}><Square size={12} /> Stop</Btn>
                </div>
              }
            >
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="font-display text-sm font-bold tabular text-amber-300">{pct.toFixed(1)}%</span>
                <span className="text-[11px] font-semibold text-muted">{active.category} · {active.location} · started {fmtDateTime(active.created_at)}</span>
              </div>
              <Progress value={pct} tone="amber" striped={active.status === 'Running'} />

              <div className="mt-4 grid grid-cols-3 gap-2 md:grid-cols-6">
                {jobStats.map((s) => (
                  <div key={s.k} className="rounded-lg border border-linesoft bg-panel2/60 px-2 py-2.5 text-center">
                    <div className={`font-display text-lg font-bold tabular ${s.tone}`}>{s.v.toLocaleString('en-IN')}</div>
                    <div className="text-[9px] font-bold uppercase tracking-wider text-faint">{s.k}</div>
                  </div>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-linesoft bg-panel2/50 p-3">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-faint">Current query</p>
                  <p className="flex items-center gap-2 text-xs font-bold text-ink">
                    {active.status === 'Running' && <span className="dot-live h-2 w-2 rounded-full bg-amber" />}
                    {active.current_query ?? (active.status === 'Paused' ? 'Paused mid-run' : 'Queued — waiting for engine…')}
                  </p>
                  <p className="mt-2 mb-1 text-[10px] font-bold uppercase tracking-wider text-faint">Next in queue</p>
                  <div className="space-y-1">
                    {active.queue.slice(0, 4).map((q) => (
                      <p key={q} className="truncate text-[11px] font-semibold text-muted">{q}</p>
                    ))}
                    {active.queue.length === 0 && <p className="text-[11px] text-faint">queue exhausted</p>}
                  </div>
                </div>
                <div className="max-h-[220px] overflow-y-auto rounded-lg border border-linesoft bg-panel2/50 p-3">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-faint">Completed queries · {active.done_queries.length}</p>
                  <div className="space-y-1">
                    {[...active.done_queries].reverse().map((q, i) => (
                      <p key={i} className="truncate text-[11px] font-semibold text-muted">✓ {q}</p>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          ) : (
            <Card title="Engine Idle">
              <p className="py-6 text-center text-xs text-faint">
                No running jobs. Configure a search on the left and press <span className="font-bold text-amber-300">Start Lead Generation</span>.<br />
                Collected leads flow straight into validation, dedupe, scoring and the CRM.
              </p>
            </Card>
          )}

          <Card title="Job History" action={<Chip tone="slate">{state.jobs.length} jobs</Chip>} pad={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-linesoft text-[10px] uppercase tracking-wider text-faint">
                    <th className="px-4 py-2.5 font-bold">Job</th>
                    <th className="px-2 py-2.5 font-bold">Segment</th>
                    <th className="px-2 py-2.5 font-bold">Target</th>
                    <th className="px-2 py-2.5 font-bold">Unique</th>
                    <th className="px-2 py-2.5 font-bold">Status</th>
                    <th className="px-4 py-2.5 text-right font-bold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.jobs.map((j) => (
                    <tr key={j.id} className="border-b border-linesoft/60 transition-colors hover:bg-panel2/50">
                      <td className="px-4 py-2.5 font-display font-bold text-ink">{j.id}<div className="text-[10px] font-body font-semibold text-faint">{j.type}</div></td>
                      <td className="px-2 py-2.5 text-muted">{j.category.split(' ')[0]} · {j.location}</td>
                      <td className="px-2 py-2.5 tabular text-muted">{j.target}</td>
                      <td className="px-2 py-2.5 font-bold tabular text-ink">{j.unique}</td>
                      <td className="px-2 py-2.5"><Chip tone={JOB_TONE[j.status]}>{j.status}</Chip></td>
                      <td className="px-4 py-2.5 text-right">
                        {j.status === 'Stopped' && (
                          <Btn size="sm" variant="success" onClick={() => dispatch({ type: 'RESUME_JOB', id: j.id })}><PlayCircle size={12} /> Resume</Btn>
                        )}
                        {(j.status === 'Failed') && (
                          <Btn size="sm" onClick={() => dispatch({ type: 'RETRY_JOB', id: j.id })}><RefreshCw size={12} /> Retry</Btn>
                        )}
                        {j.status === 'Completed' && <span className="text-[10px] font-bold text-emerald-300">✓ done</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {state.jobs.some((j) => j.status === 'Failed' && j.error) && (
            <Card title="Failure Diagnostics" action={<Chip tone="red">recoverable</Chip>}>
              {state.jobs.filter((j) => j.error).map((j) => (
                <div key={j.id} className="flex items-start gap-2.5 rounded-lg border border-red-400/20 bg-red-400/5 p-3">
                  <XCircle size={15} className="mt-0.5 shrink-0 text-red-300" />
                  <div>
                    <p className="text-xs font-bold text-ink">{j.id} · {j.type} · {j.category} in {j.location}</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-muted">{j.error}</p>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
