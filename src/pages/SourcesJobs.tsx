import { useState } from 'react';
import { AlertTriangle, Briefcase, Clock, Facebook, Globe2, Instagram, Linkedin, ListChecks, Map, Play, RotateCcw, Search, ShieldCheck, Square } from 'lucide-react';
import { useStore } from '../lib/store';
import { Btn, Card, Chip, HealthChip, JobChip, PageHead, Progress, Toggle } from '../components/ui';
import { fmtDateTime, timeAgo } from '../lib/engine';
import type { SourceKey } from '../lib/types';

const ICONS: Record<SourceKey, React.ReactNode> = {
  maps: <Map size={17} />, directories: <ListChecks size={17} />, facebook: <Facebook size={17} />,
  instagram: <Instagram size={17} />, linkedin: <Linkedin size={17} />, website: <Globe2 size={17} />,
};

export function SourcesPage() {
  const { state, dispatch } = useStore();
  return (
    <div>
      <PageHead title="Sources" kicker="adapter-based architecture · common search() interface">
        <Chip tone="green">public data only</Chip>
        <Chip tone="amber">graceful failure</Chip>
      </PageHead>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {state.sources.map((s, i) => {
          const enabled = state.settings.enable[s.key];
          const cooling = s.status === 'Rate Limited' && s.cooldown_until;
          return (
            <div key={s.key} className="anim-rise group relative overflow-hidden rounded-lg border border-line bg-panel/90 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber/40" style={{ animationDelay: `${i * 50}ms` }}>
              <div className="flex items-start justify-between">
                <div className={`flex h-10 w-10 items-center justify-center rounded-md border border-line bg-panel2 ${enabled ? 'text-amber-300' : 'text-faint'}`}>
                  {ICONS[s.key]}
                </div>
                <div className="flex items-center gap-2">
                  <HealthChip h={s.status} />
                  <Toggle on={enabled} onChange={() => dispatch({ type: 'TOGGLE_SOURCE', key: s.key })} />
                </div>
              </div>
              <h3 className="mt-3 font-display text-[15px] font-bold text-ink">{s.name}</h3>
              <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-faint">{s.kind}</p>
              <p className="mt-2 min-h-[32px] text-[11px] font-semibold leading-relaxed text-muted">{s.note}</p>

              {cooling && (
                <div className="mt-2">
                  <div className="mb-1 flex justify-between font-mono text-[9px] font-semibold uppercase tracking-wider text-amber-300">
                    <span>domain cooldown</span>
                    <span className="tabular">{Math.max(0, Math.ceil((s.cooldown_until! - Date.now()) / 1000))}s</span>
                  </div>
                  <Progress value={100 - (Math.max(0, s.cooldown_until! - Date.now()) / (state.settings.domainCooldownSeconds * 100)) * 100} tone="amber" striped h={5} />
                </div>
              )}

              <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-linesoft pt-3 text-center">
                {[
                  { k: 'REQ', v: s.requests }, { k: 'FOUND', v: s.found }, { k: 'BLOCK', v: s.blocked }, { k: 'HTTP', v: s.last_http ?? '—' },
                ].map((m) => (
                  <div key={m.k}>
                    <div className={`font-display text-[13px] font-bold tabular ${m.k === 'BLOCK' && Number(m.v) > 0 ? 'text-red-300' : m.k === 'FOUND' ? 'text-emerald-300' : 'text-ink'}`}>{m.v}</div>
                    <div className="font-mono text-[8px] font-semibold tracking-wider text-faint">{m.k}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <Card className="mt-4" title="Compliance Contract" action={<ShieldCheck size={14} className="text-emerald-300" />}>
        <div className="grid grid-cols-1 gap-2 text-[11.5px] font-semibold text-muted md:grid-cols-2">
          {[
            ['No CAPTCHA solving, ever', 'A challenge ends the source run — partial data is kept.'],
            ['No login automation', 'Facebook / Instagram / LinkedIn stop at auth walls.'],
            ['Rate limits honored', 'Retry-After respected; per-domain cooldown + backoff + jitter.'],
            ['robots.txt respected', 'Disallowed paths are skipped politely during enrichment.'],
            ['No identity rotation', 'Never rotate proxies/IDs to defeat anti-abuse controls.'],
            ['Public data only', 'No private profiles, no hidden personal data extraction.'],
          ].map(([t, d]) => (
            <div key={t} className="flex gap-2.5 rounded-md border border-linesoft bg-panel2/50 p-3 transition-colors hover:border-emerald-400/30">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-300" />
              <p><span className="font-bold text-ink">{t}.</span> {d}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function JobsPage() {
  const { state, dispatch } = useStore();
  const [open, setOpen] = useState<string | null>(state.jobs[0]?.id ?? null);

  return (
    <div>
      <PageHead title="Jobs" kicker="orchestration · resume from checkpoint · honest partial stops">
        <Btn onClick={() => dispatch({ type: 'RETRY_FAILED' })} disabled={!state.retry.some((r) => r.status !== 'Resolved')}>
          <RotateCcw size={13} /> Retry Failed
        </Btn>
      </PageHead>

      <div className="space-y-3">
        {state.jobs.map((j) => {
          const expanded = open === j.id;
          const active = ['Running', 'Paused', 'Queued'].includes(j.status);
          return (
            <div key={j.id} className={`anim-rise overflow-hidden rounded-lg border transition-colors ${active ? 'border-amber/40' : 'border-line'} bg-panel/90`}>
              <button className="focusable flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-panel2/50" onClick={() => setOpen(expanded ? null : j.id)}>
                <Briefcase size={15} className={active ? 'text-amber-300' : 'text-faint'} />
                <div className="min-w-[150px]">
                  <p className="font-display text-[13.5px] font-bold text-ink">{j.id}</p>
                  <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-faint">{j.category} · {j.location}</p>
                </div>
                <JobChip s={j.status} />
                <div className="flex min-w-[180px] flex-1 items-center gap-3">
                  <Progress value={j.progress} tone={j.status === 'Partial' ? 'orange' : j.status === 'Completed' ? 'green' : 'amber'} striped={j.status === 'Running'} />
                  <span className="font-display text-xs font-bold tabular text-muted">{j.progress}%</span>
                </div>
                <div className="flex items-center gap-4 font-mono text-[10px] font-semibold tabular text-muted">
                  <span>uniq <b className="text-ink">{j.unique_found}</b>/{j.target}</span>
                  <span>raw {j.raw_found}</span>
                  <span className="text-orange-300">dup −{j.duplicates_removed}</span>
                </div>
                <div className="ml-auto flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {j.status === 'Running' && <Btn size="sm" onClick={() => dispatch({ type: 'STOP_JOB', id: j.id })}><Square size={10} /> Stop</Btn>}
                  {j.status === 'Paused' && <Btn size="sm" variant="success" onClick={() => dispatch({ type: 'RESUME_JOB', id: j.id })}><Play size={10} /> Resume</Btn>}
                  {j.status === 'Stopped' && <Btn size="sm" variant="success" onClick={() => dispatch({ type: 'RESUME_JOB', id: j.id })}><Play size={10} /> Resume Job</Btn>}
                </div>
              </button>

              {expanded && (
                <div className="anim-rise grid grid-cols-1 gap-4 border-t border-linesoft px-4 py-4 md:grid-cols-3">
                  <div>
                    <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">Counters</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        ['Raw found', j.raw_found, 'text-cyan-300'], ['Unique', j.unique_found, 'text-amber-300'],
                        ['Duplicates removed', j.duplicates_removed, 'text-orange-300'], ['Phones', j.phones_found, 'text-teal-300'],
                        ['Emails', j.emails_found, 'text-blue-300'], ['Websites', j.websites_found, 'text-cyan-300'],
                        ['Social profiles', j.social_profiles_found, 'text-violet-300'], ['Verified', j.verified_found, 'text-emerald-300'],
                      ].map(([k, v, c]) => (
                        <div key={k as string} className="rounded-md border border-linesoft bg-panel2/50 px-2.5 py-1.5">
                          <div className={`font-display text-sm font-bold tabular ${c}`}>{(v as number).toLocaleString('en-IN')}</div>
                          <div className="font-mono text-[8px] font-semibold uppercase tracking-wider text-faint">{k}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">Source adapters</p>
                    <div className="space-y-1.5">
                      {(j.sources.length ? j.sources : []).map((sp) => (
                        <div key={sp.key} className="flex items-center justify-between rounded-md border border-linesoft bg-panel2/50 px-2.5 py-1.5">
                          <span className="text-[11px] font-bold text-ink">{sp.name}</span>
                          <span className="flex items-center gap-2 font-mono text-[9.5px] tabular text-muted">
                            {sp.requests}r/{sp.found}f
                            <Chip tone={sp.status === 'Done' ? 'green' : sp.status === 'Running' ? 'amber' : sp.status === 'Unavailable' ? 'red' : 'slate'}>{sp.status.toUpperCase()}</Chip>
                          </span>
                        </div>
                      ))}
                      {j.sources.length === 0 && <p className="font-mono text-[10px] text-faint">completed before per-source tracking</p>}
                      {j.done_sources.length > 0 && j.sources.length === 0 && (
                        <div className="flex flex-wrap gap-1">
                          {j.done_sources.map((d) => <Chip key={d} tone="slate">{d}</Chip>)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">Timeline & queries</p>
                    <div className="space-y-1.5 text-[11px] font-semibold text-muted">
                      <p className="flex items-center gap-1.5"><Clock size={10} className="text-faint" /> created {fmtDateTime(j.created_at)}</p>
                      {j.started_at && <p className="flex items-center gap-1.5"><Play size={10} className="text-emerald-300" /> started {fmtDateTime(j.started_at)}</p>}
                      {j.completed_at && <p className="flex items-center gap-1.5"><Square size={9} className="text-faint" /> ended {fmtDateTime(j.completed_at)}</p>}
                      <p className="flex items-center gap-1.5"><Search size={10} className="text-cyan-300" /> {j.done_queries.length} queries done · {j.queries.length} pending</p>
                      {j.last_error && (
                        <p className="flex items-start gap-1.5 rounded-md border border-amber-400/25 bg-amber-400/8 p-2 text-amber-200">
                          <AlertTriangle size={11} className="mt-0.5 shrink-0" /> {j.last_error}
                        </p>
                      )}
                    </div>
                    {j.done_queries.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {j.done_queries.slice(-5).map((qq) => (
                          <span key={qq} className="rounded-[4px] border border-linesoft bg-panel2 px-1.5 py-0.5 font-mono text-[9px] text-muted">{qq}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-faint">
        <Clock size={12} /> Paused / stopped jobs keep completed queries, collected leads and adapter state — resume picks up exactly where it left off. Last activity {timeAgo(state.logs[0]?.ts ?? new Date().toISOString())}.
      </p>
    </div>
  );
}
