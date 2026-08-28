import { useMemo } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Globe2, Mail, MapPin, Phone, ShieldCheck, Sparkles, Users2 } from 'lucide-react';
import { useStore } from '../lib/store';
import { Bars, Card, Chip, Donut, HealthChip, HBars, Progress, SOLID, useCountUp } from '../components/ui';
import { hasSocial, normalizeEmail, normalizePhone, normalizeUrl, safePct, timeAgo } from '../lib/engine';

const Stat = ({ label, value, icon, tone = 'amber', delay = 0, note }: {
  label: string; value: number; icon: React.ReactNode; tone?: string; delay?: number; note?: string;
}) => {
  const v = useCountUp(value);
  return (
    <div className="anim-rise group relative overflow-hidden rounded-lg border border-line bg-panel/90 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber/40" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">{label}</span>
        <span style={{ color: SOLID[tone] }}>{icon}</span>
      </div>
      <div className="mt-1.5 font-display text-[26px] font-bold leading-none tabular text-ink">{v.toLocaleString('en-IN')}</div>
      {note && <div className="mt-1 text-[10px] font-semibold" style={{ color: SOLID[tone] }}>{note}</div>}
      <div className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full opacity-[0.07] transition-opacity group-hover:opacity-[0.14]" style={{ background: SOLID[tone] }} />
    </div>
  );
};

