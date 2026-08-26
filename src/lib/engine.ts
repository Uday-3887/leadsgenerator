import type {
  AutomationRule, CrmStatus, GenFilters, Intent, Lead, Quality, ScoreWeights, User, Verification,
} from './types';

/* ---------------- ids & time ---------------- */

let uidCounter = 0;
export const uid = (p = 'id'): string =>
  `${p}-${Date.now().toString(36)}${(uidCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const isoNow = (): string => new Date().toISOString();
export const minutesFromNow = (m: number): string => new Date(Date.now() + m * 60000).toISOString();
export const daysAgo = (d: number, hourJitter = 0): string =>
  new Date(Date.now() - d * 86400000 - hourJitter * 3600000).toISOString();

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const safePct = (n: number, d: number): number => (d <= 0 ? 0 : Math.round((n / d) * 1000) / 10);

export const timeAgo = (iso: string): string => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${Math.floor(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

export const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
export const fmtDateTime = (iso: string): string =>
  new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const fmtTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

export const initials = (name: string): string =>
  name.split(' ').map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

/* ---------------- seeded rng ---------------- */

export type Rng = () => number;
export const mulberry32 = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const pick = <T,>(rng: Rng, arr: T[]): T => arr[Math.floor(rng() * arr.length)];
export const rint = (rng: Rng, a: number, b: number): number => a + Math.floor(rng() * (b - a + 1));
export const chance = (rng: Rng, p: number): boolean => rng() < p;

/* ---------------- normalization ---------------- */

export const normalizePhone = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  let digits = raw.replace(/\D+/g, '');
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  if (digits.length < 10 || digits.length > 12) return null;
  return digits;
};

export const normalizeEmail = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const e = raw.trim().toLowerCase();
  return validEmail(e) ? e : null;
};

export const normalizeUrl = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  let u = raw.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '');
  u = u.split('/')[0].split('?')[0].replace(/:+\d*$/, '');
  return /^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)+$/.test(u) ? u : null;
};

const LEGAL_SUFFIX = /\b(pvt|private|ltd|limited|llp|inc|corp|corporation|company|co)\b\.?/g;
export const normalizeName = (raw: string): string =>
  raw.toLowerCase().replace(/[^\p{L}\p{N}\s&-]/gu, ' ').replace(LEGAL_SUFFIX, ' ').replace(/\s+/g, ' ').trim();

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const validEmail = (e: string): boolean => EMAIL_RE.test(e);
export const validPhone = (normalized: string | null): boolean =>
  !!normalized && normalized.length >= 10 && normalized.length <= 12;

/* ---------------- validation & scoring ---------------- */

export const validateLead = (l: Lead): Verification => {
  const phoneOk = validPhone(normalizePhone(l.phone));
  const emailOk = !!normalizeEmail(l.email);
  const urlOk = !!normalizeUrl(l.website);
  const checks = [phoneOk, emailOk, urlOk];
  const present = checks.filter(Boolean).length;
  if (l.phone && !phoneOk && !l.email && !l.website) return 'Invalid';
  if (present === 3) return 'Verified';
  if (present >= 1) return 'Partially Verified';
  return 'Unverified';
};

export const qualityOf = (s: number): Quality =>
  s >= 90 ? 'Hot' : s >= 75 ? 'High' : s >= 55 ? 'Medium' : 'Low';

export const scoreLead = (l: Lead, w: ScoreWeights): number => {
  let s = 0;
  if (validPhone(normalizePhone(l.phone))) s += w.phone;
  if (normalizeEmail(l.email)) s += w.email;
  if (normalizeUrl(l.website)) s += w.website;
  if (l.address && l.address.length > 12) s += w.address;
  if (l.category.trim().length > 0) s += w.category;
  if (l.city.trim().length > 0) s += w.location;
  if (l.rating !== null) s += w.rating;
  if (l.review_count !== null && l.review_count > 0) s += w.reviews;
  if (normalizeUrl(l.website)) s += Math.round(w.websiteVerified / 2);
  if (l.website && l.description) s += w.contactPage;
  return clamp(Math.round(s), 0, 100);
};

/* ---------------- dedup & merge ---------------- */

export const findDuplicate = (leads: Lead[], cand: Lead): Lead | undefined => {
  const phone = normalizePhone(cand.phone);
  const email = normalizeEmail(cand.email);
  const site = normalizeUrl(cand.website);
  const name = normalizeName(cand.business_name);
  return leads.find((l) => {
    if (phone && normalizePhone(l.phone) === phone) return true;
    if (email && normalizeEmail(l.email) === email) return true;
    if (site && normalizeUrl(l.website) === site) return true;
    if (name && normalizeName(l.business_name) === name && l.city === cand.city) return true;
    return false;
  });
};

export const mergeLead = (existing: Lead, incoming: Lead): Lead => {
  return {
    ...existing,
    phone: existing.phone ?? incoming.phone,
    email: existing.email ?? incoming.email,
    website: existing.website ?? incoming.website,
    address: existing.address ?? incoming.address,
    facebook: existing.facebook ?? incoming.facebook,
    instagram: existing.instagram ?? incoming.instagram,
    linkedin: existing.linkedin ?? incoming.linkedin,
    description: existing.description ?? incoming.description,
    rating: existing.rating ?? incoming.rating,
    review_count: existing.review_count ?? incoming.review_count,
    updated_at: isoNow(),
  };
};

/* ---------------- reply classifier (rule-based fallback) ---------------- */

const INTENT_RULES: { intent: Intent; words: string[] }[] = [
  { intent: 'Unsubscribe', words: ['unsubscribe', 'remove me', 'stop emailing', 'stop sending', "don't contact", 'do not contact', 'stop messaging'] },
  { intent: 'Out of Office', words: ['out of office', 'out of the office', 'on leave', 'auto reply', 'automatic reply', 'away message', 'vacation'] },
  { intent: 'Wrong Contact', words: ['wrong number', 'wrong person', 'wrong email', 'not the right', 'who is this', 'no longer works', 'incorrect contact'] },
  { intent: 'Not Interested', words: ['not interested', 'no thank', 'no thanks', 'not needed', 'not a fit', 'pass on this', 'please dont', 'stop following up'] },
  { intent: 'Already Have Provider', words: ['already have', 'already work with', 'existing vendor', 'existing agency', 'in-house team', 'we have a team', 'current provider'] },
  { intent: 'Meeting Request', words: ['schedule a meeting', 'book a demo', 'can we meet', 'set up a meeting', 'come to our office', 'meeting on', 'visit us'] },
  { intent: 'Call Me', words: ['call me', 'give me a call', 'give us a call', 'reach me on', 'call tomorrow', 'call after', 'ring me', 'contact me on'] },
  { intent: 'Need More Info', words: ['send me', 'send us', 'brochure', 'packages', 'package', 'pricing', 'quotation', 'quote', 'proposal', 'portfolio', 'more details', 'share your', 'rate card'] },
  { intent: 'Interested', words: ['interested', 'sounds good', 'tell me more', 'yes please', 'let us know', 'looking to', 'want to improve', 'how much', 'we need', 'keen to'] },
];

const INTENT_ACTIONS: Record<Intent, { action: string; status: CrmStatus | null; dnc?: boolean; task?: string }> = {
  'Interested': { action: 'Send proposal / pricing and schedule a call', status: 'Interested', task: 'Send proposal and pricing details' },
  'Call Me': { action: 'Create callback task for sales user', status: 'Interested', task: 'Callback — lead requested a call' },
  'Meeting Request': { action: 'Schedule meeting and confirm slot', status: 'Meeting Scheduled', task: 'Schedule demo meeting with lead' },
  'Need More Info': { action: 'Send packages, pricing and portfolio', status: 'Follow-up', task: 'Share pricing brochure and portfolio' },
  'Not Interested': { action: 'Mark Not Interested, cancel pending follow-ups', status: 'Not Interested' },
  'Already Have Provider': { action: 'Mark Lost — revisit after 6 months', status: 'Lost', task: 'Revisit lead after 6 months' },
  'Wrong Contact': { action: 'Mark lead Invalid, remove from campaigns', status: 'Invalid' },
  'Out of Office': { action: 'Snooze follow-up, retry later', status: null },
  'Unsubscribe': { action: 'Add to Do-Not-Contact list, cancel everything', status: 'Not Interested', dnc: true },
  'Unknown': { action: 'Review manually in Inbox', status: null },
};

export const classifyReply = (text: string): { intent: Intent; confidence: number; action: string; status: CrmStatus | null; dnc: boolean; task: string | null } => {
  const t = text.toLowerCase();
  let best: Intent = 'Unknown';
  let bestHits = 0;
  for (const rule of INTENT_RULES) {
    const hits = rule.words.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0);
    if (hits > bestHits) { bestHits = hits; best = rule.intent; }
  }
  const meta = INTENT_ACTIONS[best];
  return {
    intent: best,
    confidence: best === 'Unknown' ? 0.32 : clamp(0.58 + 0.14 * bestHits, 0.6, 0.97),
    action: meta.action,
    status: meta.status,
    dnc: !!meta.dnc,
    task: meta.task ?? null,
  };
};

export const intentMeta = (intent: Intent) => INTENT_ACTIONS[intent];

/* ---------------- catalogue: categories, areas, query expansion ---------------- */

export const CATEGORIES = [
  'Web Design Companies', 'Digital Marketing Agencies', 'Restaurants & Cafes', 'Real Estate Agents',
  'Gyms & Fitness Centers', 'Clinics & Dentists', 'Interior Designers', 'CA & Accounting Firms',
  'Salons & Spas', 'Coaching Classes', 'Travel Agencies', 'Event Planners',
] as const;

export const CATEGORY_SYNONYMS: Record<string, string[]> = {
  'Web Design Companies': ['web design companies', 'website developers', 'web development agencies', 'web design firms'],
  'Digital Marketing Agencies': ['digital marketing agencies', 'seo companies', 'social media agencies', 'performance marketing firms'],
  'Restaurants & Cafes': ['restaurants', 'cafes', 'fine dining restaurants', 'cloud kitchens'],
  'Real Estate Agents': ['real estate agents', 'property dealers', 'realty consultants', 'property consultants'],
  'Gyms & Fitness Centers': ['gyms', 'fitness centers', 'crossfit boxes', 'yoga studios'],
  'Clinics & Dentists': ['dental clinics', 'multispeciality clinics', 'physiotherapy clinics', 'skin clinics'],
  'Interior Designers': ['interior designers', 'interior studios', 'modular kitchen designers', 'interior contractors'],
  'CA & Accounting Firms': ['chartered accountants', 'ca firms', 'accounting services', 'tax consultants'],
  'Salons & Spas': ['salons', 'unisex salons', 'spas', 'beauty studios'],
  'Coaching Classes': ['coaching classes', 'tutorials', 'academy classes', 'test prep centers'],
  'Travel Agencies': ['travel agencies', 'tour operators', 'holiday planners', 'visa consultants'],
  'Event Planners': ['event planners', 'event management companies', 'wedding planners', 'corporate event organizers'],
};

export const CITY_AREAS: Record<string, { city: string; state: string; areas: string[] }> = {
  Pune: { city: 'Pune', state: 'Maharashtra', areas: ['Baner', 'Wakad', 'Hinjewadi', 'Kothrud', 'Aundh', 'Viman Nagar', 'Hadapsar', 'Camp', 'Shivajinagar', 'Kalyani Nagar', 'Katraj', 'Pimpri'] },
  Mumbai: { city: 'Mumbai', state: 'Maharashtra', areas: ['Bandra', 'Andheri', 'Powai', 'Thane', 'Vashi', 'Borivali', 'Lower Parel', 'Malad', 'Chembur', 'Dadar'] },
  Bengaluru: { city: 'Bengaluru', state: 'Karnataka', areas: ['Koramangala', 'Indiranagar', 'Whitefield', 'HSR Layout', 'Jayanagar', 'Marathahalli', 'Hebbal', 'Electronic City'] },
  Delhi: { city: 'Delhi', state: 'Delhi NCR', areas: ['Connaught Place', 'Karol Bagh', 'Saket', 'Dwarka', 'Rohini', 'Lajpat Nagar', 'Greater Kailash', 'Mayur Vihar'] },
  Hyderabad: { city: 'Hyderabad', state: 'Telangana', areas: ['Gachibowli', 'Madhapur', 'Banjara Hills', 'Jubilee Hills', 'Kondapur', 'Secunderabad', 'Kukatpally', 'Uppal'] },
  Nashik: { city: 'Nashik', state: 'Maharashtra', areas: ['Gangapur Road', 'College Road', 'Indira Nagar', 'Cidco', 'Panchavati', 'Sinnar Road'] },
  Nagpur: { city: 'Nagpur', state: 'Maharashtra', areas: ['Dharampeth', 'Sadar', 'Ramdaspeth', 'Wardha Road', 'Manish Nagar', 'Pratap Nagar'] },
  Ahmedabad: { city: 'Ahmedabad', state: 'Gujarat', areas: ['SG Highway', 'Satellite', 'Vastrapur', 'Bopal', 'Maninagar', 'Thaltej'] },
};

export const CITIES = Object.keys(CITY_AREAS);

export const expandQueries = (category: string, city: string): string[] => {
  const syns = CATEGORY_SYNONYMS[category] ?? [category.toLowerCase()];
  const areas = CITY_AREAS[city]?.areas ?? [];
  const queries: string[] = [];
  for (const s of syns) {
    queries.push(`${s} in ${city}`);
    for (const a of areas) queries.push(`${s} in ${a}, ${city}`);
  }
  return queries;
};

/* ---------------- lead generator ---------------- */

const NAME_CORE: Record<string, string[]> = {
  'Web Design Companies': ['PixelForge', 'Codewave', 'BrightStack', 'SiteSprint', 'NovaWeb', 'Apptrix', 'LogicLoom', 'WebKarma', 'DesignDhara', 'ByteBridge'],
  'Digital Marketing Agencies': ['GrowthOrbit', 'RankMitra', 'ClickSaathi', 'ViralVeda', 'AdVantage', 'TractionLab', 'BrandBhoomi', 'MetricMinds', 'ReachRocket', 'FunnelFox'],
  'Restaurants & Cafes': ['Spice Route', 'Tandoor Trails', 'Saffron Leaf', 'Urban Tadka', 'Katta Kitchen', 'Copper Pot', 'Deccan Plate', 'Green Fork', 'Malhar Dining', 'Basil & Bay'],
  'Real Estate Agents': ['Skyline Estates', 'NestFinder', 'BrickBridge', 'Aashiyana Realty', 'PrimeNest', 'Landmark Spaces', 'UrbanKey', 'Habitat Hub', 'TrustProp', 'Cornerstone Realty'],
  'Gyms & Fitness Centers': ['IronCore', 'FlexFactory', 'PulseFit', 'Warrior Gym', 'Zenith Fitness', 'SweatStation', 'MuscleMandir', 'VigorBox', 'PeakForm', 'FitYard'],
  'Clinics & Dentists': ['SmileCraft Dental', 'CarePoint Clinic', 'Arogya Multispeciality', 'NovaSkin Clinic', 'HealWell', 'LifeLine Diagnostics', 'DentaCare', 'PulsePoint Physio', 'MediTrust', 'ClearSmile'],
  'Interior Designers': ['Habitat Studio', 'Woodline Interiors', 'Aura Spaces', 'ModSpace', 'Kalamkari Designs', 'UrbanNest Studio', 'FormFunk', 'CasaCraft', 'Dwelling Co', 'TerraTint'],
  'CA & Accounting Firms': ['LedgerLine', 'AuditAxis', 'TaxTrim', 'BalancePoint', 'Numera & Co', 'FiscalFalcon', 'ClearBooks', 'Sum & Substance', 'WealthWise', 'RupeeRoute'],
  'Salons & Spas': ['GlowKarma', 'Trim & Tone', 'Velvet Vanity', 'Aura Salon', 'Blush & Blow', 'Serenity Spa', 'MirrorMirror', 'KayaKraft', 'UrbanClips', 'PamperPoint'],
  'Coaching Classes': ['BrightMinds Academy', 'Excel Tutorials', 'VidyaPeak', 'ConceptClasses', 'TalentTrack', 'Scholars Den', 'Prarambh Academy', 'Zenith Tutorials', 'GoalGetters', 'Sankalp Classes'],
  'Travel Agencies': ['WanderWings', 'YatraYantra', 'TripTantra', 'MilesAhead', 'SafarSathi', 'GoGlobe Holidays', 'NomadNest', 'VoyageVeda', 'RouteRiders', 'HorizonTrips'],
  'Event Planners': ['UtsavWorks', 'EventAlchemy', 'ShaadiSutra', 'StageCraft', 'Confetti Co', 'GalaGurus', 'OccasionOne', 'VerveEvents', 'Celebrare', 'Funkar Events'],
};

const NAME_SUFFIX: Record<string, string[]> = {
  'Web Design Companies': ['Studio', 'Technologies', 'Digital', 'Labs', 'Solutions'],
  'Digital Marketing Agencies': ['Media', 'Marketing', 'Digital', 'Growth Co', 'Consulting'],
  'Restaurants & Cafes': ['Restaurant', 'Cafe', 'Bistro', 'Kitchen', 'Dine'],
  'Real Estate Agents': ['Realty', 'Properties', 'Estates', 'Group', 'Associates'],
  'Gyms & Fitness Centers': ['Gym', 'Fitness', 'Arena', 'Club', 'Center'],
  'Clinics & Dentists': ['Clinic', 'Center', 'Care', 'Plus', 'Specialists'],
  'Interior Designers': ['Interiors', 'Studio', 'Design Co', 'Spaces', 'Decor'],
  'CA & Accounting Firms': ['& Associates', 'Consultants', 'Advisors', 'LLP', 'Partners'],
  'Salons & Spas': ['Salon', 'Studio', 'Spa', 'Lounge', 'Beauty Co'],
  'Coaching Classes': ['Academy', 'Classes', 'Tutorials', 'Institute', 'Learning Center'],
  'Travel Agencies': ['Travels', 'Tours', 'Holidays', 'Travel Co', 'Trips'],
  'Event Planners': ['Events', 'Productions', 'Planners', 'Celebrations', 'Entertainment'],
};

const ROADS = ['MG Road', 'Station Road', 'Park Street', 'Ring Road', 'Temple Road', 'Lake View Road', 'FC Road', 'JM Road', 'Hill Road', 'Cross Road'];
const DESCRIPTORS = [
  'A locally trusted business with a strong focus on customer experience and repeat clientele.',
  'Growing business with an active social media presence and consistently positive reviews.',
  'Established player in the area, known for quality service and competitive pricing.',
  'Family-run business expanding to digital channels; website is outdated.',
  'Well-reviewed business with multiple branches and steady footfall.',
];

const slug = (s: string): string => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '').slice(0, 18);

export const generateRawLead = (category: string, city: string, rng: Rng, area?: string): Lead => {
  const core = pick(rng, NAME_CORE[category] ?? ['Local Business']);
  const name = chance(rng, 0.55) ? `${core} ${pick(rng, NAME_SUFFIX[category] ?? ['Group'])}` : core;
  const loc = CITY_AREAS[city] ?? { city, state: 'India', areas: ['City Center'] };
  const areaName = area ?? pick(rng, loc.areas);
  const hasPhone = chance(rng, 0.88);
  const hasEmail = chance(rng, 0.52);
  const hasSite = chance(rng, 0.6);
  const domain = `${slug(name)}${pick(rng, ['.com', '.in', '.co.in'])}`;
  const phoneBase = chance(rng, 0.7)
    ? `9${rint(rng, 600000000, 999999999)}`
    : `0${rint(rng, 202000000, 229999999).toString().slice(0, 10)}`;
  const rating = chance(rng, 0.82) ? Math.round((3.1 + rng() * 1.8) * 10) / 10 : null;
  const created = isoNow();
  return {
    id: uid('lead'),
    business_name: name,
    category,
    phone: hasPhone ? `+91 ${phoneBase.slice(0, 5)} ${phoneBase.slice(5)}` : null,
    email: hasEmail ? `${pick(rng, ['info', 'hello', 'contact', 'enquiries'])}@${domain}` : null,
    website: hasSite ? `${chance(rng, 0.4) ? 'https://www.' : chance(rng, 0.5) ? 'http://' : ''}${domain}${chance(rng, 0.3) ? '/' : ''}` : null,
    address: chance(rng, 0.85) ? `Shop ${rint(rng, 1, 48)}, ${rint(rng, 1, 9)}${pick(rng, ['A', 'B', ''])} ${pick(rng, ROADS)}, ${areaName}` : null,
    city: loc.city,
    state: loc.state,
    rating,
    review_count: rating !== null && chance(rng, 0.9) ? rint(rng, 4, 1400) : null,
    facebook: chance(rng, 0.3) ? `facebook.com/${slug(name)}` : null,
    instagram: chance(rng, 0.42) ? `instagram.com/${slug(name)}` : null,
    linkedin: chance(rng, 0.18) ? `linkedin.com/company/${slug(name)}` : null,
    source: pick(rng, ['Google Maps', 'Google Maps', 'Google Maps', 'Justdial', 'IndiaMART', 'Sulekha', 'Search Engine']),
    source_url: `https://maps.example/search?q=${encodeURIComponent(`${category} in ${areaName}, ${city}`)}`,
    description: chance(rng, 0.5) ? pick(rng, DESCRIPTORS) : null,
    lead_score: 0,
    lead_quality: 'Low',
    verification_status: 'Unverified',
    crm_status: 'New',
    assigned_to: null,
    do_not_contact: false,
    messages_sent_count: 0,
    followup_count: 0,
    last_contacted_at: null,
    next_followup_at: null,
    created_at: created,
    updated_at: created,
  };
};

