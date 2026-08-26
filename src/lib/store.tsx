import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react';
import type {
  AppState, AutomationRule, Campaign, Channel, CrmStatus, FollowUp, GenFilters, Intent,
  Lead, LogEntry, Message, Notification, Reply, ScoreWeights, Settings, Task, Toast, User,
} from './types';
import {
  REPLY_POOL, applyCreationRules, chance, classifyReply, clamp, expandQueries, fillTemplate,
  finalizeLead, findDuplicate, generateRawLead, intentMeta, isoNow, matchesFilters, mergeLead,
  minutesFromNow, normalizeEmail, normalizeUrl, rint, uid, FOLLOWUP_TEMPLATES, validPhone, normalizePhone,
} from './engine';
import { buildSeed, SEED_VERSION } from './seed';

const KEY = `leadflow-state-${SEED_VERSION}`;

/* ================= actions ================= */

export type Action =
  | { type: 'TICK' }
  | { type: 'START_JOB'; category: string; location: string; target: number; filters: GenFilters }
  | { type: 'PAUSE_JOB'; id: string }
  | { type: 'RESUME_JOB'; id: string }
  | { type: 'STOP_JOB'; id: string }
  | { type: 'RETRY_JOB'; id: string }
  | { type: 'START_ENRICH'; category: string; location: string }
  | { type: 'SET_STATUS'; leadId: string; status: CrmStatus }
  | { type: 'ASSIGN'; leadId: string; userId: string | null }
  | { type: 'ADD_NOTE'; leadId: string; text: string }
  | { type: 'SCHEDULE_FOLLOWUP'; leadId: string; minutes: number; channel: Channel; note: string | null }
  | { type: 'CANCEL_FOLLOWUP'; id: string }
  | { type: 'SEND_FOLLOWUP_NOW'; id: string }
  | { type: 'SEND_MANUAL'; leadId: string; channel: Channel; subject: string; body: string }
  | { type: 'ADD_TASK'; leadId: string | null; title: string; priority: Task['priority']; assignedTo: string; dueMin: number }
  | { type: 'COMPLETE_TASK'; id: string }
  | { type: 'CREATE_CAMPAIGN'; campaign: Campaign }
  | { type: 'SET_CAMPAIGN_STATUS'; id: string; status: Campaign['status'] }
  | { type: 'TOGGLE_RULE'; id: string }
  | { type: 'APPLY_REPLY'; replyId: string }
  | { type: 'NOTIF_READ'; all?: boolean }
  | { type: 'SET_USER'; id: string }
  | { type: 'SET_SETTINGS'; patch: Partial<Settings> }
  | { type: 'SET_WEIGHTS'; weights: ScoreWeights }
  | { type: 'RESET' }
  | { type: 'TOAST'; tone: Toast['tone']; text: string }
  | { type: 'DISMISS_TOAST'; id: string };

/* ================= helpers ================= */

const rng = () => Math.random();

const log = (logs: LogEntry[], level: LogEntry['level'], module: string, text: string): LogEntry[] =>
  [{ id: uid('log'), ts: isoNow(), level, module, text }, ...logs].slice(0, 400);

const notify = (list: Notification[], kind: Notification['kind'], text: string): Notification[] =>
  [{ id: uid('ntf'), ts: isoNow(), kind, text, read: false }, ...list].slice(0, 40);

const act = (leadId: string, type: import('./types').Activity['type'], text: string, user: string | null) => ({
  id: uid('act'), lead_id: leadId, ts: isoNow(), type, text, user,
});

const TERMINAL: CrmStatus[] = ['Interested', 'Meeting Scheduled', 'Proposal Sent', 'Negotiation', 'Won', 'Lost', 'Not Interested', 'Invalid'];

const cancelPendingFor = (followups: FollowUp[], leadId: string, note: string): FollowUp[] =>
  followups.map((f) => (f.lead_id === leadId && f.status === 'Pending' ? { ...f, status: 'Cancelled' as const, note } : f));

/* ================= reply application (rule engine) ================= */

