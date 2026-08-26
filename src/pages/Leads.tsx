import { useMemo, useState } from 'react';
import {
  Ban, CalendarClock, Download, ExternalLink, Globe, Mail, MapPin, MessageSquare, Phone, Plus, Send, Star, X,
} from 'lucide-react';
import { useMe, useStore } from '../lib/store';
import { Avatar, Btn, Card, Chip, EmptyState, KV, Modal, PageHead, Progress, QualityChip, Ring, StatusChip, VerifyChip, inp, L } from '../components/ui';
import { CRM_STATUSES, INTENT_TONE, type Channel, type CrmStatus, type Lead } from '../lib/types';
import {
  EMAIL_TEMPLATE, downloadText, fillTemplate, fmtDateTime, leadsToCSV, stamp, timeAgo, validPhone, normalizePhone,
} from '../lib/engine';

const isNew = (iso: string) => Date.now() - new Date(iso).getTime() < 5000;

export default function Leads() {
  const { state, dispatch, toast } = useStore();
  const me = useMe();
  const [q, setQ] = useState('');
  const [fStatus, setFStatus] = useState('All');
  const [fQuality, setFQuality] = useState('All');
  const [fCity, setFCity] = useState('All');
  const [fVerify, setFVerify] = useState('All');
  const [fAssign, setFAssign] = useState('All');
  const [minScore, setMinScore] = useState('');
  const [sort, setSort] = useState('recent');
  const [openId, setOpenId] = useState<string | null>(null);

  const cities = useMemo(() => Array.from(new Set(state.leads.map((l) => l.city))).sort(), [state.leads]);

  const filtered = useMemo(() => {
    let list = state.leads;
    if (me.role !== 'Admin') list = list.filter((l) => l.assigned_to === me.id);
    const needle = q.trim().toLowerCase();
    if (needle) {
      list = list.filter((l) =>
        [l.business_name, l.phone, l.email, l.website, l.city, l.category].some((v) => v?.toLowerCase().includes(needle)));
    }
    if (fStatus !== 'All') list = list.filter((l) => l.crm_status === fStatus);
    if (fQuality !== 'All') list = list.filter((l) => l.lead_quality === fQuality);
    if (fCity !== 'All') list = list.filter((l) => l.city === fCity);
    if (fVerify !== 'All') list = list.filter((l) => l.verification_status === fVerify);
    if (fAssign !== 'All') list = list.filter((l) => l.assigned_to === fAssign);
    const ms = parseInt(minScore, 10);
    if (Number.isFinite(ms) && minScore !== '') list = list.filter((l) => l.lead_score >= ms);
    const sorted = [...list];
    if (sort === 'score-desc') sorted.sort((a, b) => b.lead_score - a.lead_score);
    else if (sort === 'score-asc') sorted.sort((a, b) => a.lead_score - b.lead_score);
    else if (sort === 'name') sorted.sort((a, b) => a.business_name.localeCompare(b.business_name));
    else sorted.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return sorted;
  }, [state.leads, q, fStatus, fQuality, fCity, fVerify, fAssign, minScore, sort, me]);

  const exportCSV = () => {
    const name = `leads_${fCity === 'All' ? 'all' : fCity.toLowerCase()}_${stamp()}.csv`;
    downloadText(name, leadsToCSV(filtered));
    toast('success', `Exported ${filtered.length} leads → ${name}`);
    dispatch({ type: 'TOAST', tone: 'info', text: 'UTF-8 CSV · headers frozen-ready for Excel' });
  };

  const open = openId ? state.leads.find((l) => l.id === openId) ?? null : null;
  const userName = (id: string | null) => state.users.find((u) => u.id === id)?.name;

  return (
    <div>
      <PageHead title="Lead Database" sub={`${filtered.length} of ${state.leads.length} leads ${me.role !== 'Admin' ? '· showing only your assigned leads' : ''}`}>
        <Btn onClick={exportCSV}><Download size={14} /> Export CSV ({filtered.length})</Btn>
      </PageHead>

      <Card className="mb-4" pad={false}>
        <div className="flex flex-wrap items-center gap-2 p-3">
          <div className="relative min-w-[220px] flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-faint"><Search14 /></span>
            <input className={`${inp} pl-9`} placeholder="Search name, phone, email, website, city…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className={`${inp} w-auto`} value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
            <option>All</option>{CRM_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select className={`${inp} w-auto`} value={fQuality} onChange={(e) => setFQuality(e.target.value)}>
            <option>All</option><option>Hot</option><option>High</option><option>Medium</option><option>Low</option>
          </select>
          <select className={`${inp} w-auto`} value={fCity} onChange={(e) => setFCity(e.target.value)}>
            <option>All</option>{cities.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select className={`${inp} w-auto`} value={fVerify} onChange={(e) => setFVerify(e.target.value)}>
            <option>All</option><option>Verified</option><option>Partially Verified</option><option>Unverified</option><option>Invalid</option>
          </select>
          <select className={`${inp} w-auto`} value={fAssign} onChange={(e) => setFAssign(e.target.value)}>
            <option value="All">Assignee: All</option>
            {state.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <input className={`${inp} w-24`} inputMode="numeric" placeholder="Score ≥" value={minScore} onChange={(e) => setMinScore(e.target.value.replace(/\D/g, ''))} />
          <select className={`${inp} w-auto`} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="recent">Sort: Recent</option>
            <option value="score-desc">Score: High → Low</option>
            <option value="score-asc">Score: Low → High</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search14 />}
          title="No leads match these filters"
          sub="Try clearing filters or generate a fresh batch from the Generate Leads page."
        />
      ) : (
        <Card pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-linesoft text-[10px] uppercase tracking-wider text-faint">
                  <th className="px-4 py-2.5 font-bold">Business</th>
                  <th className="px-2 py-2.5 font-bold">Contact</th>
                  <th className="px-2 py-2.5 font-bold">City</th>
                  <th className="px-2 py-2.5 font-bold">Score</th>
                  <th className="px-2 py-2.5 font-bold">Quality</th>
                  <th className="px-2 py-2.5 font-bold">Status</th>
                  <th className="px-2 py-2.5 font-bold">Assigned</th>
                  <th className="px-4 py-2.5 text-right font-bold">Updated</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 120).map((l) => (
                  <tr
                    key={l.id}
                    onClick={() => setOpenId(l.id)}
                    className={`cursor-pointer border-b border-linesoft/60 transition-colors hover:bg-panel2/60 ${isNew(l.created_at) ? 'row-new' : ''}`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        {l.do_not_contact && <Ban size={12} className="shrink-0 text-red-400" />}
                        <div className="min-w-0">
                          <p className="truncate font-bold text-ink">{l.business_name}</p>
                          <p className="truncate text-[10px] font-semibold text-faint">{l.category} · via {l.source}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex items-center gap-2 text-muted">
                        {l.phone && <Phone size={11} className="text-cyan-400" />}
                        {l.email && <Mail size={11} className="text-amber-300" />}
                        {l.website && <Globe size={11} className="text-emerald-300" />}
                        {!l.phone && !l.email && !l.website && <span className="text-faint">—</span>}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 font-semibold text-muted">{l.city}</td>
                    <td className="px-2 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display font-bold tabular text-ink">{l.lead_score}</span>
                        <div className="w-12"><Progress value={l.lead_score} tone={l.lead_score >= 90 ? 'red' : l.lead_score >= 75 ? 'amber' : l.lead_score >= 55 ? 'blue' : 'slate'} /></div>
                      </div>
                    </td>
                    <td className="px-2 py-2.5"><QualityChip q={l.lead_quality} /></td>
                    <td className="px-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <select
                        className="focusable rounded-md border border-line bg-panel2 px-1.5 py-1 text-[11px] font-bold text-ink"
                        value={l.crm_status}
                        onChange={(e) => dispatch({ type: 'SET_STATUS', leadId: l.id, status: e.target.value as CrmStatus })}
                      >
                        {CRM_STATUSES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <select
                        className="focusable rounded-md border border-line bg-panel2 px-1.5 py-1 text-[11px] font-semibold text-muted"
                        value={l.assigned_to ?? ''}
                        onChange={(e) => dispatch({ type: 'ASSIGN', leadId: l.id, userId: e.target.value || null })}
                      >
                        <option value="">—</option>
                        {state.users.filter((u) => u.role === 'Sales').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-faint">{timeAgo(l.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > 120 && (
            <p className="border-t border-linesoft px-4 py-2 text-center text-[11px] font-semibold text-faint">
              Showing first 120 of {filtered.length} — narrow filters or export CSV for the full set.
            </p>
          )}
        </Card>
      )}

      {open && <LeadDrawer lead={open} onClose={() => setOpenId(null)} userName={userName} />}
    </div>
  );
}

const Search14 = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
);

/* ================= detail drawer ================= */

function LeadDrawer({ lead, onClose, userName }: { lead: Lead; onClose: () => void; userName: (id: string | null) => string | undefined }) {
  const { state, dispatch, toast } = useStore();
  const [note, setNote] = useState('');
  const [fuMin, setFuMin] = useState('120');
  const [fuChannel, setFuChannel] = useState<Channel>('Email');
  const [taskTitle, setTaskTitle] = useState('');
  const [sendOpen, setSendOpen] = useState(false);
  const [sendChannel, setSendChannel] = useState<Channel>(lead.email ? 'Email' : 'WhatsApp');
  const vars = { sender: state.settings.sender, company: state.settings.company, service: state.settings.service };
  const [sendSubject, setSendSubject] = useState(fillTemplate('Quick idea for {{business_name}}', lead, vars));
  const [sendBody, setSendBody] = useState(fillTemplate(EMAIL_TEMPLATE, lead, vars));

  const acts = state.activities.filter((a) => a.lead_id === lead.id).sort((a, b) => b.ts.localeCompare(a.ts));
  const notes = state.notes.filter((n) => n.lead_id === lead.id);
  const msgs = state.messages.filter((m) => m.lead_id === lead.id).sort((a, b) => b.sent_at.localeCompare(a.sent_at));
  const reps = state.replies.filter((r) => r.lead_id === lead.id);
  const canPhone = validPhone(normalizePhone(lead.phone));

  const send = () => {
    if (!sendBody.trim()) return;
    if (sendChannel === 'Email' && !lead.email) { toast('warn', 'Lead has no email — switch to WhatsApp'); return; }
    if (sendChannel === 'WhatsApp' && !canPhone) { toast('warn', 'Lead has no valid phone — switch to Email'); return; }
    dispatch({ type: 'SEND_MANUAL', leadId: lead.id, channel: sendChannel, subject: sendSubject, body: sendBody });
    setSendOpen(false);
  };

  return (
    <div className="fixed inset-0 z-40">
      <div className="absolute inset-0 bg-[#04070f]/60 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="anim-drawer absolute right-0 top-0 h-full w-full max-w-[560px] overflow-y-auto border-l border-line bg-panel shadow-2xl">
        <header className="sticky top-0 z-10 border-b border-linesoft bg-panel/95 px-5 py-4 backdrop-blur">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-ink">{lead.business_name}</h2>
                <QualityChip q={lead.lead_quality} />
                <VerifyChip v={lead.verification_status} />
                {lead.do_not_contact && <Chip tone="red"><Ban size={10} /> Do Not Contact</Chip>}
              </div>
              <p className="mt-0.5 text-xs font-semibold text-muted">{lead.category} · {lead.city}, {lead.state} · via {lead.source}</p>
            </div>
            <button onClick={onClose} className="focusable rounded-md p-1.5 text-muted hover:bg-panel2 hover:text-ink" aria-label="Close drawer"><X size={16} /></button>
          </div>
        </header>

        <div className="space-y-4 p-5">
          {/* score + controls */}
          <div className="flex gap-4 rounded-xl border border-line bg-panel2/50 p-4">
            <Ring value={lead.lead_score} size={74} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <L label="CRM Status">
                  <select className={inp} value={lead.crm_status} onChange={(e) => dispatch({ type: 'SET_STATUS', leadId: lead.id, status: e.target.value as CrmStatus })}>
                    {CRM_STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </L>
                <L label="Assigned To">
                  <select className={inp} value={lead.assigned_to ?? ''} onChange={(e) => dispatch({ type: 'ASSIGN', leadId: lead.id, userId: e.target.value || null })}>
                    <option value="">Unassigned</option>
                    {state.users.filter((u) => u.role === 'Sales').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </L>
              </div>
              <p className="text-[10px] font-semibold text-faint">
                {lead.messages_sent_count}/{state.settings.maxMessagesPerLead} messages used · follow-ups {lead.followup_count}/{state.settings.maxFollowups} · last contact {lead.last_contacted_at ? timeAgo(lead.last_contacted_at) : 'never'}
              </p>
            </div>
          </div>

          {/* contact */}
          <Card title="Contact Details" pad={false} className="border-linesoft">
            <div className="px-4 py-2">
              <KV k="Phone">{lead.phone ? <span className="tabular">{lead.phone} {!canPhone && <Chip tone="red">invalid</Chip>}</span> : <span className="text-faint">—</span>}</KV>
              <KV k="Email">{lead.email ?? <span className="text-faint">—</span>}</KV>
              <KV k="Website">{lead.website ? <a className="inline-flex items-center gap-1 text-cyan-300 hover:underline" href={`https://${lead.website}`} target="_blank" rel="noreferrer">{lead.website} <ExternalLink size={10} /></a> : <span className="text-faint">—</span>}</KV>
              <KV k="Address">{lead.address ? `${lead.address}, ${lead.city}` : <span className="text-faint">—</span>}</KV>
              <KV k="Rating">{lead.rating !== null ? <span className="inline-flex items-center gap-1"><Star size={11} className="fill-amber text-amber" /> {lead.rating} ({lead.review_count ?? 0} reviews)</span> : <span className="text-faint">—</span>}</KV>
              <KV k="Socials">
                <span className="flex justify-end gap-2 text-cyan-300">
                  {lead.facebook && <span title={lead.facebook}><Globe size={12} /></span>}
                  {lead.instagram && <span title={lead.instagram}><MessageSquare size={12} /></span>}
                  {lead.linkedin && <span title={lead.linkedin}><ExternalLink size={12} /></span>}
                  {!lead.facebook && !lead.instagram && !lead.linkedin && <span className="text-faint">—</span>}
                </span>
              </KV>
              {lead.description && <p className="py-2 text-[11px] font-medium italic text-muted">"{lead.description}"</p>}
            </div>
          </Card>

          {/* quick actions */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Card title="Schedule Follow-up" className="border-linesoft">
              <div className="flex items-end gap-2">
                <L label="In">
                  <select className={inp} value={fuMin} onChange={(e) => setFuMin(e.target.value)}>
                    <option value="30">30 min</option><option value="120">2 hours</option>
                    <option value="1440">1 day</option><option value="4320">3 days</option>
                  </select>
                </L>
                <L label="Via">
                  <select className={inp} value={fuChannel} onChange={(e) => setFuChannel(e.target.value as Channel)}>
                    <option>Email</option><option>WhatsApp</option>
                  </select>
                </L>
                <Btn
                  variant="primary" size="sm"
                  onClick={() => dispatch({ type: 'SCHEDULE_FOLLOWUP', leadId: lead.id, minutes: parseInt(fuMin, 10), channel: fuChannel, note: 'Manual schedule' })}
                >
                  <CalendarClock size={13} /> Add
                </Btn>
              </div>
            </Card>
            <Card title="Create Task" className="border-linesoft">
              <div className="flex items-end gap-2">
                <input className={inp} placeholder="e.g. Send proposal" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
                <Btn
                  size="sm" disabled={!taskTitle.trim()}
                  onClick={() => { dispatch({ type: 'ADD_TASK', leadId: lead.id, title: taskTitle.trim(), priority: 'Medium', assignedTo: lead.assigned_to ?? 'u-aarav', dueMin: 480 }); setTaskTitle(''); }}
                >
                  <Plus size={13} /> Add
                </Btn>
              </div>
            </Card>
          </div>

          <Btn variant="primary" className="w-full" onClick={() => setSendOpen(true)} disabled={lead.do_not_contact}>
            <Send size={14} /> {lead.do_not_contact ? 'Outreach blocked — Do Not Contact' : 'Send Email / WhatsApp message'}
          </Btn>

          {/* notes */}
          <Card title={`Notes · ${notes.length}`} className="border-linesoft">
            <div className="flex gap-2">
              <input className={inp} placeholder="Add a note… e.g. 'Call after 4 PM'" value={note} onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && note.trim()) { dispatch({ type: 'ADD_NOTE', leadId: lead.id, text: note.trim() }); setNote(''); } }} />
              <Btn size="sm" disabled={!note.trim()} onClick={() => { dispatch({ type: 'ADD_NOTE', leadId: lead.id, text: note.trim() }); setNote(''); }}>Save</Btn>
            </div>
            <div className="mt-2 space-y-1.5">
              {notes.map((n) => (
                <div key={n.id} className="rounded-lg border border-linesoft bg-panel2/60 px-3 py-2">
                  <p className="text-xs font-medium text-ink">{n.text}</p>
                  <p className="mt-0.5 text-[10px] font-semibold text-faint">{n.user} · {fmtDateTime(n.ts)}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* replies */}
          {reps.length > 0 && (
            <Card title={`Replies · ${reps.length}`} className="border-linesoft">
              <div className="space-y-2">
                {reps.map((r) => (
                  <div key={r.id} className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2">
                    <div className="mb-1 flex items-center justify-between">
                      <IntentChipLite intent={r.intent} conf={r.confidence} />
                      <span className="text-[10px] font-semibold text-faint">{timeAgo(r.received_at)}</span>
                    </div>
                    <p className="text-xs font-medium text-ink">"{r.text}"</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* messages */}
          <Card title={`Outbound Messages · ${msgs.length}`} className="border-linesoft">
            {msgs.length === 0 ? <p className="py-3 text-center text-[11px] text-faint">Nothing sent yet.</p> : (
              <div className="space-y-1.5">
                {msgs.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg border border-linesoft bg-panel2/60 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-ink">{m.channel === 'Email' ? m.subject : m.body}</p>
                      <p className="text-[10px] font-semibold text-faint">{m.channel} · stage {m.stage + 1} · {m.status}{m.has_reply && <span className="text-emerald-300"> · replied</span>}</p>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold text-faint">{fmtDateTime(m.sent_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* timeline */}
          <Card title="Activity Timeline" className="border-linesoft">
            <div className="space-y-0.5">
              {acts.map((a) => (
                <div key={a.id} className="flex gap-2.5 border-b border-linesoft/60 py-2 last:border-0">
                  <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${a.type === 'reply' ? 'bg-emerald-400' : a.type === 'message' || a.type === 'followup' ? 'bg-amber' : a.type === 'status' ? 'bg-cyan-400' : a.type === 'note' ? 'bg-violet-400' : 'bg-slate-500'}`} />
                  <div>
                    <p className="text-[11px] font-semibold text-ink">{a.text}</p>
                    <p className="text-[10px] font-semibold text-faint">{fmtDateTime(a.ts)} · {a.user ?? 'System'}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </aside>

      <Modal open={sendOpen} onClose={() => setSendOpen(false)} title={`Send message — ${lead.business_name}`} wide
        footer={<>
          <Btn onClick={() => setSendOpen(false)}>Cancel</Btn>
          <Btn variant="primary" onClick={send}><Send size={13} /> Send {sendChannel}</Btn>
        </>}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <L label="Channel">
              <select className={inp} value={sendChannel} onChange={(e) => setSendChannel(e.target.value as Channel)}>
                <option value="Email" disabled={!lead.email}>Email {lead.email ? '' : '(no email)'}</option>
                <option value="WhatsApp" disabled={!canPhone}>WhatsApp {canPhone ? '' : '(no phone)'}</option>
              </select>
            </L>
            {sendChannel === 'Email' && (
              <L label="Subject"><input className={inp} value={sendSubject} onChange={(e) => setSendSubject(e.target.value)} /></L>
            )}
          </div>
          <L label="Message" hint="variables auto-filled">
            <textarea className={`${inp} min-h-[180px] font-mono text-xs leading-relaxed`} value={sendBody} onChange={(e) => setSendBody(e.target.value)} />
          </L>
          <p className="text-[10px] font-semibold text-faint">
            To: {sendChannel === 'Email' ? lead.email : lead.phone} · a stage-1 follow-up will be scheduled automatically · contact limit {lead.messages_sent_count}/{state.settings.maxMessagesPerLead}
          </p>
        </div>
      </Modal>
    </div>
  );
}

function IntentChipLite({ intent, conf }: { intent: import('../lib/types').Intent; conf: number }) {
  return <Chip tone={INTENT_TONE[intent]}>{intent} · {Math.round(conf * 100)}%</Chip>;
}
