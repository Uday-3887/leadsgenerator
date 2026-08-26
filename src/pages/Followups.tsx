import { useMemo } from 'react';
import { Ban, CalendarClock, CheckCircle2, Send } from 'lucide-react';
import { useStore } from '../lib/store';
import { Btn, Card, Chip, EmptyState, PageHead } from '../components/ui';
import { fmtDateTime } from '../lib/engine';
import type { FollowUp } from '../lib/types';

export default function Followups() {
  const { state, dispatch } = useStore();
  const now = Date.now();

  const groups = useMemo(() => {
    const pending = state.followups.filter((f) => f.status === 'Pending');
    const overdue = pending.filter((f) => new Date(f.due_at).getTime() < now - 5 * 60000);
    const today = pending.filter((f) => { const t = new Date(f.due_at).getTime(); return t >= now - 5 * 60000 && t <= now + 24 * 3600000; });
    const upcoming = pending.filter((f) => new Date(f.due_at).getTime() > now + 24 * 3600000);
    const closed = state.followups.filter((f) => f.status !== 'Pending').slice(0, 12);
    return { overdue, today, upcoming, closed };
  }, [state.followups, now]);

  const leadOf = (id: string) => state.leads.find((l) => l.id === id);

  const Row = ({ f, kind }: { f: FollowUp; kind: 'overdue' | 'today' | 'upcoming' | 'closed' }) => {
    const lead = leadOf(f.lead_id);
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-linesoft bg-panel2/50 px-3.5 py-2.5 transition-colors hover:border-line">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`h-2 w-2 shrink-0 rounded-full ${kind === 'overdue' ? 'dot-live bg-red-400' : kind === 'today' ? 'bg-amber' : kind === 'upcoming' ? 'bg-cyan-400' : 'bg-slate-500'}`} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">{lead?.business_name ?? 'Lead'} <span className="text-[10px] font-semibold text-faint">· {lead?.city}</span></p>
            <p className="text-[10px] font-semibold text-faint">
              Stage {f.stage}/{state.settings.maxFollowups} · {f.channel} · due {fmtDateTime(f.due_at)}
              {f.note && <span className="text-muted"> · {f.note}</span>}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {kind === 'overdue' && <Chip tone="red">overdue</Chip>}
          {kind === 'today' && <Chip tone="amber">due today</Chip>}
          {kind === 'upcoming' && <Chip tone="cyan">scheduled</Chip>}
          {kind === 'closed' && <Chip tone={f.status === 'Done' ? 'green' : 'slate'}>{f.status}</Chip>}
          {f.status === 'Pending' && (
            <>
              <Btn size="sm" variant="primary" onClick={() => dispatch({ type: 'SEND_FOLLOWUP_NOW', id: f.id })}><Send size={12} /> Send now</Btn>
              <Btn size="sm" variant="danger" onClick={() => dispatch({ type: 'CANCEL_FOLLOWUP', id: f.id })}><Ban size={12} /></Btn>
            </>
          )}
        </div>
      </div>
    );
  };

  const sections: { title: string; list: FollowUp[]; kind: 'overdue' | 'today' | 'upcoming' | 'closed'; tone: string }[] = [
    { title: 'Overdue', list: groups.overdue, kind: 'overdue', tone: 'red' },
    { title: 'Due in next 24h', list: groups.today, kind: 'today', tone: 'amber' },
    { title: 'Upcoming', list: groups.upcoming, kind: 'upcoming', tone: 'cyan' },
    { title: 'Recently closed', list: groups.closed, kind: 'closed', tone: 'slate' },
  ];

  return (
    <div>
      <PageHead title="Follow-ups" sub={`Scheduler checks every engine tick · chain intervals ${state.settings.followupIntervalMin.join('m → ')}m · max ${state.settings.maxFollowups} per lead`}>
        <Chip tone="red">{groups.overdue.length} overdue</Chip>
        <Chip tone="amber">{groups.today.length} today</Chip>
        <Chip tone="green">{state.followups.filter((f) => f.status === 'Done').length} sent</Chip>
      </PageHead>

      {state.followups.length === 0 ? (
        <EmptyState icon={<CalendarClock size={20} />} title="No follow-ups yet" sub="Follow-ups are scheduled automatically when a campaign sends its first message." />
      ) : (
        <div className="space-y-4">
          {sections.map((s) => (
            <Card key={s.title} title={s.title} action={<Chip tone={s.tone}>{s.list.length}</Chip>} pad={false}>
              {s.list.length === 0 ? (
                <p className="px-4 py-5 text-center text-[11px] font-semibold text-faint">
                  {s.kind === 'overdue' ? 'Nothing overdue — scheduler is on time.' : s.kind === 'closed' ? 'No closed follow-ups yet.' : 'Empty for now.'}
                </p>
              ) : (
                <div className="space-y-1.5 p-3">
                  {s.list.map((f) => <Row key={f.id} f={f} kind={s.kind} />)}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <p className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-faint">
        <CheckCircle2 size={12} className="text-emerald-300" />
        Auto-cancellation guards: reply received · Interested / Won / Lost / Not Interested · unsubscribe · contact limit reached.
      </p>
    </div>
  );
}