export const matchesFilters = (l: Lead, f: GenFilters): boolean => {
  if (f.hasPhone && !l.phone) return false;
  if (f.hasEmail && !l.email) return false;
  if (f.hasWebsite && !l.website) return false;
  if (f.minRating > 0 && (l.rating === null || l.rating < f.minRating)) return false;
  if (f.minReviews > 0 && (l.review_count === null || l.review_count < f.minReviews)) return false;
  return true;
};

export const finalizeLead = (l: Lead, w: ScoreWeights): Lead => {
  const lead = { ...l };
  lead.phone = normalizePhone(l.phone) ? l.phone : l.phone;
  lead.email = normalizeEmail(l.email) ?? (l.email && !validEmail(l.email) ? null : l.email);
  const site = normalizeUrl(l.website);
  lead.website = site ?? null;
  lead.verification_status = validateLead(lead);
  lead.lead_score = scoreLead(lead, w);
  lead.lead_quality = qualityOf(lead.lead_score);
  return lead;
};

/* ---------------- automation rules (auto-apply on creation) ---------------- */

export const applyCreationRules = (
  lead: Lead, rules: AutomationRule[], users: User[], activeCampaignExists: (l: Lead) => boolean,
): { lead: Lead; events: { type: 'status' | 'assign' | 'enroll' | 'alert'; text: string }[] } => {
  const events: { type: 'status' | 'assign' | 'enroll' | 'alert'; text: string }[] = [];
  let out = lead;
  const r1 = rules.find((r) => r.id === 'rule-qualify');
  if (r1?.enabled && out.lead_score >= 80 && out.crm_status === 'New') {
    out = { ...out, crm_status: 'Qualified' };
    events.push({ type: 'status', text: 'Rule fired: score ≥ 80 → status set to Qualified' });
    const senior = users.find((u) => u.role === 'Sales' && u.id === 'u-sneha') ?? users.find((u) => u.role === 'Sales');
    if (senior) {
      out = { ...out, assigned_to: senior.id };
      events.push({ type: 'assign', text: `Rule fired: hot lead assigned to ${senior.name}` });
    }
  }
  const r2 = rules.find((r) => r.id === 'rule-enroll');
  if (r2?.enabled && out.email && out.lead_score >= 70 && activeCampaignExists(out)) {
    events.push({ type: 'enroll', text: 'Rule fired: lead auto-enrolled in matching active email campaign' });
  }
  const r6 = rules.find((r) => r.id === 'rule-hotalert');
  if (r6?.enabled && out.lead_score >= 90) {
    events.push({ type: 'alert', text: `New Hot Lead: ${out.business_name} (score ${out.lead_score})` });
  }
  return { lead: out, events };
};

