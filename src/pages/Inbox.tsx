import { useMemo, useState } from 'react';
import { CheckCheck, Inbox as InboxIcon, Send, Sparkles, Wand2 } from 'lucide-react';
import { useStore } from '../lib/store';
import { Btn, Card, Chip, EmptyState, IntentChip, PageHead, inp, L } from '../components/ui';
import { suggestedReplyFor, timeAgo } from '../lib/engine';
import type { Intent } from '../lib/types';

const INTENTS: (Intent | 'All')[] = ['All', 'Interested', 'Call Me', 'Meeting Request', 'Need More Info', 'Not Interested', 'Already Have Provider', 'Out of Office', 'Wrong Contact', 'Unsubscribe', 'Unknown'];

export default function InboxPage() {
  const { state, dispatch, toast } = useStore();
  const [tab, setTab] = useState<'pending' | 'processed' | 'all'>('pending');
  const [fIntent, setFIntent] = useState<Intent | 'All'>('All');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const vars = { sender: state.settings.sender, company: state.settings.company, service: state.settings.service };

  const list = useMemo(() => {
    let l = [...state.replies].sort((a, b) => b.received_at.localeCompare(a.received_at));
    if (tab === 'pending') l = l.filter((r) => !r.processed);
    if (tab === 'processed') l = l.filter((r) => r.processed);
    if (fIntent !== 'All') l = l.filter((r) => r.intent === fIntent);
    return l;
  }, [state.replies, tab, fIntent]);

  const pending = state.replies.filter((r) => !r.processed).length;
  const intentCounts = useMemo(() => {
    const m = new Map<Intent, number>();
    for (const r of state.replies) m.set(r.intent, (m.get(r.intent) ?? 0) + 1);
    return m;
  }, [state.replies]);

  const leadOf = (id: string) => state.leads.find((l) => l.id === id);

  return (
    <div>
      <PageHead title="Inbox — Reply Intelligence" sub="Every reply is classified by the rule-based engine · recommended actions update CRM, tasks and follow-ups">
        <Chip tone={pending > 0 ? 'red' : 'green'}>{pending} unprocessed</Chip>
      </PageHead>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-line">
          {(['pending', 'processed', 'all'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`focusable px-3.5 py-1.5 text-xs font-bold capitalize transition-colors ${tab === t ? 'bg-amber text-[#1a1200]' : 'bg-panel2 text-muted hover:text-ink'}`}
            >
              {t}{t === 'pending' && pending > 0 ? ` · ${pending}` : ''}
            </button>
          ))}
        </div>
        <select className={`${inp} w-auto`} value={fIntent} onChange={(e) => setFIntent(e.target.value as Intent | 'All')}>
          {INTENTS.map((i) => <option key={i}>{i}</option>)}
        </select>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {[...intentCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([i, n]) => (
            <button key={i} onClick={() => setFIntent(i)} className="focusable rounded-full transition-transform hover:scale-105">
              <IntentChip i={i} /> <span className="ml-1 text-[10px] font-bold text-faint">{n}</span>
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<InboxIcon size={20} />}
          title={tab === 'pending' ? 'Inbox zero — nothing waiting' : 'No replies in this view'}
          sub="Replies arrive automatically while campaigns run. The classifier labels intent and suggests the next action."
        />
      ) : (
        <div className="space-y-3">
          {list.map((r) => {
            const lead = leadOf(r.lead_id);
            const camp = state.campaigns.find((c) => c.id === r.campaign_id);
            const draft = drafts[r.id] ?? (lead ? suggestedReplyFor(r.intent, lead, vars) : '');
            const actionable = !['Not Interested', 'Already Have Provider', 'Unsubscribe', 'Wrong Contact'].includes(r.intent);
            return (
              <Card key={r.id} className={`anim-rise ${r.processed ? '' : 'border-amber/40'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-ink">{lead?.business_name ?? r.sender}</span>
                      <IntentChip i={r.intent} conf={r.confidence} />
                      {r.processed ? (
                        <Chip tone="green"><CheckCheck size={10} /> {r.auto ? 'auto-processed by rules' : 'processed'}</Chip>
                      ) : (
                        <Chip tone="amber">needs action</Chip>
                      )}
                      {lead?.do_not_contact && <Chip tone="red">DNC</Chip>}
                    </div>
                    <p className="mt-0.5 text-[10px] font-semibold text-faint">
                      {r.sender} · {camp?.name ?? 'manual outreach'} · {timeAgo(r.received_at)}
                    </p>
                  </div>
                  {!r.processed && (
                    <Btn size="sm" variant="primary" onClick={() => dispatch({ type: 'APPLY_REPLY', replyId: r.id })}>
                      <Wand2 size={12} /> Apply: {r.action}
                    </Btn>
                  )}
                </div>

                <blockquote className="mt-3 rounded-lg border border-linesoft bg-panel2/60 px-3.5 py-2.5 text-[13px] font-medium italic leading-relaxed text-ink">
                  "{r.text}"
                </blockquote>

                <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-cyan-300">
                  <Sparkles size={11} /> Recommended: {r.action}
                </p>

                {actionable && lead && !lead.do_not_contact && (
                  <div className="mt-3 rounded-lg border border-dashed border-line p-3">
                    <L label="Suggested Response" hint="editable · never auto-sent">
                      <textarea className={`${inp} min-h-[74px] text-xs leading-relaxed`} value={draft} onChange={(e) => setDrafts({ ...drafts, [r.id]: e.target.value })} />
                    </L>
                    <div className="mt-2 flex items-center justify-between">
                      <p className="text-[10px] font-semibold text-faint">Drafted from intent + lead context · sent only when you approve</p>
                      <Btn
                        size="sm" variant="success"
                        onClick={() => {
                          dispatch({ type: 'SEND_MANUAL', leadId: lead.id, channel: lead.email ? 'Email' : 'WhatsApp', subject: `Re: ${lead.business_name}`, body: draft });
                          toast('success', `Response sent to ${lead.business_name}`);
                        }}
                      >
                        <Send size={12} /> Send Response
                      </Btn>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
