import { useMemo, useState, type DragEvent } from 'react';
import { CalendarClock, Mail, MapPin, Phone } from 'lucide-react';
import { useMe, useStore } from '../lib/store';
import { Avatar, Chip, PageHead, SOLID } from '../components/ui';
import { PIPELINE_COLUMNS, STATUS_TONE, type CrmStatus, type Lead } from '../lib/types';
import { fmtDateTime, timeAgo } from '../lib/engine';

const scoreColor = (s: number) => (s >= 90 ? '#FF6B6B' : s >= 75 ? '#FFB224' : s >= 55 ? '#5B9BFF' : '#64789E');

export default function Pipeline() {
  const { state, dispatch, toast } = useStore();
  const me = useMe();
  const [over, setOver] = useState<CrmStatus | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  const leads = useMemo(() => {
    const list = me.role === 'Admin' ? state.leads : state.leads.filter((l) => l.assigned_to === me.id);
    return list.filter((l) => !['Not Interested', 'Invalid'].includes(l.crm_status));
  }, [state.leads, me]);

  const byCol = useMemo(() => {
    const m = new Map<CrmStatus, Lead[]>();
    for (const c of PIPELINE_COLUMNS) m.set(c, []);
    for (const l of leads) m.get(l.crm_status)?.push(l);
    for (const [, arr] of m) arr.sort((a, b) => b.lead_score - a.lead_score);
    return m;
  }, [leads]);

  const onDrop = (e: DragEvent, status: CrmStatus) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/plain');
    const lead = state.leads.find((l) => l.id === id);
    setDragging(null);
    if (!lead || lead.crm_status === status) return;
    dispatch({ type: 'SET_STATUS', leadId: id, status });
    toast('success', `${lead.business_name} → ${status}`);
  };

  const userName = (id: string | null) => state.users.find((u) => u.id === id);

  return (
    <div>
      <PageHead title="CRM Pipeline" sub={`${leads.length} open leads · drag cards between stages — status, audit log and follow-up rules update automatically`}>
        <Chip tone="amber">{state.leads.filter((l) => l.crm_status === 'Won').length} won</Chip>
        <Chip tone="red">{state.leads.filter((l) => l.crm_status === 'Lost').length} lost</Chip>
      </PageHead>

      <div className="-mx-1 overflow-x-auto pb-3">
        <div className="flex min-w-max gap-3 px-1">
          {PIPELINE_COLUMNS.map((col) => {
            const cards = byCol.get(col) ?? [];
            const value = cards.reduce((s, l) => s + l.lead_score, 0);
            return (
              <div
                key={col}
                onDragOver={(e) => { e.preventDefault(); setOver(col); }}
                onDragLeave={() => setOver((o) => (o === col ? null : o))}
                onDrop={(e) => onDrop(e, col)}
                className={`flex w-[248px] shrink-0 flex-col rounded-xl border transition-colors duration-150 ${over === col ? 'border-amber/60 bg-amber/5' : 'border-line bg-panel/60'}`}
              >
                <div className="rounded-t-xl border-b border-linesoft px-3 py-2.5" style={{ boxShadow: `inset 0 2px 0 ${SOLID[STATUS_TONE[col]]}` }}>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[12px] font-bold text-ink">{col}</span>
                    <span className="rounded-md bg-panel2 px-1.5 py-0.5 font-display text-[10px] font-bold tabular text-muted">{cards.length}</span>
                  </div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-faint">Σ score {value}</p>
                </div>
                <div className="flex min-h-[140px] flex-1 flex-col gap-2 overflow-y-auto p-2" style={{ maxHeight: 'calc(100vh - 250px)' }}>
                  {cards.length === 0 && (
                    <div className={`flex flex-1 items-center justify-center rounded-lg border border-dashed text-[10px] font-bold uppercase tracking-wider ${over === col ? 'border-amber/50 text-amber-300' : 'border-linesoft text-faint/60'}`}>
                      drop here
                    </div>
                  )}
                  {cards.slice(0, 30).map((l) => {
                    const u = userName(l.assigned_to);
                    return (
                      <article
                        key={l.id}
                        draggable
                        onDragStart={(e) => { e.dataTransfer.setData('text/plain', l.id); setDragging(l.id); e.dataTransfer.effectAllowed = 'move'; }}
                        onDragEnd={() => setDragging(null)}
                        className={`group cursor-grab rounded-lg border border-line bg-panel2/80 p-2.5 transition-all duration-150 hover:-translate-y-0.5 hover:border-amber/50 hover:shadow-lg active:cursor-grabbing ${dragging === l.id ? 'opacity-40' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="min-w-0 truncate text-[12px] font-bold text-ink">{l.business_name}</h4>
                          <span className="shrink-0 rounded-md px-1.5 py-0.5 font-display text-[11px] font-bold tabular" style={{ background: `${scoreColor(l.lead_score)}1f`, color: scoreColor(l.lead_score) }}>
                            {l.lead_score}
                          </span>
                        </div>
                        <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-semibold text-faint">
                          <MapPin size={9} /> {l.city} · {l.category.split(' ')[0]}
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-muted">
                            {l.phone && <Phone size={10} className="text-cyan-400" />}
                            {l.email && <Mail size={10} className="text-amber-300" />}
                            <span className="text-[9px] font-semibold text-faint">{l.messages_sent_count} msg</span>
                          </div>
                          {u && <Avatar name={u.name} color={u.color} size={20} />}
                        </div>
                        {l.next_followup_at && (
                          <p className="mt-1.5 flex items-center gap-1 text-[9px] font-bold text-amber-300/90">
                            <CalendarClock size={9} /> follow-up {timeAgo(l.next_followup_at).replace(' ago', '')} · {fmtDateTime(l.next_followup_at)}
                          </p>
                        )}
                        <p className="mt-1 text-[9px] font-semibold text-faint">last contact {l.last_contacted_at ? timeAgo(l.last_contacted_at) : 'never'}</p>
                      </article>
                    );
                  })}
                  {cards.length > 30 && <p className="text-center text-[10px] font-bold text-faint">+{cards.length - 30} more</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