const applyReplyEffects = (
  st: AppState, reply: Reply, auto: boolean,
): { state: AppState; applied: boolean } => {
  const cls = classifyReply(reply.text);
  const meta = intentMeta(cls.intent);
  let { leads, followups, tasks, logs, notifications, campaigns, rules, activities } = st;
  const lead = leads.find((l) => l.id === reply.lead_id);
  if (!lead) return { state: st, applied: false };

  // unsubscribe is always enforced (compliance)
  const enforce = cls.intent === 'Unsubscribe' || auto;
  const next: AppState = { ...st };

  if (cls.intent === 'Unsubscribe') {
    leads = leads.map((l) => (l.id === lead.id ? { ...l, do_not_contact: true, crm_status: 'Not Interested', next_followup_at: null, updated_at: isoNow() } : l));
    followups = cancelPendingFor(followups, lead.id, 'Cancelled — unsubscribe (compliance)');
    logs = log(logs, 'EVENT', 'compliance', `Unsubscribe honoured · do_not_contact=true · ${lead.business_name}`);
    activities = [...activities, act(lead.id, 'system', 'Do-Not-Contact flag set — all outreach cancelled (compliance rule)', 'Compliance Guard')];
    rules = rules.map((r) => (r.id === 'rule-dnc' ? { ...r, fired: r.fired + 1 } : r));
  } else if (enforce && meta.status) {
    const newStatus: CrmStatus = meta.status;
    leads = leads.map((l) => (l.id === lead.id ? { ...l, crm_status: newStatus, next_followup_at: null, updated_at: isoNow() } : l));
    if (TERMINAL.includes(newStatus)) followups = cancelPendingFor(followups, lead.id, 'Cancelled — reply received');
    activities = [...activities, act(lead.id, 'status', `Automation: status → ${meta.status} (reply intent: ${cls.intent})`, 'Rule Engine')];
    rules = rules.map((r) => (r.id === 'rule-reply' ? { ...r, fired: r.fired + 1 } : r));
    if (meta.task) {
      const assignee = lead.assigned_to ?? 'u-aarav';
      const t: Task = { id: uid('t'), lead_id: lead.id, title: `${meta.task} — ${lead.business_name}`, description: `Auto-created from ${cls.intent} reply`, assigned_to: assignee, due_date: minutesFromNow(240), priority: cls.intent === 'Meeting Request' ? 'High' : 'Medium', status: 'Open', created_at: isoNow() };
      tasks = [...tasks, t];
      activities = [...activities, act(lead.id, 'task', `Task created: ${meta.task}`, 'Rule Engine')];
    }
    if (cls.intent === 'Interested') notifications = notify(notifications, 'reply', `Interested reply from ${lead.business_name}`);
    if (cls.intent === 'Meeting Request') notifications = notify(notifications, 'meeting', `Meeting requested by ${lead.business_name}`);
    if (cls.intent === 'Call Me') notifications = notify(notifications, 'reply', `Callback requested: ${lead.business_name}`);
  } else if (enforce && cls.intent === 'Out of Office') {
    followups = followups.map((f) => (f.lead_id === lead.id && f.status === 'Pending' ? { ...f, due_at: minutesFromNow(60 * 24 * 3), note: 'Snoozed — out of office' } : f));
    activities = [...activities, act(lead.id, 'followup', 'Out of office — follow-up snoozed 3 days', 'Rule Engine')];
  }

  if (cls.intent === 'Meeting Request' || cls.intent === 'Interested') {
    campaigns = campaigns.map((c) => (c.id === reply.campaign_id ? { ...c, interested: c.interested + 1 } : c));
  }

  next.leads = leads; next.followups = followups; next.tasks = tasks; next.logs = logs;
  next.notifications = notifications; next.campaigns = campaigns; next.rules = rules; next.activities = activities;
  return { state: next, applied: enforce };
};

/* ================= tick engine ================= */