/* ---------------- templates ---------------- */

export const EMAIL_TEMPLATE = `Hello {{business_name}},

I came across your business while researching {{category}} in {{city}}.

We help businesses like yours grow their digital presence through {{service}} — better visibility, more enquiries and a sharper online brand.

Would you be open to a short 10-minute discussion this week?

Regards,
{{sender_name}}
{{company_name}}`;

export const WA_TEMPLATE = `Hi {{business_name}} 👋 I found your business while researching {{category}} in {{city}}. We help local businesses grow with {{service}}. Would a short call this week be okay? — {{sender_name}}, {{company_name}}`;

export const FOLLOWUP_TEMPLATES = [
  `Hi {{business_name}}, just floating this to the top of your inbox — did you get a chance to look at my previous message about {{service}}?`,
  `Hello {{business_name}}, I know things get busy. If {{service}} for your {{city}} business is on your roadmap, I can share a quick 2-minute overview. Worth a look?`,
  `Hi {{business_name}}, this is my final note — if the timing is wrong, no worries at all. If you ever need {{service}}, we would love to help. — {{sender_name}}`,
];

export const fillTemplate = (tpl: string, lead: Lead, vars: { sender: string; company: string; service: string }): string =>
  tpl
    .replace(/\{\{business_name\}\}/g, lead.business_name)
    .replace(/\{\{category\}\}/g, lead.category)
    .replace(/\{\{city\}\}/g, lead.city)
    .replace(/\{\{contact_name\}\}/g, 'Team')
    .replace(/\{\{service\}\}/g, vars.service)
    .replace(/\{\{sender_name\}\}/g, vars.sender)
    .replace(/\{\{company_name\}\}/g, vars.company);

