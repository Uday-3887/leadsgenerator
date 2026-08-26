import type {
  Activity, AppState, AutomationRule, Campaign, CrmStatus, FollowUp, Job, Lead,
  LogEntry, Message, Note, Notification, Reply, Settings, Task, User,
} from './types';
import {
  REPLY_POOL, classifyReply, daysAgo, finalizeLead, generateRawLead, minutesFromNow,
  mulberry32, pick, rint, uid, EMAIL_TEMPLATE, WA_TEMPLATE,
} from './engine';

export const SEED_VERSION = 'leadflow-v3';

const users: User[] = [
  { id: 'u-aarav', name: 'Aarav Kulkarni', role: 'Admin', email: 'aarav@orbitdigital.in', color: '#FFB224' },
  { id: 'u-sneha', name: 'Sneha Patil', role: 'Sales', email: 'sneha@orbitdigital.in', color: '#4CC9F0' },
  { id: 'u-rohan', name: 'Rohan Deshmukh', role: 'Sales', email: 'rohan@orbitdigital.in', color: '#3DD68C' },
  { id: 'u-priya', name: 'Priya Nair', role: 'Sales', email: 'priya@orbitdigital.in', color: '#A78BFA' },
];

export const defaultSettings: Settings = {
  engineOn: true,
  maxFollowups: 3,
  maxMessagesPerLead: 4,
  followupIntervalMin: [2, 4, 6],
  emailsPerHour: 50,
  whatsappPerHour: 30,
  aiMode: 'Rule-based fallback',
  company: 'Orbit Digital',
  sender: 'Aarav Kulkarni',
  service: 'web development & SEO',
  weights: {
    phone: 15, email: 20, website: 15, address: 10, category: 10,
    location: 10, rating: 5, reviews: 5, websiteVerified: 5, contactPage: 5,
  },
};

const rules: AutomationRule[] = [
  { id: 'rule-qualify', name: 'Auto-Qualify High Scorers', trigger: 'Lead Created', condition: 'lead_score ≥ 80', actions: 'Set status → Qualified · Assign → Senior Sales', enabled: true, fired: 23 },
  { id: 'rule-enroll', name: 'Auto-Enroll in Campaign', trigger: 'Lead Created', condition: 'email exists AND lead_score ≥ 70', actions: 'Add to matching Active email campaign', enabled: true, fired: 17 },
  { id: 'rule-reply', name: 'Reply → Status Update', trigger: 'Reply Received', condition: 'intent ∈ [Interested, Call Me, Meeting Request, Need More Info]', actions: 'Update CRM status · Cancel pending follow-ups · Create sales task', enabled: true, fired: 9 },
  { id: 'rule-followup', name: 'No-Reply Follow-up Chain', trigger: 'Follow-up Due', condition: 'no reply since last message AND followup_count < 3', actions: 'Send Follow-up 1 / 2 / 3 via lead channel', enabled: true, fired: 31 },
  { id: 'rule-dnc', name: 'Unsubscribe Guard', trigger: 'Reply Received', condition: 'intent = Unsubscribe', actions: 'do_not_contact = true · Cancel all follow-ups · Log compliance event', enabled: true, fired: 2 },
  { id: 'rule-hotalert', name: 'Hot Lead Alert', trigger: 'Lead Created', condition: 'lead_score ≥ 90', actions: 'Push admin notification', enabled: true, fired: 4 },
];

