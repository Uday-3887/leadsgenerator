import { useMemo } from 'react';
import {
  CheckCircle2, Clock, Inbox, Mail, PhoneCall, Target, TrendingUp, Users2, Zap,
} from 'lucide-react';
import { useStore } from '../lib/store';
import { Avatar, Card, Chip, HBars, Donut, Bars, Progress, SOLID, useCountUp } from '../components/ui';
import { STATUS_TONE, type CrmStatus } from '../lib/types';
import { fmtDateTime, safePct, timeAgo } from '../lib/engine';

const Stat = ({ label, value, sub, icon, tone = 'amber', delay = 0 }: {
  label: string; value: number; sub?: string; icon: React.ReactNode; tone?: string; delay?: number;
}) => {
  const v = useCountUp(value);
  return (
    <div
      className="anim-rise group rounded-xl border border-line bg-panel/90 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber/40"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between">
        <span className="text-[11px] font-bold uppercase tracking-[0.09em] text-faint">{label}</span>
        <span className="text-muted transition-colors group-hover:text-amber" style={{ color: `${SOLID[tone]}88` }}>{icon}</span>
      </div>
      <div className="mt-2 font-display text-[26px] font-bold leading-none tabular text-ink">{v.toLocaleString('en-IN')}</div>
      {sub && <div className="mt-1.5 text-[11px] font-semibold" style={{ color: SOLID[tone] }}>{sub}</div>}
    </div>
  );
};