export const REPLY_POOL: string[] = [
  'Yes, we are looking to revamp our website. Please share your packages and pricing.',
  'Interested. Please call me tomorrow after 11 AM on the same number.',
  'Can we schedule a meeting this Friday? You can visit our office in the afternoon.',
  'Send me your brochure and portfolio. We need pricing details for SEO.',
  'Not interested right now, thank you. Please do not follow up again.',
  'We already have an agency handling this for us. Thanks anyway.',
  'Please unsubscribe me from this mailing list. Remove me from your contacts.',
  'I am out of office until Monday, please reach out next week.',
  'I think you have reached the wrong contact. This number belongs to someone else.',
  'Sounds good — how much does a basic website cost? We are keen to start this quarter.',
  'Thanks for reaching out. Give me a call after 4 PM and we can discuss.',
  'We need more details about your monthly retainer plans. Send me the rate card.',
];

export const suggestedReplyFor = (intent: Intent, lead: Lead, vars: { sender: string; company: string; service: string }): string => {
  const name = lead.business_name;
  switch (intent) {
    case 'Interested':
      return `Thank you for the positive response, ${name}! I have attached our ${vars.service} packages with pricing. Could we lock a 10-minute call tomorrow at 11 AM? — ${vars.sender}, ${vars.company}`;
    case 'Call Me':
      return `Noted! I will call you tomorrow as requested. If a specific time works better, just let me know. — ${vars.sender}, ${vars.company}`;
    case 'Meeting Request':
      return `Great — Friday afternoon works for us. Shall I confirm 3:00 PM at your office? I will send a calendar invite shortly. — ${vars.sender}`;
    case 'Need More Info':
      return `Happy to share! Here is our brochure with packages, pricing and recent work for businesses in ${lead.city}. I will follow up with the rate card as well. — ${vars.sender}, ${vars.company}`;
    case 'Out of Office':
      return `Thank you for the note — we will reconnect next week. Have a great time off! — ${vars.sender}`;
    case 'Not Interested':
    case 'Already Have Provider':
    case 'Unsubscribe':
      return '(No reply recommended — outreach closed for this lead)';
    case 'Wrong Contact':
      return '(No reply recommended — mark lead as invalid)';
    default:
      return `Hi ${name}, thanks for your response. Could you share a little more about what you are looking for? — ${vars.sender}, ${vars.company}`;
  }
};

