import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Megaphone, Pause, Play, Plus, Square } from 'lucide-react';
import { useIsAdmin, useStore } from '../lib/store';
import { Btn, Card, Chip, L, Modal, PageHead, Progress, inp } from '../components/ui';
import { CATEGORIES, CITIES, EMAIL_TEMPLATE, fmtDate, safePct, uid, isoNow } from '../lib/engine';
import type { Campaign, CampaignStatus } from '../lib/types';

const CAMP_TONE: Record<CampaignStatus, string> = {
  Draft: 'slate', Active: 'green', Paused: 'amber', Completed: 'blue', Stopped: 'red',
};

export default function Campaigns() {
  const { state, dispatch } = useStore();
  const isAdmin = useIsAdmin();
  const [createOpen, setCreateOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  // create form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Web Design Companies');
  const [location, setLocation] = useState('Pune');
  const [minScore, setMinScore] = useState(70);
  const [channel, setChannel] = useState<'Email' | 'WhatsApp' | 'Both'>('Email');
  const [dailyLimit, setDailyLimit] = useState('30');
  const [subject, setSubject] = useState('Quick idea for {{business_name}}');
  const [template, setTemplate] = useState(EMAIL_TEMPLATE);
  const [formErr, setFormErr] = useState<string | null>(null);

  const reach = useMemo(() => (c: Campaign) =>
    state.leads.filter((l) =>
      l.category === c.category && l.city === c.location && l.lead_score >= c.min_score &&
      !l.do_not_contact && !c.sent_lead_ids.includes(l.id) && l.messages_sent_count < state.settings.maxMessagesPerLead
    ).length, [state.leads, state.settings.maxMessagesPerLead]);

  const create = () => {
    const limit = parseInt(dailyLimit, 10);
    if (!name.trim()) { setFormErr('Campaign name is required.'); return; }
    if (!Number.isFinite(limit) || limit < 5 || limit > 200) { setFormErr('Daily limit must be 5–200 (rate-limited sending is mandatory).'); return; }
    if (!template.includes('{{business_name}}')) { setFormErr('Template should use {{business_name}} personalization.'); return; }
    const campaign: Campaign = {
      id: uid('c'), name: name.trim(), category, location, min_score: minScore, channel,
      template, subject, daily_limit: limit, status: 'Draft',
      enrolled: 0, sent: 0, failed: 0, replies: 0, interested: 0,
      sent_lead_ids: [], start_date: isoNow(), created_at: isoNow(),
    };
    dispatch({ type: 'CREATE_CAMPAIGN', campaign });
    setCreateOpen(false);
    setName(''); setFormErr(null);
  };

  return (
    <div>
      <PageHead title="Campaigns" sub="Rate-limited outreach · Email / WhatsApp · automatic follow-up chains">
        {isAdmin ? (
          <Btn variant="primary" onClick={() => setCreateOpen(true)}><Plus size={14} /> New Campaign</Btn>
        ) : (
          <Chip tone="orange">Admin role required to create campaigns</Chip>
        )}
      </PageHead>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {state.campaigns.map((c) => {
          const resp = safePct(c.replies, c.sent);
          const interest = safePct(c.interested, c.replies);
          const isOpen = expanded === c.id;
          return (
            <Card
              key={c.id}
              className="transition-colors hover:border-amber/30"
              title={
                <span className="flex min-w-0 items-center gap-2">
                  <Megaphone size={13} className="shrink-0 text-amber-300" />
                  <span className="truncate">{c.name}</span>
                  <Chip tone={CAMP_TONE[c.status]}>{c.status}</Chip>
                </span>
              }
              action={
                isAdmin && (
                  <div className="flex shrink-0 gap-1.5">
                    {(c.status === 'Draft' || c.status === 'Paused') && (
                      <Btn size="sm" variant="success" onClick={() => dispatch({ type: 'SET_CAMPAIGN_STATUS', id: c.id, status: 'Active' })}><Play size={12} /> {c.status === 'Paused' ? 'Resume' : 'Start'}</Btn>
                    )}
                    {c.status === 'Active' && (
                      <Btn size="sm" onClick={() => dispatch({ type: 'SET_CAMPAIGN_STATUS', id: c.id, status: 'Paused' })}><Pause size={12} /> Pause</Btn>
                    )}
                    {(c.status === 'Active' || c.status === 'Paused') && (
                      <Btn size="sm" variant="danger" onClick={() => dispatch({ type: 'SET_CAMPAIGN_STATUS', id: c.id, status: 'Stopped' })}><Square size={11} /> Stop</Btn>
                    )}
                    {c.status === 'Active' && c.sent > 0 && (
                      <Btn size="sm" onClick={() => dispatch({ type: 'SET_CAMPAIGN_STATUS', id: c.id, status: 'Completed' })}>Complete</Btn>
                    )}
                  </div>
                )
              }
            >
              <p className="text-[11px] font-semibold text-muted">
                {c.category} · {c.location} · min score {c.min_score} · <Chip tone="cyan" className="align-middle">{c.channel}</Chip>
              </p>

              <div className="mt-3 grid grid-cols-5 gap-2 text-center">
                {[
                  { k: 'Reach', v: reach(c) + c.sent, tone: 'text-ink' },
                  { k: 'Sent', v: c.sent, tone: 'text-cyan-300' },
                  { k: 'Replies', v: c.replies, tone: 'text-violet-300' },
                  { k: 'Interested', v: c.interested, tone: 'text-emerald-300' },
                  { k: 'Response', v: `${resp}%`, tone: resp >= 10 ? 'text-emerald-300' : 'text-muted' },
                ].map((s) => (
                  <div key={s.k} className="rounded-lg border border-linesoft bg-panel2/60 py-2">
                    <div className={`font-display text-sm font-bold tabular ${s.tone}`}>{typeof s.v === 'number' ? s.v.toLocaleString('en-IN') : s.v}</div>
                    <div className="text-[8.5px] font-bold uppercase tracking-wider text-faint">{s.k}</div>
                  </div>
                ))}
              </div>

              <div className="mt-3">
                <div className="mb-1 flex justify-between text-[10px] font-bold text-faint">
                  <span>daily sending limit {c.daily_limit}/day</span>
                  <span>interest rate {interest}% · failed {c.failed}</span>
                </div>
                <Progress value={(c.sent / Math.max(1, reach(c) + c.sent)) * 100} tone={c.status === 'Active' ? 'green' : 'blue'} striped={c.status === 'Active'} />
              </div>

              <button
                onClick={() => setExpanded(isOpen ? null : c.id)}
                className="focusable mt-3 flex w-full items-center justify-center gap-1 rounded-md border border-linesoft py-1.5 text-[11px] font-bold text-muted transition-colors hover:bg-panel2 hover:text-ink"
              >
                {isOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />} {isOpen ? 'Hide' : 'Template'} & details
              </button>
              {isOpen && (
                <div className="anim-pop mt-3 space-y-2">
                  <p className="rounded-lg border border-linesoft bg-panel2/60 px-3 py-2 text-[11px] font-bold text-ink">Subject: {c.subject || '(WhatsApp — no subject)'}</p>
                  <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-lg border border-linesoft bg-panel2/60 px-3 py-2 font-body text-[11px] leading-relaxed text-muted">{c.template}</pre>
                  <div className="flex flex-wrap gap-1.5">
                    {['{{business_name}}', '{{category}}', '{{city}}', '{{service}}', '{{sender_name}}', '{{company_name}}'].map((v) => (
                      <code key={v} className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${c.template.includes(v) || (v === '{{business_name}}' && c.subject.includes(v)) ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300' : 'border-line bg-panel2 text-faint'}`}>{v}</code>
                    ))}
                  </div>
                  <p className="text-[10px] font-semibold text-faint">Created {fmtDate(c.created_at)} · {c.sent_lead_ids.length} unique leads touched · follow-up chain: {state.settings.followupIntervalMin.join('m / ')}m (demo speed)</p>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Campaign" wide
        footer={<>
          <Btn onClick={() => setCreateOpen(false)}>Cancel</Btn>
          <Btn variant="primary" onClick={create}><Plus size={13} /> Create as Draft</Btn>
        </>}
      >
        <div className="space-y-3.5">
          {formErr && <p className="rounded-md border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-300">{formErr}</p>}
          <L label="Campaign Name">
            <input className={inp} placeholder="e.g. Pune Clinics — Winter Outreach" value={name} onChange={(e) => { setName(e.target.value); setFormErr(null); }} />
          </L>
          <div className="grid grid-cols-2 gap-3">
            <L label="Target Category">
              <select className={inp} value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
            </L>
            <L label="Location">
              <select className={inp} value={location} onChange={(e) => setLocation(e.target.value)}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
            </L>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <L label={`Min Lead Score · ${minScore}`}>
              <input type="range" min={0} max={95} step={5} value={minScore} onChange={(e) => setMinScore(parseInt(e.target.value, 10))} className="mt-2 w-full" />
            </L>
            <L label="Channel">
              <select className={inp} value={channel} onChange={(e) => setChannel(e.target.value as 'Email' | 'WhatsApp' | 'Both')}>
                <option>Email</option><option>WhatsApp</option><option>Both</option>
              </select>
            </L>
            <L label="Daily Limit" hint="required">
              <input className={inp} inputMode="numeric" value={dailyLimit} onChange={(e) => { setDailyLimit(e.target.value.replace(/\D/g, '')); setFormErr(null); }} />
            </L>
          </div>
          <L label="Subject" hint="email channel only">
            <input className={inp} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </L>
          <L label="Message Template" hint="personalization variables required">
            <textarea className={`${inp} min-h-[150px] font-mono text-xs leading-relaxed`} value={template} onChange={(e) => { setTemplate(e.target.value); setFormErr(null); }} />
          </L>
          <p className="text-[10px] font-semibold text-faint">
            Compliance: per-lead cap {state.settings.maxMessagesPerLead} messages · hourly provider limits {state.settings.emailsPerHour} email / {state.settings.whatsappPerHour} WhatsApp · DNC list always respected.
          </p>
        </div>
      </Modal>
    </div>
  );
}