const runTick = (st: AppState): AppState => {
  if (!st.settings.engineOn) return st;
  const nowIso = isoNow();
  const nowMs = Date.now();
  let { leads, activities, messages, replies, followups, tasks, campaigns, jobs, logs, notifications, rules } = st;
  let touched = false;
  const set = () => { touched = true; };
  const S = st.settings;

  /* ---- 1. lead generation job ---- */
  let runJob = jobs.find((j) => j.type === 'Lead Scrape' && j.status === 'Running');
  if (!runJob) {
    const queued = jobs.find((j) => j.type === 'Lead Scrape' && j.status === 'Queued');
    if (queued) {
      runJob = { ...queued, status: 'Running', started_at: queued.started_at ?? nowIso };
      jobs = jobs.map((j) => (j.id === runJob!.id ? runJob! : j));
      set();
    }
  }
  if (runJob && runJob.type === 'Lead Scrape') {
    const job = { ...runJob };
    const q = job.queue[0];
    if (!q) {
      job.status = 'Completed'; job.completed_at = nowIso; job.current_query = null;
      logs = log(logs, 'JOB', 'scraper', `${job.id} completed · ${job.unique} unique / target ${job.target}`);
      notifications = notify(notifications, 'system', `Lead generation ${job.id} completed · ${job.unique} unique leads`);
      set();
    } else {
      job.queue = job.queue.slice(1);
      job.done_queries = [...job.done_queries, q];
      job.current_query = q;
      const areaMatch = q.match(/ in ([^,]+),/);
      const area = areaMatch ? areaMatch[1] : undefined;
      const rawN = rint(rng, 6, 13);
      const fresh: Lead[] = [];
      let addedRaw = 0;
      for (let i = 0; i < rawN; i++) {
        const raw = generateRawLead(job.category, job.location, rng, area);
        if (!matchesFilters(raw, job.filters)) continue;
        addedRaw++;
        const fin = finalizeLead(raw, S.weights);
        const dupInLeads = findDuplicate(leads, fin);
        const dupInFresh = dupInLeads ? null : findDuplicate(fresh, fin);
        if (dupInLeads) {
          leads = leads.map((l) => (l.id === dupInLeads.id ? mergeLead(l, fin) : l));
          continue;
        }
        if (dupInFresh) {
          fresh[fresh.indexOf(dupInFresh)] = mergeLead(dupInFresh, fin);
          continue;
        }
        const activeMatch = (l: Lead) => campaigns.some((c) => c.status === 'Active' && c.category === l.category && c.location === l.city);
        const { lead: autoLead, events } = applyCreationRules(fin, rules, st.users, activeMatch);
        fresh.push(autoLead);
        activities = [...activities,
          act(autoLead.id, 'created', `Lead created from ${autoLead.source} · query "${q}"`, 'Engine'),
          act(autoLead.id, 'scored', `Validated: ${autoLead.verification_status} · Score: ${autoLead.lead_score} (${autoLead.lead_quality})`, 'Engine'),
        ];
        for (const ev of events) {
          if (ev.type === 'alert') notifications = notify(notifications, 'hot', ev.text);
          if (ev.type === 'enroll') {
            campaigns = campaigns.map((c) => (c.status === 'Active' && c.category === autoLead.category && c.location === autoLead.city ? { ...c, enrolled: c.enrolled + 1 } : c));
          }
          activities = [...activities, act(autoLead.id, ev.type === 'alert' ? 'system' : ev.type === 'status' ? 'status' : ev.type === 'assign' ? 'assign' : 'system', ev.text, 'Rule Engine')];
        }
        const r1 = rules.find((r) => r.id === 'rule-qualify');
        if (r1 && fin.lead_score >= 80 && rules.find((r) => r.id === 'rule-qualify')!.enabled) {
          rules = rules.map((r) => (r.id === 'rule-qualify' ? { ...r, fired: r.fired + 1 } : r));
        }
      }
      if (fresh.length) { leads = [...fresh, ...leads]; set(); }
      job.raw += addedRaw;
      job.unique += fresh.length;
      job.verified += fresh.filter((l) => l.verification_status === 'Verified' || l.verification_status === 'Partially Verified').length;
      job.emails += fresh.filter((l) => l.email).length;
      job.phones += fresh.filter((l) => l.phone).length;
      logs = log(logs, 'JOB', 'scraper', `${job.id} · "${q}" → ${addedRaw} raw · ${fresh.length} new unique (total ${job.unique}/${job.target})`);
      if (job.unique >= job.target) {
        job.status = 'Completed'; job.completed_at = nowIso; job.current_query = null;
        logs = log(logs, 'JOB', 'scraper', `${job.id} target reached (${job.unique}/${job.target}) — job completed`);
        notifications = notify(notifications, 'system', `Lead generation ${job.id} completed · ${job.unique} unique leads`);
      }
      set();
    }
    jobs = jobs.map((j) => (j.id === job.id ? job : j));
  }

  /* ---- 1b. enrichment job ---- */
  const enJob = jobs.find((j) => j.type === 'Website Enrichment' && j.status === 'Running');
  if (enJob) {
    const job = { ...enJob };
    const q = job.queue[0];
    if (!q) {
      job.status = 'Completed'; job.completed_at = nowIso;
      logs = log(logs, 'JOB', 'enrich', `${job.id} completed · websites crawled & contacts enriched`);
      set();
    } else {
      job.queue = job.queue.slice(1);
      job.done_queries = [...job.done_queries, q];
      job.current_query = q;
      let enrichedCount = 0;
      leads = leads.map((l) => {
        if (l.category !== job.category || l.city !== job.location) return l;
        if (l.email && l.description) return l;
        if (chance(rng, 0.45)) {
          const domain = normalizeUrl(l.website) ?? null;
          const nl = { ...l };
          if (!nl.email && domain) nl.email = `contact@${domain}`;
          if (!nl.description) nl.description = 'Enriched via website crawl: business describes itself as a customer-focused local provider expanding online.';
          if (!nl.facebook && chance(rng, 0.3)) nl.facebook = `facebook.com/${l.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '')}`;
          const fin = finalizeLead(nl, S.weights);
          enrichedCount++;
          return fin;
        }
        return l;
      });
      job.unique += enrichedCount;
      job.emails += enrichedCount;
      logs = log(logs, 'JOB', 'enrich', `${job.id} · crawled /contact & /about paths · ${enrichedCount} leads enriched`);
      set();
    }
    jobs = jobs.map((j) => (j.id === job.id ? job : j));
  }

  /* ---- 2. campaign sending ---- */
  for (const c of campaigns) {
    if (c.status !== 'Active') continue;
    const camp = { ...c };
    const batch = clamp(Math.round(camp.daily_limit / 20), 1, 5);
    const eligible = leads.filter((l) =>
      l.category === camp.category && l.city === camp.location &&
      l.lead_score >= camp.min_score && !l.do_not_contact &&
      !camp.sent_lead_ids.includes(l.id) &&
      l.messages_sent_count < S.maxMessagesPerLead &&
      !TERMINAL.includes(l.crm_status) && l.crm_status !== 'Contacted' &&
      (camp.channel === 'WhatsApp' ? validPhone(normalizePhone(l.phone)) : !!normalizeEmail(l.email))
    ).slice(0, batch);
    if (!eligible.length) continue;
    for (const lead of eligible) {
      const channel: Channel = camp.channel === 'Both' ? (normalizeEmail(lead.email) ? 'Email' : 'WhatsApp') : camp.channel;
      const failed = chance(rng, 0.04);
      const vars = { sender: S.sender, company: S.company, service: S.service };
      const body = fillTemplate(camp.template, lead, vars);
      const subject = channel === 'Email' ? fillTemplate(camp.subject || 'Quick idea for {{business_name}}', lead, vars) : '';
      const msg: Message = {
        id: uid('msg'), lead_id: lead.id, campaign_id: camp.id, channel,
        subject, body: body.length > 220 ? body.slice(0, 220) + '…' : body,
        status: failed ? 'Failed' : chance(rng, 0.85) ? 'Delivered' : 'Sent',
        stage: 0, sent_at: nowIso, has_reply: false,
      };
      messages = [...messages, msg];
      camp.sent += 1;
      camp.enrolled += 1;
      camp.sent_lead_ids = [...camp.sent_lead_ids, lead.id];
      if (failed) {
        camp.failed += 1;
        logs = log(logs, 'WARN', 'campaign', `SMTP/provider error for ${lead.business_name} — queued for retry (backoff 1s/2s/4s)`);
      }
      const due = minutesFromNow(S.followupIntervalMin[0]);
      followups = [...followups, { id: uid('fu'), lead_id: lead.id, campaign_id: camp.id, stage: 1, channel, due_at: due, status: 'Pending', note: null }];
      leads = leads.map((l) => (l.id === lead.id ? {
        ...l,
        messages_sent_count: l.messages_sent_count + 1,
        last_contacted_at: nowIso,
        next_followup_at: due,
        crm_status: l.crm_status === 'New' || l.crm_status === 'Qualified' ? 'Contacted' : l.crm_status,
        updated_at: nowIso,
      } : l));
      activities = [...activities, act(lead.id, 'message', `${channel} sent (stage 1) · ${camp.name}`, 'Campaign Engine')];
    }
    logs = log(logs, 'INFO', 'campaign', `${camp.name} · ${eligible.length} messages sent (limit ${camp.daily_limit}/day)`);
    campaigns = campaigns.map((x) => (x.id === camp.id ? camp : x));
    set();
  }

  /* ---- 3. follow-up scheduler ---- */
  const ruleFU = rules.find((r) => r.id === 'rule-followup')?.enabled ?? true;
  const dueList = followups.filter((f) => f.status === 'Pending' && new Date(f.due_at).getTime() <= nowMs);
  for (const f of dueList) {
    const lead = leads.find((l) => l.id === f.lead_id);
    if (!lead) { followups = followups.map((x) => (x.id === f.id ? { ...x, status: 'Cancelled' as const, note: 'Lead missing' } : x)); continue; }
    const hasReply = replies.some((r) => r.lead_id === lead.id);
    if (lead.do_not_contact || hasReply || TERMINAL.includes(lead.crm_status)) {
      followups = followups.map((x) => (x.id === f.id ? { ...x, status: 'Cancelled' as const, note: 'Cancelled — reply received / terminal status' } : x));
      leads = leads.map((l) => (l.id === lead.id ? { ...l, next_followup_at: null } : l));
      set();
      continue;
    }
    if (!ruleFU) continue;
    if (lead.followup_count >= S.maxFollowups || lead.messages_sent_count >= S.maxMessagesPerLead) {
      followups = followups.map((x) => (x.id === f.id ? { ...x, status: 'Cancelled' as const, note: 'Max follow-ups / contact limit reached' } : x));
      leads = leads.map((l) => (l.id === lead.id ? { ...l, next_followup_at: null } : l));
      logs = log(logs, 'INFO', 'compliance', `Contact limit reached for ${lead.business_name} (${lead.messages_sent_count}/${S.maxMessagesPerLead}) — follow-ups stopped`);
      set();
      continue;
    }
    const hasContact = f.channel === 'Email' ? !!normalizeEmail(lead.email) : validPhone(normalizePhone(lead.phone));
    if (!hasContact) {
      followups = followups.map((x) => (x.id === f.id ? { ...x, status: 'Cancelled' as const, note: `No ${f.channel} contact available` } : x));
      set();
      continue;
    }
    const tpl = FOLLOWUP_TEMPLATES[Math.min(f.stage - 1, FOLLOWUP_TEMPLATES.length - 1)];
    const vars = { sender: S.sender, company: S.company, service: S.service };
    const body = fillTemplate(tpl, lead, vars);
    const msg: Message = {
      id: uid('msg'), lead_id: lead.id, campaign_id: f.campaign_id, channel: f.channel,
      subject: f.channel === 'Email' ? `Following up — ${lead.business_name}` : '',
      body: body.length > 220 ? body.slice(0, 220) + '…' : body,
      status: 'Sent', stage: f.stage, sent_at: nowIso, has_reply: false,
    };
    messages = [...messages, msg];
    followups = followups.map((x) => (x.id === f.id ? { ...x, status: 'Done' as const, note: `Follow-up ${f.stage} sent automatically` } : x));
    const nextStage = f.stage + 1;
    let nextDue: string | null = null;
    if (nextStage <= S.maxFollowups) {
      nextDue = minutesFromNow(S.followupIntervalMin[Math.min(nextStage - 1, 2)]);
      followups = [...followups, { id: uid('fu'), lead_id: lead.id, campaign_id: f.campaign_id, stage: nextStage, channel: f.channel, due_at: nextDue, status: 'Pending' as const, note: null }];
    }
    leads = leads.map((l) => (l.id === lead.id ? {
      ...l, messages_sent_count: l.messages_sent_count + 1, followup_count: f.stage,
      last_contacted_at: nowIso, next_followup_at: nextDue,
      crm_status: l.crm_status === 'Contacted' ? 'Follow-up' : l.crm_status, updated_at: nowIso,
    } : l));
    campaigns = campaigns.map((c) => (c.id === f.campaign_id ? { ...c, sent: c.sent + 1 } : c));
    activities = [...activities, act(lead.id, 'followup', `Follow-up ${f.stage}/${S.maxFollowups} sent via ${f.channel}`, 'Scheduler')];
    logs = log(logs, 'INFO', 'followup', `Follow-up stage ${f.stage} → ${lead.business_name} (${f.channel})`);
    set();
  }

  /* ---- 4. simulated incoming replies ---- */
  const ruleReply = rules.find((r) => r.id === 'rule-reply')?.enabled ?? true;
  let newReplyThisTick = 0;
  const replyCandidates = messages.filter((m) => m.status !== 'Failed' && !m.has_reply);
  for (const m of replyCandidates) {
    if (newReplyThisTick >= 1) break;
    if (!chance(rng, 0.002)) continue;
    const lead = leads.find((l) => l.id === m.lead_id);
    if (!lead || lead.do_not_contact || TERMINAL.includes(lead.crm_status)) continue;
    const text = REPLY_POOL[rint(rng, 0, REPLY_POOL.length - 1)];
    const cls = classifyReply(text);
    newReplyThisTick++;
    messages = messages.map((x) => (x.id === m.id ? { ...x, has_reply: true } : x));
    campaigns = campaigns.map((c) => (c.id === m.campaign_id ? { ...c, replies: c.replies + 1 } : c));
    const reply: Reply = {
      id: uid('rep'), message_id: m.id, lead_id: lead.id, campaign_id: m.campaign_id,
      sender: lead.email ?? lead.phone ?? lead.business_name,
      text, received_at: nowIso, intent: cls.intent, confidence: cls.confidence,
      action: cls.action, processed: false, auto: false,
    };
    let nextSt: AppState = { ...st, leads, messages, replies: [reply, ...replies], followups, tasks, campaigns, logs, notifications, rules, activities };
    const willAuto = ruleReply || cls.intent === 'Unsubscribe';
    if (willAuto) {
      const res = applyReplyEffects(nextSt, reply, true);
      nextSt = res.state;
      replies = [
        { ...reply, processed: true, auto: cls.intent !== 'Unsubscribe' ? ruleReply : true },
        ...nextSt.replies.filter((r) => r.id !== reply.id),
      ];
    } else {
      replies = [reply, ...nextSt.replies];
    }
    leads = nextSt.leads; followups = nextSt.followups; tasks = nextSt.tasks;
    campaigns = nextSt.campaigns; logs = log(nextSt.logs, 'EVENT', 'reply', `Reply from ${lead.business_name} classified: ${cls.intent} (${Math.round(cls.confidence * 100)}%)`);
    notifications = nextSt.notifications; rules = nextSt.rules; activities = nextSt.activities;
    activities = [...activities, act(lead.id, 'reply', `Reply received · intent ${cls.intent} (${Math.round(cls.confidence * 100)}%)`, 'Reply Engine')];
    set();
  }

  if (!touched) return st;
  return { ...st, leads, activities, messages, replies, followups, tasks, campaigns, jobs, logs, notifications, rules };
};