/* ---------------- export helpers ---------------- */

export const escCSV = (v: string | number | null | undefined): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const downloadText = (filename: string, content: string, mime = 'text/csv;charset=utf-8'): void => {
  const blob = new Blob(['\ufeff' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

export const leadsToCSV = (leads: Lead[]): string => {
  const header = ['Business Name', 'Category', 'Phone', 'Email', 'Website', 'Address', 'City', 'State', 'Rating', 'Reviews', 'Score', 'Quality', 'Verification', 'CRM Status', 'Assigned', 'Do Not Contact', 'Messages Sent', 'Last Contacted', 'Next Follow-up', 'Source', 'Created'];
  const rows = leads.map((l) => [
    l.business_name, l.category, l.phone, l.email, l.website, l.address, l.city, l.state,
    l.rating, l.review_count, l.lead_score, l.lead_quality, l.verification_status, l.crm_status,
    l.assigned_to, l.do_not_contact ? 'YES' : '', l.messages_sent_count,
    l.last_contacted_at ? fmtDateTime(l.last_contacted_at) : '',
    l.next_followup_at ? fmtDateTime(l.next_followup_at) : '',
    l.source, fmtDate(l.created_at),
  ].map(escCSV).join(','));
  return [header.join(','), ...rows].join('\n');
};

export const stamp = (): string => new Date().toISOString().slice(0, 10);