const mkCampaigns = (): Campaign[] => [
  {
    id: 'c-pune-web', name: 'Pune Web Outreach — Q3', category: 'Web Design Companies', location: 'Pune',
    min_score: 70, channel: 'Both', template: EMAIL_TEMPLATE, subject: 'Quick idea for {{business_name}}',
    daily_limit: 40, status: 'Active', enrolled: 0, sent: 0, failed: 0, replies: 0, interested: 0,
    sent_lead_ids: [], start_date: daysAgo(12), created_at: daysAgo(13),
  },
  {
    id: 'c-mum-restro', name: 'Mumbai Restaurants Refresh', category: 'Restaurants & Cafes', location: 'Mumbai',
    min_score: 65, channel: 'Email', template: EMAIL_TEMPLATE, subject: 'More tables for {{business_name}}?',
    daily_limit: 30, status: 'Paused', enrolled: 0, sent: 0, failed: 0, replies: 0, interested: 0,
    sent_lead_ids: [], start_date: daysAgo(21), created_at: daysAgo(22),
  },
  {
    id: 'c-fit-blr', name: 'Bengaluru Fitness — Diwali Push', category: 'Gyms & Fitness Centers', location: 'Bengaluru',
    min_score: 60, channel: 'WhatsApp', template: WA_TEMPLATE, subject: '',
    daily_limit: 25, status: 'Completed', enrolled: 0, sent: 0, failed: 0, replies: 0, interested: 0,
    sent_lead_ids: [], start_date: daysAgo(40), created_at: daysAgo(41),
  },
  {
    id: 'c-nashik-realty', name: 'Nashik Realtors Cold Start', category: 'Real Estate Agents', location: 'Nashik',
    min_score: 70, channel: 'Email', template: EMAIL_TEMPLATE, subject: 'More enquiries for {{business_name}}',
    daily_limit: 20, status: 'Draft', enrolled: 0, sent: 0, failed: 0, replies: 0, interested: 0,
    sent_lead_ids: [], start_date: daysAgo(0), created_at: daysAgo(1),
  },
];

const STATUS_BAG: CrmStatus[] = [
  ...Array<CrmStatus>(14).fill('New'),
  ...Array<CrmStatus>(10).fill('Qualified'),
  ...Array<CrmStatus>(9).fill('Contacted'),
  ...Array<CrmStatus>(7).fill('Follow-up'),
  ...Array<CrmStatus>(6).fill('Interested'),
  ...Array<CrmStatus>(3).fill('Meeting Scheduled'),
  ...Array<CrmStatus>(3).fill('Proposal Sent'),
  ...Array<CrmStatus>(2).fill('Negotiation'),
  ...Array<CrmStatus>(3).fill('Won'),
  ...Array<CrmStatus>(5).fill('Lost'),
  ...Array<CrmStatus>(3).fill('Not Interested'),
  'Invalid',
];

const COMBOS: [string, string, number][] = [
  ['Web Design Companies', 'Pune', 16],
  ['Digital Marketing Agencies', 'Pune', 10],
  ['Restaurants & Cafes', 'Mumbai', 10],
  ['Gyms & Fitness Centers', 'Bengaluru', 8],
  ['Real Estate Agents', 'Nashik', 6],
  ['Clinics & Dentists', 'Pune', 6],
  ['Interior Designers', 'Mumbai', 5],
  ['CA & Accounting Firms', 'Ahmedabad', 5],
];

const REPLY_PICKS: Record<string, number[]> = {
  'Interested': [0, 1, 3, 9, 10, 11],
  'Meeting Scheduled': [2],
  'Follow-up': [3, 11],
  'Not Interested': [4, 6, 4],
  'Lost': [5],
  'Invalid': [8],
};