export default function Dashboard() {
  const { state } = useStore();
  const { leads, jobs, sources, retry, logs } = state;

  const stats = useMemo(() => {
    const raw = jobs.reduce((s, j) => s + j.raw_found, 0);
    const dups = jobs.reduce((s, j) => s + j.duplicates_removed, 0);
    const verified = leads.filter((l) => l.verification_status === 'Verified').length;
    const phones = leads.filter((l) => normalizePhone(l.phone)).length;
    const emails = leads.filter((l) => normalizeEmail(l.email)).length;
    const websites = leads.filter((l) => normalizeUrl(l.website)).length;
    const socials = leads.filter(hasSocial).length;
    const excellent = leads.filter((l) => l.lead_score >= 90).length;
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * 86400000);
      const key = d.toISOString().slice(0, 10);
      return { label: d.toLocaleDateString('en-IN', { day: 'numeric' }), value: leads.filter((l) => l.created_at.slice(0, 10) === key).length };
    });
    const bySource = Object.entries(
      leads.reduce<Record<string, number>>((m, l) => ((m[l.source_name] = (m[l.source_name] ?? 0) + 1), m), {}),
    ).sort((a, b) => b[1] - a[1]);
    const bands = [
      { label: 'Excellent 90+', value: leads.filter((l) => l.lead_score >= 90).length, color: SOLID.green },
      { label: 'Good 75–89', value: leads.filter((l) => l.lead_score >= 75 && l.lead_score < 90).length, color: SOLID.amber },
      { label: 'Medium 55–74', value: leads.filter((l) => l.lead_score >= 55 && l.lead_score < 75).length, color: SOLID.cyan },
      { label: 'Incomplete <55', value: leads.filter((l) => l.lead_score < 55).length, color: SOLID.slate },
    ];
    return { raw, dups, verified, phones, emails, websites, socials, excellent, days, bySource, bands };
  }, [leads, jobs]);

  const activeJob = jobs.find((j) => j.status === 'Running' || j.status === 'Paused' || j.status === 'Queued');
  const openRetries = retry.filter((r) => r.status === 'Waiting').length;
  const deadRetries = retry.filter((r) => r.status === 'Dead').length;

  const stages = [
    { label: 'Queries', value: jobs.reduce((s, j) => s + j.done_queries.length, 0), tone: SOLID.cyan },
    { label: 'Raw', value: stats.raw, tone: SOLID.blue },
    { label: 'Unique', value: leads.length, tone: SOLID.amber },
    { label: 'Verified', value: stats.verified, tone: SOLID.green },
    { label: 'Excellent', value: stats.excellent, tone: SOLID.red },
  ];

  return (
    <div>
      {/* signature opener: live collection pipeline */}
      <Card
        className="mb-4 overflow-hidden"
        title="Collection Pipeline"
        action={
          activeJob ? (
            <Chip tone={activeJob.status === 'Running' ? 'amber' : 'cyan'}>
              {activeJob.status === 'Running' && <span className="dot-warn h-1.5 w-1.5 rounded-full bg-amber-300" />}
              {activeJob.id} · {activeJob.status.toUpperCase()}
            </Chip>
          ) : <Chip tone="slate">idle</Chip>
        }
        pad={false}
      >
        <div className="relative px-4 pb-4 pt-5">
          {activeJob && <div className="sweep-bar absolute inset-x-0 top-0 h-[2px] bg-line" />}
          <div className="flex flex-wrap items-center justify-between gap-y-4">
            {stages.map((s, i) => (
              <div key={s.label} className="flex items-center">
                <div className="flex min-w-[92px] flex-col items-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-md border font-display text-[15px] font-bold tabular transition-transform duration-200 hover:scale-110"
                    style={{ borderColor: `${s.tone}55`, background: `${s.tone}14`, color: s.tone }}>
                    <StageValue v={s.value} />
                  </div>
                  <span className="mt-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-faint">{s.label}</span>
                </div>
                {i < stages.length - 1 && (
                  <svg width="52" height="12" className="mx-1 hidden shrink-0 sm:block">
                    <line x1="2" y1="6" x2="42" y2="6" stroke="#1e3a41" strokeWidth="2" className={activeJob ? 'flow-line' : ''} style={activeJob ? { stroke: SOLID.amber, opacity: 0.6 } : {}} />
                    <path d="M42 2l8 4-8 4z" fill="#1e3a41" />
                  </svg>
                )}
              </div>
            ))}
            <div className="ml-2 hidden min-w-[180px] max-w-[240px] flex-1 md:block">
              {activeJob ? (
                <>
                  <div className="mb-1 flex justify-between font-mono text-[9px] font-semibold uppercase tracking-wider text-faint">
                    <span>target {activeJob.target}</span><span className="tabular text-amber-300">{activeJob.progress}%</span>
                  </div>
                  <Progress value={activeJob.progress} striped={activeJob.status === 'Running'} />
                  <p className="mt-1.5 truncate font-mono text-[10px] text-muted">▸ {activeJob.current_query ?? activeJob.current_source ?? 'warming up…'}</p>
                </>
              ) : (
                <p className="rounded-md border border-dashed border-line px-3 py-2.5 text-center font-mono text-[10px] text-faint">
                  no active job — start one from <span className="text-amber-300">Generate Leads</span>
                </p>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-9">
        <Stat label="Raw Leads" value={stats.raw} icon={<MapPin size={14} />} tone="cyan" delay={0} />
        <Stat label="Unique" value={leads.length} icon={<Users2 size={14} />} tone="amber" delay={30} />
        <Stat label="Dupes Removed" value={stats.dups} icon={<AlertTriangle size={14} />} tone="orange" delay={60} />
        <Stat label="Verified" value={stats.verified} icon={<ShieldCheck size={14} />} tone="green" delay={90} />
        <Stat label="Phones" value={stats.phones} icon={<Phone size={14} />} tone="teal" delay={120} />
        <Stat label="Emails" value={stats.emails} icon={<Mail size={14} />} tone="blue" delay={150} />
        <Stat label="Websites" value={stats.websites} icon={<Globe2 size={14} />} tone="cyan" delay={180} />
        <Stat label="Social Profiles" value={stats.socials} icon={<Sparkles size={14} />} tone="violet" delay={210} />
        <Stat label="Excellent" value={stats.excellent} icon={<CheckCircle2 size={14} />} tone="red" delay={240} note={leads.length ? `${safePct(stats.excellent, leads.length)}% of base` : undefined} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Leads by Source" action={<Chip tone="cyan">{stats.bySource.length} sources</Chip>}>
          <div className="flex items-center gap-4">
            <Donut
              centerLabel="leads"
              parts={stats.bySource.map(([label, value], i) => ({ label, value, color: [SOLID.amber, SOLID.cyan, SOLID.green, SOLID.violet, SOLID.blue, SOLID.orange, SOLID.teal][i % 7] }))}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              {stats.bySource.map(([label, value], i) => (
                <div key={label} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex min-w-0 items-center gap-1.5 font-semibold text-muted">
                    <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: [SOLID.amber, SOLID.cyan, SOLID.green, SOLID.violet, SOLID.blue, SOLID.orange, SOLID.teal][i % 7] }} />
                    <span className="truncate">{label}</span>
                  </span>
                  <span className="font-display font-bold tabular text-ink">{value}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card title="Quality Distribution" action={<Chip tone="amber">0–100 score</Chip>}>
          <div className="flex items-center gap-4">
            <Donut centerLabel="scored" parts={stats.bands} />
            <div className="flex-1"><HBars items={stats.bands.map((b) => ({ label: b.label, value: b.value }))} color={SOLID.amber} /></div>
          </div>
        </Card>

        <Card title="Collection — Last 14 Days">
          <Bars data={stats.days} color={SOLID.cyan} h={118} />
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Source Health" action={<Chip tone={deadRetries + openRetries > 0 ? 'amber' : 'green'}>{openRetries} retrying · {deadRetries} dead</Chip>} pad={false}>
          <div className="divide-y divide-linesoft">
            {sources.map((s) => (
              <div key={s.key} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-panel2/50">
                <HealthChip h={s.status} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-bold text-ink">{s.name}</p>
                  <p className="truncate text-[10px] font-semibold text-faint">
                    {s.status === 'Rate Limited' && s.cooldown_until
                      ? `cooling down · ${Math.max(0, Math.ceil((s.cooldown_until - Date.now()) / 1000))}s left`
                      : s.note}
                  </p>
                </div>
                <div className="text-right font-mono text-[10px] font-semibold tabular text-muted">
                  <p>{s.requests} req · {s.found} found</p>
                  <p className="text-faint">{s.blocked} blocked · last {s.last_http ?? '—'}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Live Engine Feed" action={<span className="dot-live h-2 w-2 rounded-full bg-emerald-400" />} pad={false}>
          <div className="max-h-[330px] overflow-y-auto p-2">
            {logs.slice(0, 14).map((l) => (
              <div key={l.id} className="anim-rise flex gap-2.5 rounded-md px-2 py-1.5 transition-colors hover:bg-panel2/60">
                <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${l.status === 'ERROR' ? 'bg-red-400' : l.status === 'WARN' ? 'bg-amber' : l.status === 'OK' ? 'bg-emerald-400' : 'bg-cyan-400'}`} />
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-ink">{l.text}</p>
                  <p className="font-mono text-[9px] font-medium uppercase tracking-wide text-faint">{l.source}{l.http ? ` · HTTP ${l.http}` : ''} · {timeAgo(l.ts)}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Pipeline Economics" action={<Chip tone="green">funnel</Chip>}>
          <HBars
            color={SOLID.green}
            items={[
              { label: 'Raw listings parsed', value: stats.raw },
              { label: 'Unique leads stored', value: leads.length, sub: `-${stats.dups} dupes` },
              { label: 'Verified contacts', value: stats.verified, sub: `${safePct(stats.verified, leads.length)}%` },
              { label: 'Excellent (90+)', value: stats.excellent, sub: `${safePct(stats.excellent, leads.length)}%` },
            ]}
          />
          <p className="mt-3 flex items-center gap-1.5 text-[10px] font-semibold text-faint">
            <ArrowRight size={10} className="text-amber-300" /> Quality over volume — the engine refuses to fabricate leads to hit a target.
          </p>
        </Card>
      </div>
    </div>
  );
}

function StageValue({ v }: { v: number }) {
  const n = useCountUp(v);
  return <span>{n}</span>;
}