export default function Dashboard() {
  const { state, dispatch } = useStore();
  const { leads, messages, replies, followups, campaigns, activities, tasks } = state;

  const now = Date.now();
  const stats = useMemo(() => {
    const count = (s: CrmStatus) => leads.filter((l) => l.crm_status === s).length;
    const due = followups.filter((f) => f.status === 'Pending' && new Date(f.due_at).getTime() <= now);
    const sent = messages.length;
    const rep = replies.length;
    const interested = count('Interested') + count('Meeting Scheduled');
    const won = count('Won');
    const qualified = count('Qualified');
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(now - (13 - i) * 86400000);
      const key = d.toISOString().slice(0, 10);
      return { label: d.toLocaleDateString('en-IN', { day: 'numeric' }), value: leads.filter((l) => l.created_at.slice(0, 10) === key).length };
    });
    const byCat = Object.entries(
      leads.reduce<Record<string, number>>((m, l) => ((m[l.category] = (m[l.category] ?? 0) + 1), m), {}),
    ).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label: label.split(' ')[0], value }));
    const statusParts = (Object.keys(STATUS_TONE) as CrmStatus[])
      .map((s) => ({ label: s, value: count(s), color: SOLID[STATUS_TONE[s]] }))
      .filter((p) => p.value > 0);
    const meetings = count('Meeting Scheduled');
    return {
      total: leads.length, newC: count('New'), qualified, interested, due, sent, rep, won,
      days, byCat, statusParts, meetings,
      replyRate: safePct(rep, sent), interestedRate: safePct(interested, rep), convRate: safePct(won, qualified + won),
    };
  }, [leads, messages, replies, followups, now]);

  const dueList = followups
    .filter((f) => f.status === 'Pending' && new Date(f.due_at).getTime() <= now)
    .slice(0, 5);
  const openTasks = tasks.filter((t) => t.status === 'Open').slice(0, 4);
  const activeCamps = campaigns.filter((c) => c.status === 'Active');
  const feed = [...activities].sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 9);
  const leadName = (id: string) => leads.find((l) => l.id === id)?.business_name ?? 'Lead';

  return (
    <div>
      {/* stat grid */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total Leads" value={stats.total} sub={`${stats.newC} new in CRM`} icon={<Users2 size={16} />} tone="cyan" delay={0} />
        <Stat label="Qualified" value={stats.qualified} sub="score ≥ 75 pipeline" icon={<Target size={16} />} tone="amber" delay={40} />
        <Stat label="Interested" value={stats.interested} sub={`${stats.meetings} meetings scheduled`} icon={<TrendingUp size={16} />} tone="green" delay={80} />
        <Stat label="Follow-ups Due" value={stats.due.length} sub={stats.due.length ? 'needs attention now' : 'all clear'} icon={<Clock size={16} />} tone="red" delay={120} />
        <Stat label="Messages Sent" value={stats.sent} sub="email + whatsapp" icon={<Mail size={16} />} tone="blue" delay={160} />
        <Stat label="Replies" value={stats.rep} sub={`${stats.replyRate}% response rate`} icon={<Inbox size={16} />} tone="violet" delay={200} />
        <Stat label="Conversions" value={stats.won} sub={`${stats.convRate}% of qualified`} icon={<CheckCircle2 size={16} />} tone="green" delay={240} />
        <Stat label="Open Tasks" value={openTasks.length} sub="assigned to team" icon={<Zap size={16} />} tone="orange" delay={280} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* left 2/3 */}
        <div className="space-y-4 xl:col-span-2">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card title="Leads by Status" action={<Chip tone="slate">{leads.length} total</Chip>}>
              <div className="flex items-center gap-5">
                <Donut parts={stats.statusParts} centerLabel="Leads" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  {stats.statusParts.slice(0, 7).map((p) => (
                    <div key={p.label} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex min-w-0 items-center gap-1.5 font-semibold text-muted">
                        <span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: p.color }} />
                        <span className="truncate">{p.label}</span>
                      </span>
                      <span className="font-display font-bold tabular text-ink">{p.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            <Card title="Outreach Funnel" action={<Chip tone="amber">{stats.replyRate}% reply rate</Chip>}>
              <HBars
                color="#FFB224"
                items={[
                  { label: 'Messages Sent', value: stats.sent },
                  { label: 'Replies Received', value: stats.rep, sub: `${stats.replyRate}%` },
                  { label: 'Interested Leads', value: stats.interested, sub: `${stats.interestedRate}%` },
                  { label: 'Meetings', value: stats.meetings },
                  { label: 'Won Deals', value: stats.won, sub: `${stats.convRate}%` },
                ]}
              />
            </Card>
          </div>

          <Card title="Leads Added — Last 14 Days" action={<Chip tone="cyan">acquisition trend</Chip>}>
            <Bars data={stats.days} color="#4CC9F0" h={110} />
          </Card>

          <Card title="Leads by Category" action={<Chip tone="violet">top segments</Chip>}>
            <Bars data={stats.byCat} color="#A78BFA" h={100} />
          </Card>
        </div>

        {/* right rail */}
        <div className="space-y-4">
          <Card
            title="Follow-ups Due Now"
            action={dueList.length ? <Chip tone="red">{dueList.length} waiting</Chip> : <Chip tone="green">clear</Chip>}
          >
            {dueList.length === 0 ? (
              <p className="py-6 text-center text-xs text-faint">No overdue follow-ups. The scheduler is keeping pace.</p>
            ) : (
              <div className="space-y-2">
                {dueList.map((f) => {
                  const lead = leads.find((l) => l.id === f.lead_id);
                  const overdue = new Date(f.due_at).getTime() < now - 10 * 60000;
                  return (
                    <div key={f.id} className="flex items-center justify-between gap-2 rounded-lg border border-linesoft bg-panel2/60 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">{lead?.business_name ?? 'Lead'}</p>
                        <p className="text-[10px] font-semibold text-faint">Stage {f.stage} · {f.channel} · <span className={overdue ? 'text-red-300' : 'text-amber-300'}>{overdue ? 'overdue' : 'due'}</span></p>
                      </div>
                      <button
                        onClick={() => dispatch({ type: 'SEND_FOLLOWUP_NOW', id: f.id })}
                        className="focusable shrink-0 rounded-md border border-amber/40 bg-amber/10 px-2 py-1 text-[10px] font-bold text-amber-300 transition-colors hover:bg-amber/20"
                      >
                        Send now
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Active Campaigns">
            {activeCamps.length === 0 ? (
              <p className="py-6 text-center text-xs text-faint">No active campaigns. Start one from the Campaigns page.</p>
            ) : (
              <div className="space-y-3">
                {activeCamps.map((c) => {
                  const rate = safePct(c.replies, c.sent);
                  return (
                    <div key={c.id}>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="truncate font-bold text-ink">{c.name}</span>
                        <span className="font-semibold tabular text-muted">{c.sent} sent · {rate}% resp</span>
                      </div>
                      <Progress value={(c.sent / Math.max(1, c.daily_limit * 5)) * 100} tone="amber" striped />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Live Activity" action={<span className="dot-live h-2 w-2 rounded-full bg-emerald-400" />}>
            <div className="max-h-[340px] space-y-0.5 overflow-y-auto pr-1">
              {feed.map((a) => (
                <div key={a.id} className="flex gap-2.5 border-b border-linesoft/60 py-2 last:border-0">
                  <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${a.type === 'reply' ? 'bg-emerald-400' : a.type === 'message' || a.type === 'followup' ? 'bg-amber' : a.type === 'status' ? 'bg-cyan-400' : 'bg-slate-500'}`} />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-ink">{a.text}</p>
                    <p className="text-[10px] font-semibold text-faint">{leadName(a.lead_id)} · {timeAgo(a.ts)}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Team Load">
            <div className="space-y-2">
              {state.users.filter((u) => u.role === 'Sales').map((u) => {
                const assigned = leads.filter((l) => l.assigned_to === u.id && !['Won', 'Lost', 'Invalid', 'Not Interested'].includes(l.crm_status)).length;
                return (
                  <div key={u.id} className="flex items-center gap-2.5">
                    <Avatar name={u.name} color={u.color} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between">
                        <span className="truncate text-xs font-bold text-ink">{u.name}</span>
                        <span className="font-display text-xs font-bold tabular text-muted">{assigned}</span>
                      </div>
                      <Progress value={(assigned / Math.max(1, leads.length / 3)) * 100} tone="cyan" />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      <p className="mt-5 flex items-center gap-2 text-[11px] font-semibold text-faint">
        <PhoneCall size={12} /> Last sync {fmtDateTime(new Date(now).toISOString())} · engine tick 1.5s · all demo intervals compressed for live preview
      </p>
    </div>
  );
}