export const buildSeed = (): AppState => {
  const rng = mulberry32(20260214);
  const leads: Lead[] = [];
  const activities: Activity[] = [];
  const messages: Message[] = [];
  const replies: Reply[] = [];
  const followups: FollowUp[] = [];
  const notes: Note[] = [];
  const campaigns = mkCampaigns();
  const w = defaultSettings.weights;

  const act = (lead_id: string, ts: string, type: Activity['type'], text: string, user: string | null = 'System') =>
    activities.push({ id: uid('act'), lead_id, ts, type, text, user });

  // ---- leads ----
  for (const [cat, city, n] of COMBOS) {
    for (let i = 0; i < n; i++) {
      const raw = generateRawLead(cat, city, rng);
      raw.created_at = daysAgo(rint(rng, 0, 29), rint(rng, 0, 20));
      raw.updated_at = raw.created_at;
      const lead = finalizeLead(raw, w);
      leads.push(lead);
    }
  }
  // shuffle then zip statuses
  for (let i = leads.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [leads[i], leads[j]] = [leads[j], leads[i]];
  }
  leads.forEach((l, i) => {
    l.crm_status = STATUS_BAG[i] ?? 'New';
    const si = ['New', 'Qualified', 'Contacted', 'Follow-up', 'Interested', 'Meeting Scheduled', 'Proposal Sent', 'Negotiation', 'Won', 'Lost', 'Not Interested', 'Invalid'].indexOf(l.crm_status);
    if (si >= 1 && rng() < 0.75) {
      const reps = users.filter((u) => u.role === 'Sales');
      l.assigned_to = pick(rng, reps).id;
    }
  });
  // force one invalid lead with bad data
  const invalidLead = leads.find((l) => l.crm_status === 'Invalid');
  if (invalidLead) {
    invalidLead.phone = '00000';
    invalidLead.email = 'broken@@mail';
    invalidLead.website = null;
    invalidLead.verification_status = 'Invalid';
  }
  const dncLead = leads.find((l) => l.crm_status === 'Not Interested');
  if (dncLead) dncLead.do_not_contact = true;

  // ---- messages + replies + followups + timeline ----
  const campaignFor = (l: Lead): Campaign =>
    campaigns.find((c) => c.category === l.category && c.location === l.city) ?? campaigns[0];

  let followupIdx = 0;
  for (const l of leads) {
    const order = ['New', 'Qualified', 'Contacted', 'Follow-up', 'Interested', 'Meeting Scheduled', 'Proposal Sent', 'Negotiation', 'Won', 'Lost', 'Not Interested', 'Invalid'];
    const si = order.indexOf(l.crm_status);
    act(l.id, l.created_at, 'created', `Lead created from ${l.source}`, 'Engine');
    act(l.id, l.created_at, 'scored', `Validation: ${l.verification_status} · Score calculated: ${l.lead_score} (${l.lead_quality})`, 'Engine');
    if (si <= 1) continue;
    if (l.crm_status === 'Invalid') {
      act(l.id, daysAgo(rint(rng, 2, 9)), 'status', 'Marked Invalid — contact details undeliverable');
      continue;
    }
    const camp = campaignFor(l);
    const msgCount = Math.min(3, Math.max(1, si - 1));
    const channel = camp.channel === 'Both' ? (rng() < 0.5 ? 'Email' : 'WhatsApp') : camp.channel;
    let lastTs = l.created_at;
    for (let s = 0; s < msgCount; s++) {
      const ts = daysAgo(Math.max(0, 28 - si - s), rint(rng, 0, 10));
      const failed = rng() < 0.03;
      const msg: Message = {
        id: uid('msg'), lead_id: l.id, campaign_id: camp.id,
        channel: channel as 'Email' | 'WhatsApp',
        subject: s === 0 ? `Quick idea for ${l.business_name}` : `Following up — ${camp.name}`,
        body: s === 0 ? `Hello ${l.business_name}, I came across your business while researching ${l.category} in ${l.city}…` : `Hi ${l.business_name}, just floating this to the top of your inbox…`,
        status: failed ? 'Failed' : rng() < 0.8 ? 'Delivered' : 'Sent',
        stage: s, sent_at: ts, has_reply: false,
      };
      messages.push(msg);
      lastTs = ts;
      camp.sent += 1;
      camp.enrolled += 1;
      camp.sent_lead_ids.push(l.id);
      if (failed) camp.failed += 1;
      act(l.id, ts, 'message', `${msg.channel} sent (stage ${s + 1}) · ${camp.name}`, 'Campaign Engine');
    }
    l.messages_sent_count = msgCount;
    l.last_contacted_at = lastTs;
    l.followup_count = msgCount - 1;
    if (si >= 2) act(l.id, lastTs, 'status', `Status changed to ${l.crm_status}`, 'Automation');

    // replies
    const picks = REPLY_PICKS[l.crm_status];
    if (picks && picks.length > 0 && followupIdx < 12 && rng() < 0.85) {
      const text = REPLY_POOL[picks[followupIdx % picks.length]];
      followupIdx++;
      const cls = classifyReply(text);
      const msg = messages.filter((m) => m.lead_id === l.id).pop()!;
      msg.has_reply = true;
      const recent = l.crm_status === 'Interested' && followupIdx >= 5;
      const reply: Reply = {
        id: uid('rep'), message_id: msg.id, lead_id: l.id, campaign_id: camp.id,
        sender: l.email ?? l.phone ?? l.business_name,
        text, received_at: daysAgo(rint(rng, 0, 4), rint(rng, 0, 9)),
        intent: cls.intent, confidence: cls.confidence, action: cls.action,
        processed: !recent, auto: !recent,
      };
      replies.push(reply);
      camp.replies += 1;
      if (cls.intent === 'Interested' || cls.intent === 'Call Me' || cls.intent === 'Meeting Request') camp.interested += 1;
      act(l.id, reply.received_at, 'reply', `Reply received · intent: ${cls.intent} (${Math.round(cls.confidence * 100)}%)`, 'Reply Engine');
    }

    // followups
    if (l.crm_status === 'Follow-up') {
      const dues = [-190, -45, 130, 320, 560, 1500, 2900];
      const due = minutesFromNow(dues[followups.length % dues.length]);
      followups.push({
        id: uid('fu'), lead_id: l.id, campaign_id: camp.id,
        stage: Math.min(3, l.followup_count + 1),
        channel: (camp.channel === 'Both' ? 'Email' : camp.channel) as 'Email' | 'WhatsApp',
        due_at: due, status: 'Pending', note: null,
      });
      l.next_followup_at = due;
    } else if (si >= 5 && si <= 7) {
      followups.push({
        id: uid('fu'), lead_id: l.id, campaign_id: camp.id, stage: l.followup_count + 1,
        channel: 'Email', due_at: daysAgo(rint(rng, 1, 5)), status: 'Done', note: 'Follow-up sent automatically',
      });
    } else if (l.crm_status === 'Not Interested' || l.crm_status === 'Lost') {
      followups.push({
        id: uid('fu'), lead_id: l.id, campaign_id: camp.id, stage: l.followup_count + 1,
        channel: 'Email', due_at: daysAgo(rint(rng, 1, 5)), status: 'Cancelled', note: 'Cancelled — negative reply',
      });
    }
  }

  // ---- notes ----
  const noteTexts = [
    'Client requested website quotation. Send before Friday.',
    'Call after 4 PM — owner handles decisions personally.',
    'Interested in SEO retainer, not one-time work.',
    'Referred by existing client. High trust — prioritize.',
    'Wants Marathi + English bilingual website.',
    'Budget around ₹40k. Competitor quote seen.',
    'Asked for case studies of restaurant clients.',
    'Prefers WhatsApp over email.',
  ];
  leads.filter((l) => ['Interested', 'Meeting Scheduled', 'Proposal Sent', 'Negotiation', 'Won'].includes(l.crm_status))
    .slice(0, 8)
    .forEach((l, i) => {
      notes.push({ id: uid('note'), lead_id: l.id, ts: daysAgo(rint(rng, 0, 6), i), text: noteTexts[i % noteTexts.length], user: 'Sneha Patil' });
      act(l.id, daysAgo(rint(rng, 0, 6), i), 'note', `Note added: ${noteTexts[i % noteTexts.length]}`, 'Sneha Patil');
    });

  // ---- tasks ----
  const tasks: Task[] = [
    { id: uid('t'), lead_id: leads.find((l) => l.crm_status === 'Interested')?.id ?? null, title: 'Send proposal and pricing details', description: 'Include website + SEO combo package.', assigned_to: 'u-sneha', due_date: minutesFromNow(300), priority: 'High', status: 'Open', created_at: daysAgo(1) },
    { id: uid('t'), lead_id: leads.find((l) => l.crm_status === 'Meeting Scheduled')?.id ?? null, title: 'Confirm Friday 3 PM meeting slot', description: null, assigned_to: 'u-rohan', due_date: minutesFromNow(1400), priority: 'High', status: 'Open', created_at: daysAgo(1) },
    { id: uid('t'), lead_id: leads.find((l) => l.crm_status === 'Proposal Sent')?.id ?? null, title: 'Follow up on sent proposal', description: 'Call if no reply by evening.', assigned_to: 'u-sneha', due_date: minutesFromNow(480), priority: 'Medium', status: 'Open', created_at: daysAgo(2) },
    { id: uid('t'), lead_id: null, title: 'Review weekly campaign response rates', description: 'Flag campaigns below 8% response.', assigned_to: 'u-aarav', due_date: minutesFromNow(2800), priority: 'Medium', status: 'Open', created_at: daysAgo(2) },
    { id: uid('t'), lead_id: leads.find((l) => l.crm_status === 'Negotiation')?.id ?? null, title: 'Prepare revised quote — 10% discount tier', description: null, assigned_to: 'u-priya', due_date: minutesFromNow(200), priority: 'High', status: 'Open', created_at: daysAgo(3) },
    { id: uid('t'), lead_id: leads.find((l) => l.crm_status === 'Won')?.id ?? null, title: 'Onboard won client — kickoff call done', description: null, assigned_to: 'u-rohan', due_date: daysAgo(1), priority: 'Medium', status: 'Done', created_at: daysAgo(4) },
    { id: uid('t'), lead_id: null, title: 'Update email templates for Q3', description: null, assigned_to: 'u-aarav', due_date: daysAgo(2), priority: 'Low', status: 'Done', created_at: daysAgo(6) },
  ];

  // ---- jobs history ----
  const jobs: Job[] = [
    {
      id: 'JOB-1041', type: 'Lead Scrape', category: 'Web Design Companies', location: 'Pune', target: 120,
      filters: { hasPhone: false, hasEmail: false, hasWebsite: false, minRating: 0, minReviews: 0, crawlWebsites: true, verifyContacts: true },
      status: 'Completed', raw: 176, unique: 128, verified: 91, emails: 74, phones: 112,
      queue: [], done_queries: ['web design companies in Pune', 'website developers in Baner, Pune', 'web development agencies in Kothrud, Pune', '… 14 more queries'],
      current_query: null, created_at: daysAgo(12), started_at: daysAgo(12), completed_at: daysAgo(12, -1), error: null,
    },
    {
      id: 'JOB-1042', type: 'Lead Scrape', category: 'Restaurants & Cafes', location: 'Mumbai', target: 200,
      filters: { hasPhone: true, hasEmail: false, hasWebsite: false, minRating: 3.5, minReviews: 20, crawlWebsites: false, verifyContacts: true },
      status: 'Stopped', raw: 94, unique: 71, verified: 48, emails: 22, phones: 64,
      queue: ['restaurants in Powai, Mumbai', 'cafes in Bandra, Mumbai'], done_queries: ['restaurants in Mumbai', 'fine dining restaurants in Andheri, Mumbai'],
      current_query: 'restaurants in Powai, Mumbai', created_at: daysAgo(9), started_at: daysAgo(9), completed_at: null, error: null,
    },
    {
      id: 'JOB-1043', type: 'Website Enrichment', category: 'Gyms & Fitness Centers', location: 'Bengaluru', target: 40,
      filters: { hasPhone: false, hasEmail: false, hasWebsite: false, minRating: 0, minReviews: 0, crawlWebsites: true, verifyContacts: true },
      status: 'Failed', raw: 0, unique: 0, verified: 0, emails: 0, phones: 0,
      queue: [], done_queries: [], current_query: null,
      created_at: daysAgo(6), started_at: daysAgo(6), completed_at: daysAgo(6, -0.4),
      error: 'Upstream source returned HTTP 429 after 3 retries (backoff 1s/2s/4s). Safe to retry.',
    },
  ];

  // ---- logs ----
  const L = (ts: string, level: LogEntry['level'], module: string, text: string): LogEntry =>
    ({ id: uid('log'), ts, level, module, text });
  const logs: LogEntry[] = [
    L(daysAgo(0, 0.2), 'JOB', 'scraper', 'JOB-1041 · query "web design companies in Baner, Pune" → 12 raw results'),
    L(daysAgo(0, 0.4), 'INFO', 'dedupe', 'Duplicate merged: PixelForge Studio (same normalized phone) — 2 records → 1'),
    L(daysAgo(0, 0.6), 'EVENT', 'scoring', 'Lead scored 92 (Hot) · BrightStack Digital · auto-qualified by rule "Auto-Qualify High Scorers"'),
    L(daysAgo(0, 1.1), 'INFO', 'campaign', 'Pune Web Outreach — Q3 · 6 emails queued (hourly limit 50, 31 remaining)'),
    L(daysAgo(0, 1.4), 'WARN', 'retry', 'HTTP 429 from public listing source — retry 1/3 in 2s (exponential backoff)'),
    L(daysAgo(0, 1.6), 'EVENT', 'reply', 'Reply classified: Interested (92%) · SmileCraft Dental → status updated, follow-ups cancelled'),
    L(daysAgo(0, 2.2), 'INFO', 'followup', 'Follow-up stage 2 sent to 4 leads (no reply in 4m demo interval)'),
    L(daysAgo(0, 3.0), 'EVENT', 'compliance', 'Unsubscribe honoured · do_not_contact=true · all follow-ups cancelled · SpaSerene Lounge'),
    L(daysAgo(1, 2), 'ERROR', 'scraper', 'JOB-1043 · HTTP 429 persisted after 3 retries — job marked Failed (resumable)'),
    L(daysAgo(1, 4), 'INFO', 'enrich', 'Contact page verified for 18 websites · emails discovered on 11'),
    L(daysAgo(1, 6), 'INFO', 'validation', 'Batch validated · 221 Verified, 74 Partially Verified, 7 Invalid emails dropped'),
    L(daysAgo(2, 1), 'EVENT', 'campaign', 'Bengaluru Fitness — Diwali Push marked Completed · response rate 14.2%'),
    L(daysAgo(2, 5), 'WARN', 'ratelimit', 'Email hourly cap reached (50/50) — remaining queue deferred 38m'),
    L(daysAgo(3, 2), 'INFO', 'export', 'Export completed · qualified_leads_pune.csv · 102 rows · UTF-8'),
    L(daysAgo(3, 7), 'INFO', 'scheduler', 'APScheduler tick · check_due_followups() · 6 pending, 2 due now'),
    L(daysAgo(4, 3), 'INFO', 'security', 'Secrets audit OK · SMTP credentials loaded from environment only · no secrets in logs'),
  ];

  // ---- notifications ----
  const N = (ts: string, kind: Notification['kind'], text: string, read: boolean): Notification =>
    ({ id: uid('ntf'), ts, kind, text, read });
  const notifications: Notification[] = [
    N(daysAgo(0, 0.3), 'reply', 'Interested reply: "Sounds good — how much does a basic website cost?"', false),
    N(daysAgo(0, 0.9), 'hot', 'New Hot Lead: BrightStack Digital · score 92 · Pune', false),
    N(daysAgo(0, 1.7), 'meeting', 'Meeting requested: "Can we schedule a meeting this Friday?"', false),
    N(daysAgo(1, 2), 'alert', 'JOB-1043 failed with HTTP 429 — retry available in Generate page', true),
    N(daysAgo(2, 1), 'system', 'Campaign "Bengaluru Fitness — Diwali Push" completed · 14.2% response rate', true),
    N(daysAgo(3, 2), 'system', 'Export completed · qualified_leads_pune.csv · 102 rows', true),
  ];

  return {
    leads, activities, notes, messages, replies, followups, tasks, campaigns, jobs,
    rules, logs, notifications, users,
    currentUserId: 'u-aarav',
    settings: defaultSettings,
    toasts: [],
    seededAt: new Date().toISOString(),
  };
};