/* ================= reducer ================= */

const reducer = (st: AppState, a: Action): AppState => {
  const me = st.users.find((u) => u.id === st.currentUserId) as User;
  switch (a.type) {
    case 'TICK':
      return runTick(st);

    case 'START_JOB': {
      const queue = expandQueries(a.category, a.location);
      const job = {
        id: `JOB-${1044 + st.jobs.length}`,
        type: 'Lead Scrape' as const, category: a.category, location: a.location, target: a.target,
        filters: a.filters, status: 'Queued' as const, raw: 0, unique: 0, verified: 0, emails: 0, phones: 0,
        queue, done_queries: [], current_query: null,
        created_at: isoNow(), started_at: null, completed_at: null, error: null,
      };
      return {
        ...st,
        jobs: [job, ...st.jobs],
        logs: log(st.logs, 'JOB', 'scraper', `${job.id} queued · ${a.category} · ${a.location} · target ${a.target} · ${queue.length} queries expanded`),
        toasts: [...st.toasts, { id: uid('t'), tone: 'info', text: `Job ${job.id} queued — ${queue.length} search queries expanded` }],
      };
    }
    case 'START_ENRICH': {
      const queue = expandQueries(a.category, a.location).slice(0, 6);
      const job = {
        id: `JOB-${1044 + st.jobs.length}`,
        type: 'Website Enrichment' as const, category: a.category, location: a.location, target: 40,
        filters: { hasPhone: false, hasEmail: false, hasWebsite: false, minRating: 0, minReviews: 0, crawlWebsites: true, verifyContacts: true },
        status: 'Queued' as const, raw: 0, unique: 0, verified: 0, emails: 0, phones: 0,
        queue, done_queries: [], current_query: null,
        created_at: isoNow(), started_at: null, completed_at: null, error: null,
      };
      return {
        ...st, jobs: [job, ...st.jobs],
        logs: log(st.logs, 'JOB', 'enrich', `${job.id} queued · website crawl for ${a.category} in ${a.location} (/, /contact, /about)`),
        toasts: [...st.toasts, { id: uid('t'), tone: 'info', text: `Enrichment job ${job.id} queued` }],
      };
    }
    case 'PAUSE_JOB':
      return {
        ...st,
        jobs: st.jobs.map((j) => (j.id === a.id && j.status === 'Running' ? { ...j, status: 'Paused' } : j)),
        logs: log(st.logs, 'JOB', 'scraper', `${a.id} paused — collected data preserved`),
      };
    case 'RESUME_JOB':
      return {
        ...st,
        jobs: st.jobs.map((j) => (j.id === a.id && (j.status === 'Paused' || j.status === 'Stopped') ? { ...j, status: 'Queued' } : j)),
        logs: log(st.logs, 'JOB', 'scraper', `${a.id} resumed`),
        toasts: [...st.toasts, { id: uid('t'), tone: 'info', text: `${a.id} queued to resume` }],
      };
    case 'STOP_JOB':
      return {
        ...st,
        jobs: st.jobs.map((j) => (j.id === a.id && (j.status === 'Running' || j.status === 'Paused' || j.status === 'Queued') ? { ...j, status: 'Stopped', completed_at: isoNow(), current_query: null } : j)),
        logs: log(st.logs, 'JOB', 'scraper', `${a.id} stopped by ${me.name} — data preserved, resumable`),
      };
    case 'RETRY_JOB': {
      const j = st.jobs.find((x) => x.id === a.id);
      if (!j) return st;
      const queue = j.queue.length ? j.queue : expandQueries(j.category, j.location).slice(0, 8);
      return {
        ...st,
        jobs: st.jobs.map((x) => (x.id === a.id ? { ...x, status: 'Queued', error: null, queue, completed_at: null } : x)),
        logs: log(st.logs, 'JOB', 'retry', `${a.id} retried by ${me.name} — ${queue.length} queries in queue`),
        toasts: [...st.toasts, { id: uid('t'), tone: 'info', text: `${a.id} queued for retry` }],
      };
    }

    case 'SET_STATUS': {
      const lead = st.leads.find((l) => l.id === a.leadId);
      if (!lead) return st;
      const terminal = TERMINAL.includes(a.status);
      return {
        ...st,
        leads: st.leads.map((l) => (l.id === a.leadId ? { ...l, crm_status: a.status, next_followup_at: terminal ? null : l.next_followup_at, updated_at: isoNow() } : l)),
        followups: terminal ? cancelPendingFor(st.followups, a.leadId, `Cancelled — status set to ${a.status}`) : st.followups,
        activities: [...st.activities, act(a.leadId, 'status', `Status changed: ${lead.crm_status} → ${a.status}`, me.name)],
        logs: log(st.logs, 'EVENT', 'crm', `${lead.business_name}: status → ${a.status} (by ${me.name})`),
      };
    }
    case 'ASSIGN': {
      const lead = st.leads.find((l) => l.id === a.leadId);
      const target = st.users.find((u) => u.id === a.userId);
      if (!lead) return st;
      return {
        ...st,
        leads: st.leads.map((l) => (l.id === a.leadId ? { ...l, assigned_to: a.userId, updated_at: isoNow() } : l)),
        activities: [...st.activities, act(a.leadId, 'assign', target ? `Assigned to ${target.name}` : 'Unassigned', me.name)],
      };
    }
    case 'ADD_NOTE': {
      return {
        ...st,
        notes: [{ id: uid('note'), lead_id: a.leadId, ts: isoNow(), text: a.text, user: me.name }, ...st.notes],
        activities: [...st.activities, act(a.leadId, 'note', `Note added: ${a.text}`, me.name)],
      };
    }
    case 'SCHEDULE_FOLLOWUP': {
      const due = minutesFromNow(a.minutes);
      const fu: FollowUp = { id: uid('fu'), lead_id: a.leadId, campaign_id: null, stage: 1, channel: a.channel, due_at: due, status: 'Pending', note: a.note };
      return {
        ...st,
        followups: [fu, ...st.followups],
        leads: st.leads.map((l) => (l.id === a.leadId ? { ...l, next_followup_at: due, updated_at: isoNow() } : l)),
        activities: [...st.activities, act(a.leadId, 'followup', `Follow-up scheduled by ${me.name} (${a.channel})`, me.name)],
        toasts: [...st.toasts, { id: uid('t'), tone: 'success', text: 'Follow-up scheduled' }],
      };
    }
    case 'CANCEL_FOLLOWUP':
      return {
        ...st,
        followups: st.followups.map((f) => (f.id === a.id ? { ...f, status: 'Cancelled', note: `Cancelled by ${me.name}` } : f)),
        toasts: [...st.toasts, { id: uid('t'), tone: 'info', text: 'Follow-up cancelled' }],
      };
    case 'SEND_FOLLOWUP_NOW': {
      const f = st.followups.find((x) => x.id === a.id);
      const lead = f && st.leads.find((l) => l.id === f.lead_id);
      if (!f || !lead || f.status !== 'Pending') return st;
      const vars = { sender: st.settings.sender, company: st.settings.company, service: st.settings.service };
      const body = fillTemplate(FOLLOWUP_TEMPLATES[Math.min(f.stage - 1, 2)], lead, vars);
      const msg: Message = {
        id: uid('msg'), lead_id: lead.id, campaign_id: f.campaign_id, channel: f.channel,
        subject: f.channel === 'Email' ? `Following up — ${lead.business_name}` : '',
        body: body.slice(0, 220), status: 'Sent', stage: f.stage, sent_at: isoNow(), has_reply: false,
      };
      const nextDue = f.stage < st.settings.maxFollowups ? minutesFromNow(st.settings.followupIntervalMin[Math.min(f.stage, 2)]) : null;
      return {
        ...st,
        messages: [...st.messages, msg],
        followups: [
          ...st.followups.map((x) => (x.id === f.id ? { ...x, status: 'Done' as const, note: `Sent manually by ${me.name}` } : x)),
          ...(nextDue ? [{ id: uid('fu'), lead_id: lead.id, campaign_id: f.campaign_id, stage: f.stage + 1, channel: f.channel, due_at: nextDue, status: 'Pending' as const, note: null }] : []),
        ],
        leads: st.leads.map((l) => (l.id === lead.id ? { ...l, messages_sent_count: l.messages_sent_count + 1, followup_count: f.stage, last_contacted_at: isoNow(), next_followup_at: nextDue, crm_status: l.crm_status === 'Contacted' ? 'Follow-up' : l.crm_status, updated_at: isoNow() } : l)),
        activities: [...st.activities, act(lead.id, 'followup', `Follow-up ${f.stage} sent manually via ${f.channel}`, me.name)],
        toasts: [...st.toasts, { id: uid('t'), tone: 'success', text: `Follow-up sent to ${lead.business_name}` }],
      };
    }
    case 'SEND_MANUAL': {
      const lead = st.leads.find((l) => l.id === a.leadId);
      if (!lead) return st;
      const msg: Message = {
        id: uid('msg'), lead_id: lead.id, campaign_id: null, channel: a.channel,
        subject: a.subject, body: a.body, status: 'Sent', stage: 0, sent_at: isoNow(), has_reply: false,
      };
      const due = minutesFromNow(st.settings.followupIntervalMin[0]);
      return {
        ...st,
        messages: [...st.messages, msg],
        followups: [...st.followups, { id: uid('fu'), lead_id: lead.id, campaign_id: null, stage: 1, channel: a.channel, due_at: due, status: 'Pending', note: null }],
        leads: st.leads.map((l) => (l.id === lead.id ? { ...l, messages_sent_count: l.messages_sent_count + 1, last_contacted_at: isoNow(), next_followup_at: due, crm_status: l.crm_status === 'New' ? 'Contacted' : l.crm_status, updated_at: isoNow() } : l)),
        activities: [...st.activities, act(lead.id, 'message', `${a.channel} sent manually by ${me.name}`, me.name)],
        toasts: [...st.toasts, { id: uid('t'), tone: 'success', text: `${a.channel} sent to ${lead.business_name}` }],
      };
    }
    case 'ADD_TASK': {
      const t: Task = {
        id: uid('t'), lead_id: a.leadId, title: a.title, description: null,
        assigned_to: a.assignedTo, due_date: minutesFromNow(a.dueMin),
        priority: a.priority, status: 'Open', created_at: isoNow(),
      };
      return {
        ...st, tasks: [t, ...st.tasks],
        activities: a.leadId ? [...st.activities, act(a.leadId, 'task', `Task created: ${a.title}`, me.name)] : st.activities,
        toasts: [...st.toasts, { id: uid('t'), tone: 'success', text: 'Task created' }],
      };
    }
    case 'COMPLETE_TASK':
      return {
        ...st,
        tasks: st.tasks.map((t) => (t.id === a.id ? { ...t, status: 'Done' } : t)),
        toasts: [...st.toasts, { id: uid('t'), tone: 'success', text: 'Task completed' }],
      };

    case 'CREATE_CAMPAIGN':
      return {
        ...st, campaigns: [a.campaign, ...st.campaigns],
        logs: log(st.logs, 'EVENT', 'campaign', `Campaign created: ${a.campaign.name} (${a.campaign.channel} · min score ${a.campaign.min_score})`),
        toasts: [...st.toasts, { id: uid('t'), tone: 'success', text: `Campaign "${a.campaign.name}" created` }],
      };
    case 'SET_CAMPAIGN_STATUS': {
      const c = st.campaigns.find((x) => x.id === a.id);
      return {
        ...st,
        campaigns: st.campaigns.map((x) => (x.id === a.id ? { ...x, status: a.status } : x)),
        logs: log(st.logs, 'EVENT', 'campaign', `${a.id} ${c?.name ?? ''} → ${a.status} (by ${me.name})`),
        toasts: [...st.toasts, { id: uid('t'), tone: a.status === 'Active' ? 'success' : 'info', text: `Campaign ${a.status.toLowerCase()}` }],
      };
    }
    case 'TOGGLE_RULE': {
      const r = st.rules.find((x) => x.id === a.id);
      return {
        ...st,
        rules: st.rules.map((x) => (x.id === a.id ? { ...x, enabled: !x.enabled } : x)),
        logs: log(st.logs, 'EVENT', 'automation', `Rule "${r?.name}" ${r?.enabled ? 'disabled' : 'enabled'} by ${me.name}`),
        toasts: [...st.toasts, { id: uid('t'), tone: 'info', text: `Rule ${r?.enabled ? 'disabled' : 'enabled'}` }],
      };
    }
    case 'APPLY_REPLY': {
      const reply = st.replies.find((r) => r.id === a.replyId);
      if (!reply || reply.processed) return st;
      const { state, applied } = applyReplyEffects(st, reply, true);
      return {
        ...state,
        replies: state.replies.map((r) => (r.id === a.replyId ? { ...r, processed: true, auto: false } : r)),
        toasts: [...state.toasts, { id: uid('t'), tone: applied ? 'success' : 'info', text: applied ? 'Recommended action applied' : 'Reply reviewed' }],
      };
    }
    case 'NOTIF_READ':
      return {
        ...st,
        notifications: st.notifications.map((n) => (a.all || !n.read ? { ...n, read: true } : n)),
      };
    case 'SET_USER':
      return { ...st, currentUserId: a.id };
    case 'SET_SETTINGS':
      return { ...st, settings: { ...st.settings, ...a.patch } };
    case 'SET_WEIGHTS':
      return { ...st, settings: { ...st.settings, weights: a.weights }, logs: log(st.logs, 'EVENT', 'scoring', 'Scoring weights updated — applies to newly processed leads') };
    case 'RESET': {
      const fresh = buildSeed();
      return { ...fresh, currentUserId: st.currentUserId };
    }
    case 'TOAST':
      return { ...st, toasts: [...st.toasts, { id: uid('t'), tone: a.tone, text: a.text }] };
    case 'DISMISS_TOAST':
      return { ...st, toasts: st.toasts.filter((t) => t.id !== a.id) };
    default:
      return st;
  }
};

/* ================= provider ================= */

const load = (): AppState => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.leads) && parsed.seededAt) return { ...parsed, toasts: [] };
    }
  } catch { /* fall through to seed */ }
  return buildSeed();
};

interface Ctx {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  toast: (tone: Toast['tone'], text: string) => void;
}

const StoreCtx = createContext<Ctx | null>(null);

export const StoreProvider = ({ children }: { children: ReactNode }) => {
  const [state, dispatch] = useReducer(reducer, undefined, load);

  useEffect(() => {
    const t = setInterval(() => dispatch({ type: 'TICK' }), 1500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ ...state, toasts: [] })); } catch { /* storage full — ignore */ }
  }, [state]);

  const toast = (tone: Toast['tone'], text: string) => dispatch({ type: 'TOAST', tone, text });

  return <StoreCtx.Provider value={{ state, dispatch, toast }}>{children}</StoreCtx.Provider>;
};

export const useStore = (): Ctx => {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error('useStore outside provider');
  return ctx;
};

export const useMe = (): User => {
  const { state } = useStore();
  return state.users.find((u) => u.id === state.currentUserId) ?? state.users[0];
};

export const useIsAdmin = (): boolean => useMe().role === 'Admin';
