import { useMemo, useState } from 'react';
import { Pause, Play, Radar, RotateCcw, Search, ShieldAlert, Square, XCircle } from 'lucide-react';
import { useStore } from '../lib/store';
import { Btn, Card, Chip, JobChip, L, PageHead, Progress, inp } from '../components/ui';
import { CATEGORIES, CITIES, expandQueries, fmtDateTime } from '../lib/engine';
import type { GenFilters } from '../lib/types';

const DEFAULT_FILTERS: GenFilters = {
  requirePhone: false, requireEmail: false, requireWebsite: false,
  minRating: 0, minReviews: 0, crawlWebsites: true, searchSocial: true,
  removeDuplicates: true, validateContacts: true,
};

export default function Generate() {
  const { state, dispatch } = useStore();
  const [category, setCategory] = useState('Gyms & Fitness Centers');
  const [location, setLocation] = useState('Bengaluru');
  const [target, setTarget] = useState('120');
  const [filters, setFilters] = useState<GenFilters>(DEFAULT_FILTERS);
  const [err, setErr] = useState<string | null>(null);

  const active = state.jobs.find((j) => ['Running', 'Paused', 'Queued'].includes(j.status));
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

  const pct = active ? active.progress : 0;

  const counters = active ? [
    { k: 'Raw Found', v: active.raw_found, c: 'text-cyan-300' },
    { k: 'Unique', v: active.unique_found, c: 'text-amber-300' },
    { k: 'Dupes Removed', v: active.duplicates_removed, c: 'text-orange-300' },
    { k: 'Phones', v: active.phones_found, c: 'text-teal-300' },
    { k: 'Emails', v: active.emails_found, c: 'text-blue-300' },
    { k: 'Websites', v: active.websites_found, c: 'text-cyan-300' },
    { k: 'Social', v: active.social_profiles_found, c: 'text-violet-300' },
    { k: 'Verified', v: active.verified_found, c: 'text-emerald-300' },
    { k: 'Excellent', v: active.excellent_found, c: 'text-red-300' },
  ] : [];

  return (
    <div>
      <PageHead title="Generate Leads" kicker="public sources only · zero API keys">
        <Chip tone="green">no CAPTCHA bypass</Chip>
        <Chip tone="cyan">robots.txt respected</Chip>
      </PageHead>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        {/* form */}
        <div className="xl:col-span-2">
          <Card title="Search Configuration" action={<Chip tone="amber">{queries.length} queries</Chip>}>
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
              <L label="Target Leads" hint="never fabricated">
                <input className={inp} inputMode="numeric" value={target} onChange={(e) => { setTarget(e.target.value.replace(/\D/g, '')); setErr(null); }} placeholder="e.g. 500" />
              </L>
              {err && <p className="rounded-md border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-300">{err}</p>}

              <div>
                <span className="mb-1.5 block font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-faint">Optional filters</span>
                <div className="grid grid-cols-3 gap-2">
                  {([['requirePhone', 'Require Phone'], ['requireEmail', 'Require Email'], ['requireWebsite', 'Require Website']] as const).map(([key, label]) => (
                    <label key={key} className="flex cursor-pointer items-center gap-2 rounded-md border border-line bg-panel2 px-2.5 py-2 text-[10.5px] font-bold text-muted transition-colors hover:border-amber/40">
                      <input type="checkbox" checked={filters[key]} onChange={(e) => setFilters({ ...filters, [key]: e.target.checked })} />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <L label="Min Rating" hint={filters.minRating > 0 ? `${filters.minRating.toFixed(1)} ★` : 'any'}>
                  <input type="range" min={0} max={5} step={0.5} value={filters.minRating} onChange={(e) => setFilters({ ...filters, minRating: parseFloat(e.target.value) })} className="w-full" />
                </L>
                <L label="Min Reviews">
                  <input className={inp} inputMode="numeric" value={filters.minReviews || ''} onChange={(e) => setFilters({ ...filters, minReviews: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) })} placeholder="e.g. 20" />
                </L>
              </div>

              <div className="space-y-2">
                {([
                  ['crawlWebsites', 'Crawl business websites (/contact, /about…)'],
                  ['searchSocial', 'Search public social profiles'],
                  ['removeDuplicates', 'Remove duplicates & merge records'],
                  ['validateContacts', 'Validate contacts (phone/email syntax)'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex cursor-pointer items-center gap-2.5 text-[12px] font-semibold text-muted">
                    <input type="checkbox" checked={filters[key]} onChange={(e) => setFilters({ ...filters, [key]: e.target.checked })} />
                    {label}
                  </label>
                ))}
              </div>

              <Btn variant="primary" className="w-full py-2.5" onClick={start} disabled={!!active}>
                <Radar size={15} /> Start Lead Generation
              </Btn>
              {active && <p className="text-center text-[10.5px] font-semibold text-faint">A job is already in progress — pause or stop it first.</p>}
            </div>
          </Card>

          <Card title="Query Expansion" className="mt-4" action={<Chip tone="cyan">synonyms × localities</Chip>}>
            <div className="flex flex-wrap gap-1.5">
              {queries.slice(0, 9).map((q) => (
                <span key={q} className="flex items-center gap-1 rounded-[4px] border border-line bg-panel2 px-2 py-1 font-mono text-[9.5px] font-medium text-muted">
                  <Search size={9} className="text-cyan-400" /> {q}
                </span>
              ))}
              {queries.length > 9 && <Chip tone="slate">+{queries.length - 9} more</Chip>}
            </div>
          </Card>

          <Card title="Compliance Guardrails" className="mt-4" action={<ShieldAlert size={13} className="text-amber-300" />}>
            <ul className="space-y-1.5 text-[11px] font-semibold text-muted">
              {[
                'Public pages only — no login automation, no credential use',
                'CAPTCHA / auth walls → source marked unavailable, job continues',
                'Per-domain rate limits + cooldowns; Retry-After always honored',
                'Missing data stays null — values are never invented',
                'If queries exhaust below target → status Partial, not fake fills',
              ].map((t) => (
                <li key={t} className="flex gap-2"><span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-amber" />{t}</li>
              ))}
            </ul>
          </Card>
        </div>

        {/* live job + history */}
        <div className="space-y-4 xl:col-span-3">
          {active ? (
            <Card
              title={<span className="flex items-center gap-2">{active.id} <JobChip s={active.status} /></span>}
              action={
                <div className="flex gap-1.5">
                  {active.status === 'Running' && <Btn size="sm" onClick={() => dispatch({ type: 'PAUSE_JOB', id: active.id })}><Pause size={12} /> Pause</Btn>}
                  {active.status === 'Paused' && <Btn size="sm" variant="success" onClick={() => dispatch({ type: 'RESUME_JOB', id: active.id })}><Play size={12} /> Resume</Btn>}
                  <Btn size="sm" variant="danger" onClick={() => dispatch({ type: 'STOP_JOB', id: active.id })}><Square size={11} /> Stop</Btn>
                </div>
              }
            >
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="font-display text-base font-bold tabular text-amber-300">{pct}% <span className="text-[11px] font-semibold text-muted">of {active.target} target</span></span>
                <span className="font-mono text-[10px] font-semibold text-muted">{active.category} · {active.location} · {fmtDateTime(active.created_at)}</span>
              </div>
              <Progress value={pct} striped={active.status === 'Running'} />

              <div className="mt-4 grid grid-cols-3 gap-2 md:grid-cols-9">
                {counters.map((s) => (
                  <div key={s.k} className="rounded-md border border-linesoft bg-panel2/60 px-1 py-2 text-center">
                    <div className={`font-display text-[15px] font-bold tabular ${s.c}`}>{s.v.toLocaleString('en-IN')}</div>
                    <div className="font-mono text-[7.5px] font-semibold uppercase tracking-wider text-faint">{s.k}</div>
                  </div>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-md border border-linesoft bg-panel2/50 p-3">
                  <p className="mb-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">Current source → query</p>
                  <p className="flex items-center gap-2 text-xs font-bold text-ink">
                    {active.status === 'Running' && <span className="dot-warn h-2 w-2 rounded-full bg-amber" />}
                    {active.current_source ?? 'orchestrator'}
                  </p>
                  <p className="mt-1 truncate font-mono text-[10.5px] text-cyan-300">{active.current_query ?? '—'}</p>
                  <p className="mt-2.5 mb-1 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">Up next · {active.queries.length} queued</p>
                  <div className="space-y-1">
                    {active.queries.slice(0, 4).map((q) => <p key={q} className="truncate font-mono text-[10px] text-muted">{q}</p>)}
                    {active.queries.length === 0 && <p className="font-mono text-[10px] text-faint">query pool exhausted</p>}
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">Source adapters · this job</p>
                  <div className="space-y-1.5">
                    {active.sources.map((sp) => (
                      <div key={sp.key} className="flex items-center justify-between rounded-md border border-linesoft bg-panel2/50 px-2.5 py-1.5">
                        <span className="text-[11px] font-bold text-ink">{sp.name}</span>
                        <span className="flex items-center gap-2">
                          <span className="font-mono text-[9.5px] tabular text-muted">{sp.requests} req · {sp.found} found</span>
                          <Chip tone={sp.status === 'Done' ? 'green' : sp.status === 'Running' ? 'amber' : sp.status === 'Unavailable' ? 'red' : 'slate'}>{sp.status.toUpperCase()}</Chip>
                        </span>
                      </div>
                    ))}
                    {active.sources.length === 0 && <p className="font-mono text-[10px] text-faint">initializing adapters…</p>}
                  </div>
                </div>
              </div>

              {active.last_error && (
                <p className="mt-3 flex items-start gap-2 rounded-md border border-amber-400/25 bg-amber-400/8 px-3 py-2 text-[11px] font-semibold text-amber-200">
                  <XCircle size={13} className="mt-0.5 shrink-0" /> {active.last_error}
                </p>
              )}
            </Card>
          ) : (
            <Card title="Engine Idle">
              <p className="py-7 text-center text-xs text-faint">
                Configure the search and press <span className="font-bold text-amber-300">Start Lead Generation</span>.<br />
                The orchestrator runs adapters in order — maps → directories → public social → website enrichment —<br />
                normalizing, deduping and scoring every record on the way in.
              </p>
            </Card>
          )}

          <Card title="Job History" action={<Chip tone="slate">{state.jobs.length} jobs</Chip>} pad={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-linesoft font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                    <th className="px-4 py-2.5 font-semibold">Job</th>
                    <th className="px-2 py-2.5 font-semibold">Segment</th>
                    <th className="px-2 py-2.5 font-semibold">Target</th>
                    <th className="px-2 py-2.5 font-semibold">Unique</th>
                    <th className="px-2 py-2.5 font-semibold">Dupes</th>
                    <th className="px-2 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.jobs.map((j) => (
                    <tr key={j.id} className="border-b border-linesoft/60 transition-colors hover:bg-panel2/50">
                      <td className="px-4 py-2.5 font-display font-bold text-ink">{j.id}</td>
                      <td className="px-2 py-2.5 text-muted">{j.category.split(' ')[0]} · {j.location}</td>
                      <td className="px-2 py-2.5 tabular text-muted">{j.target}</td>
                      <td className="px-2 py-2.5 font-bold tabular text-ink">{j.unique_found}</td>
                      <td className="px-2 py-2.5 tabular text-orange-300">{j.duplicates_removed}</td>
                      <td className="px-2 py-2.5"><JobChip s={j.status} /></td>
                      <td className="px-4 py-2.5 text-right">
                        {(j.status === 'Stopped' || j.status === 'Paused') && (
                          <Btn size="sm" variant="success" onClick={() => dispatch({ type: 'RESUME_JOB', id: j.id })}><Play size={11} /> Resume</Btn>
                        )}
                        {j.status === 'Completed' && <span className="font-mono text-[10px] font-bold text-emerald-300">✓ done</span>}
                        {j.status === 'Partial' && <span className="font-mono text-[10px] font-bold text-orange-300">honest stop</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Retry Queue" action={
            <Btn size="sm" onClick={() => dispatch({ type: 'RETRY_FAILED' })} disabled={state.retry.filter((r) => r.status !== 'Resolved').length === 0}>
              <RotateCcw size={12} /> Retry Failed Sources
            </Btn>
          } pad={false}>
            <div className="max-h-[300px] overflow-y-auto">
              {state.retry.length === 0 && <p className="p-5 text-center font-mono text-[11px] text-faint">retry queue empty — all requests healthy</p>}
              {state.retry.map((r) => (
                <div key={r.id} className="flex items-center gap-3 border-b border-linesoft/60 px-4 py-2.5">
                  <Chip tone={r.status === 'Resolved' ? 'green' : r.status === 'Dead' ? 'red' : 'amber'}>
                    {r.status === 'Waiting' && <span className="dot-warn h-1.5 w-1.5 rounded-full bg-amber-300" />}
                    {r.status.toUpperCase()}
                  </Chip>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-bold text-ink">{r.domain} <span className="font-mono text-[9.5px] font-medium text-faint">· {r.source} · attempt {r.retry_count}/{state.settings.maxRetries}</span></p>
                    <p className="truncate font-mono text-[10px] text-muted">{r.last_error}{r.query ? ` · "${r.query}"` : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[11px] font-bold tabular text-ink">{r.last_http_status}</p>
                    <p className="font-mono text-[9px] font-medium text-faint">
                      {r.status === 'Waiting' ? `retry in ${Math.max(0, Math.ceil((new Date(r.next_retry_at).getTime() - Date.now()) / 1000))}s` : r.status === 'Resolved' ? 'recovered' : 'gave up'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
