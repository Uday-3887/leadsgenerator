import type { EnrichmentStatus, Lead, ScoreBand, SourceKey, Verification } from './types';

/* ---------------- ids & time ---------------- */

let uidCounter = 0;
export const uid = (p = 'id'): string =>
  `${p}-${Date.now().toString(36)}${(uidCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const isoNow = (): string => new Date().toISOString();
export const daysAgo = (d: number, h = 0): string => new Date(Date.now() - d * 86400000 - h * 3600000).toISOString();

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

/** Indian formats: 9876543210 / 09876543210 / +91 9876543210 / +91-98765-43210 → +919876543210. Landlines preserved. */
export const normalizePhone = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  let d = raw.replace(/\D+/g, '');
  if (d.startsWith('91') && d.length === 12) d = d.slice(2);
  if (d.startsWith('0') && d.length === 11) d = d.slice(1);
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 10) return `+91${d}`; // mobile (6-9) or landline-with-STD kept as-is
  if (d.length === 11 && d.startsWith('0')) return `+91${d.slice(1)}`;
  return null;
};

export const BAD_EMAILS = ['example.com', 'test.com', 'sentry.io', 'wixpress.com', 'domain.com'];
export const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
export const validEmail = (e: string): boolean => {
  const x = e.trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(x)) return false;
  if (x.startsWith('noreply@') || x.startsWith('no-reply@') || x.startsWith('donotreply@')) return false;
  if (BAD_EMAILS.some((b) => x.endsWith(`@${b}`) || x.includes('@example.') || x.startsWith('test@test'))) return false;
  return true;
};
export const normalizeEmail = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const e = raw.trim().toLowerCase();
  return validEmail(e) ? e : null;
};
export const extractEmails = (text: string): string[] =>
  Array.from(new Set((text.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase()).filter(validEmail)));

export const PHONE_RE = /(\+?\d[\d\s\-()]{7,14}\d)/g;
export const extractPhones = (text: string): string[] =>
  Array.from(new Set((text.match(PHONE_RE) ?? []).map((p) => normalizePhone(p)).filter(Boolean) as string[]));

/** https://www.example.com/ | http://example.com | www.example.com → example.com */
export const normalizeUrl = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  let u = raw.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '');
  u = u.split('/')[0].split('?')[0].replace(/:+\d*$/, '');
  return /^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)+$/.test(u) ? u : null;
};

const LEGAL = /\b(pvt|private|ltd|limited|llp|inc|corp|corporation|company|co)\b\.?/g;
export const normalizeName = (raw: string): string =>
  raw.toLowerCase().replace(/[^\p{L}\p{N}\s&-]/gu, ' ').replace(LEGAL, ' ').replace(/\s+/g, ' ').trim();

const stripProto = (u: string): string => u.replace(/^[a-z]+:\/\//i, '').replace(/\/$/, '');

export const extractSocialLinks = (urls: string[]): { facebook: string | null; instagram: string | null; linkedin: string | null; other: string | null } => {
  let facebook: string | null = null, instagram: string | null = null, linkedin: string | null = null, other: string | null = null;
  for (const u of urls) {
    const n = u.toLowerCase();
    if (n.includes('facebook.com/') && !facebook) facebook = stripProto(u);
    else if ((n.includes('instagram.com/') || n.includes('instagr.am/')) && !instagram) instagram = stripProto(u);
    else if (n.includes('linkedin.com/company') && !linkedin) linkedin = stripProto(u);
    else if ((n.includes('youtube.com/') || n.includes('twitter.com/') || n.includes('x.com/')) && !other) other = stripProto(u);
  }
  return { facebook, instagram, linkedin, other };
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
    if (name && normalizeName(l.business_name) === name) {
      if (l.address && cand.address && normalizeName(l.address) === normalizeName(cand.address)) return true;
      if (l.city === cand.city) return true;
    }
    return false;
  });
};

export const mergeLead = (existing: Lead, incoming: Lead): Lead => ({
  ...existing,
  phone: existing.phone ?? incoming.phone,
  email: existing.email ?? incoming.email,
  website: existing.website ?? incoming.website,
  address: existing.address ?? incoming.address,
  postal_code: existing.postal_code ?? incoming.postal_code,
  rating: existing.rating ?? incoming.rating,
  review_count: existing.review_count ?? incoming.review_count,
  google_maps_url: existing.google_maps_url ?? incoming.google_maps_url,
  facebook_url: existing.facebook_url ?? incoming.facebook_url,
  instagram_url: existing.instagram_url ?? incoming.instagram_url,
  linkedin_url: existing.linkedin_url ?? incoming.linkedin_url,
  other_social_urls: existing.other_social_urls ?? incoming.other_social_urls,
  website_verified: existing.website_verified || incoming.website_verified,
  updated_at: isoNow(),
});

/* ---------------- scoring & verification ---------------- */

export const scoreLead = (l: Lead): number => {
  let s = 0;
  if (normalizePhone(l.phone)) s += 20;
  if (normalizeEmail(l.email)) s += 20;
  if (normalizeUrl(l.website)) s += 15;
  if (l.address && l.address.length > 10) s += 10;
  if (l.category.trim().length > 0) s += 10;
  if (l.city.trim().length > 0) s += 10;
  if (l.rating !== null) s += 5;
  if (l.review_count !== null && l.review_count > 0) s += 5;
  if (l.website_verified) s += 5;
  return clamp(Math.round(s), 0, 100);
};

export const scoreBand = (s: number): ScoreBand =>
  s >= 90 ? 'Excellent' : s >= 75 ? 'Good' : s >= 55 ? 'Medium' : 'Incomplete';

export const verifyLead = (l: Lead): Verification => {
  const hasContact = !!(normalizePhone(l.phone) || normalizeEmail(l.email));
  if (!l.business_name.trim() || (!hasContact && !normalizeUrl(l.website))) return 'Invalid';
  if (l.website_verified && hasContact) return 'Verified';
  if (hasContact || normalizeUrl(l.website)) return 'Partially Verified';
  return 'Unverified';
};

export const enrichAfter = (l: Lead, foundEmail: boolean, foundPhone: boolean): Lead => {
  const next = { ...l };
  if (foundEmail && !next.email) next.email = l.email;
  next.lead_score = scoreLead(next);
  next.verification_status = verifyLead(next);
  next.updated_at = isoNow();
  return next;
};

export const hasSocial = (l: Lead): boolean =>
  !!(l.facebook_url || l.instagram_url || l.linkedin_url || l.other_social_urls);

/* ---------------- catalogue & query expansion ---------------- */

export const CATEGORIES = [
  'Gyms & Fitness Centers', 'Restaurants & Cafes', 'Doctors & Clinics', 'Hotels & Lodging',
  'Salons & Spas', 'Dental Clinics', 'Real Estate Agents', 'Interior Designers',
  'Coaching Classes', 'Travel Agencies', 'Auto Garages', 'Boutiques & Stores',
] as const;

export const CATEGORY_SYNONYMS: Record<string, string[]> = {
  'Gyms & Fitness Centers': ['gyms', 'fitness centers', 'crossfit boxes', 'yoga studios'],
  'Restaurants & Cafes': ['restaurants', 'cafes', 'fine dining restaurants', 'cloud kitchens'],
  'Doctors & Clinics': ['doctors', 'clinics', 'physicians', 'diagnostic centers'],
  'Hotels & Lodging': ['hotels', 'lodging', 'resorts', 'guest houses'],
  'Salons & Spas': ['salons', 'unisex salons', 'spas', 'beauty parlours'],
  'Dental Clinics': ['dental clinics', 'dentists', 'dental hospitals', 'orthodontists'],
  'Real Estate Agents': ['real estate agents', 'property dealers', 'realty consultants', 'property consultants'],
  'Interior Designers': ['interior designers', 'interior studios', 'modular kitchen designers', 'interior decorators'],
  'Coaching Classes': ['coaching classes', 'tutorials', 'academy classes', 'test prep centers'],
  'Travel Agencies': ['travel agencies', 'tour operators', 'holiday planners', 'visa consultants'],
  'Auto Garages': ['car garages', 'auto garages', 'bike service centers', 'car repair shops'],
  'Boutiques & Stores': ['boutiques', 'clothing stores', 'fashion studios', 'apparel shops'],
};

export const CITY_AREAS: Record<string, { city: string; state: string; areas: string[] }> = {
  Bengaluru: { city: 'Bengaluru', state: 'Karnataka', areas: ['Indiranagar', 'Whitefield', 'Koramangala', 'HSR Layout', 'Jayanagar', 'Malleshwaram', 'Marathahalli', 'Electronic City', 'Hebbal', 'J P Nagar'] },
  Pune: { city: 'Pune', state: 'Maharashtra', areas: ['Baner', 'Wakad', 'Hinjewadi', 'Kothrud', 'Aundh', 'Viman Nagar', 'Hadapsar', 'Camp', 'Shivajinagar', 'Kalyani Nagar'] },
  Mumbai: { city: 'Mumbai', state: 'Maharashtra', areas: ['Bandra', 'Andheri', 'Powai', 'Thane', 'Vashi', 'Borivali', 'Lower Parel', 'Malad', 'Chembur', 'Dadar'] },
  Nagpur: { city: 'Nagpur', state: 'Maharashtra', areas: ['Dharampeth', 'Sadar', 'Ramdaspeth', 'Wardha Road', 'Manish Nagar', 'Pratap Nagar', 'Civil Lines', 'Gandhibagh'] },
  Nashik: { city: 'Nashik', state: 'Maharashtra', areas: ['Gangapur Road', 'College Road', 'Indira Nagar', 'Cidco', 'Panchavati', 'Sinnar Road'] },
  Hyderabad: { city: 'Hyderabad', state: 'Telangana', areas: ['Gachibowli', 'Madhapur', 'Banjara Hills', 'Jubilee Hills', 'Kondapur', 'Secunderabad', 'Kukatpally', 'Uppal'] },
  Delhi: { city: 'Delhi', state: 'Delhi NCR', areas: ['Connaught Place', 'Karol Bagh', 'Saket', 'Dwarka', 'Rohini', 'Lajpat Nagar', 'Greater Kailash', 'Mayur Vihar'] },
  Ahmedabad: { city: 'Ahmedabad', state: 'Gujarat', areas: ['SG Highway', 'Satellite', 'Vastrapur', 'Bopal', 'Maninagar', 'Thaltej'] },
};

export const CITIES = Object.keys(CITY_AREAS);

export const expandQueries = (category: string, city: string): string[] => {
  const syns = CATEGORY_SYNONYMS[category] ?? [category.toLowerCase()];
  const areas = CITY_AREAS[city]?.areas ?? [];
  const out: string[] = [];
  for (const s of syns) {
    out.push(`${s} in ${city}`);
    for (const a of areas) out.push(`${s} in ${a}, ${city}`);
  }
  return out;
};

/* ---------------- collector simulation (public-listing shape) ---------------- */

const NAME_CORE: Record<string, string[]> = {
  'Gyms & Fitness Centers': ['IronCore', 'FlexFactory', 'PulseFit', 'Warrior Den', 'Zenith Fitness', 'SweatStation', 'MuscleMandir', 'VigorBox', 'PeakForm', 'FitYard'],
  'Restaurants & Cafes': ['Spice Route', 'Tandoor Trails', 'Saffron Leaf', 'Urban Tadka', 'Katta Kitchen', 'Copper Pot', 'Deccan Plate', 'Green Fork', 'Malhar Dining', 'Basil & Bay'],
  'Doctors & Clinics': ['CarePoint', 'Arogya', 'LifeLine', 'MediTrust', 'HealWell', 'NovaCare', 'PrimeHealth', 'Sanjeevani', 'CureCraft', 'WellSpring'],
  'Hotels & Lodging': ['Grand Orchid', 'Lakeview Residency', 'Comfort Suites', 'Royal Palace', 'Traveller Inn', 'Maple Leaf', 'Sunrise Lodge', 'Heritage Court', 'Blue Horizon', 'City Nest'],
  'Salons & Spas': ['GlowKarma', 'Trim & Tone', 'Velvet Vanity', 'Aura Salon', 'Blush & Blow', 'Serenity Spa', 'MirrorMirror', 'KayaKraft', 'UrbanClips', 'PamperPoint'],
  'Dental Clinics': ['SmileCraft', 'DentaCare', 'ClearSmile', 'ToothWorks', 'PearlDent', 'OrthoPlus', 'BrightBite', 'GumCare', 'NovaDental', 'SmileSutra'],
  'Real Estate Agents': ['Skyline Estates', 'NestFinder', 'BrickBridge', 'Aashiyana Realty', 'PrimeNest', 'Landmark Spaces', 'UrbanKey', 'Habitat Hub', 'TrustProp', 'Cornerstone'],
  'Interior Designers': ['Habitat Studio', 'Woodline', 'Aura Spaces', 'ModSpace', 'Kalamkari', 'UrbanNest', 'FormFunk', 'CasaCraft', 'Dwelling Co', 'TerraTint'],
  'Coaching Classes': ['BrightMinds', 'Excel Tutorials', 'VidyaPeak', 'ConceptClasses', 'TalentTrack', 'Scholars Den', 'Prarambh', 'Zenith Tutorials', 'GoalGetters', 'Sankalp'],
  'Travel Agencies': ['WanderWings', 'YatraYantra', 'TripTantra', 'MilesAhead', 'SafarSathi', 'GoGlobe', 'NomadNest', 'VoyageVeda', 'RouteRiders', 'HorizonTrips'],
  'Auto Garages': ['TorqueWorks', 'GearUp Garage', 'PitStop Auto', 'MotorMate', 'Wrench & Wheel', 'AutoCare Hub', 'SpeedFix', 'RoadReady', 'EngineRoom', 'WheelHouse'],
  'Boutiques & Stores': ['ThreadBare', 'VogueVilla', 'KraftKloset', 'SilkRoute Studio', 'UrbanDrape', 'Meera Fashions', 'Loom & Lace', 'Attic Trends', 'Saanjh Boutique', 'Velora'],
};

const NAME_SUFFIX: Record<string, string[]> = {
  'Gyms & Fitness Centers': ['Gym', 'Fitness', 'Arena', 'Club', 'Center'],
  'Restaurants & Cafes': ['Restaurant', 'Cafe', 'Bistro', 'Kitchen', 'Dine'],
  'Doctors & Clinics': ['Clinic', 'Medical Center', 'Polyclinic', 'Health Center', 'Specialists'],
  'Hotels & Lodging': ['Hotel', 'Residency', 'Suites', 'Inn', 'Rooms'],
  'Salons & Spas': ['Salon', 'Studio', 'Spa', 'Lounge', 'Beauty Co'],
  'Dental Clinics': ['Dental Clinic', 'Dental Studio', 'Smile Center', 'Dentistry', 'Dental Care'],
  'Real Estate Agents': ['Realty', 'Properties', 'Estates', 'Group', 'Associates'],
  'Interior Designers': ['Interiors', 'Studio', 'Design Co', 'Spaces', 'Decor'],
  'Coaching Classes': ['Academy', 'Classes', 'Tutorials', 'Institute', 'Learning Center'],
  'Travel Agencies': ['Travels', 'Tours', 'Holidays', 'Travel Co', 'Trips'],
  'Auto Garages': ['Garage', 'Motors', 'Auto Care', 'Workshop', 'Service Center'],
  'Boutiques & Stores': ['Boutique', 'Collection', 'Apparel', 'Atelier', 'Studio'],
};

const ROADS = ['MG Road', 'Station Road', 'Park Street', 'Ring Road', 'Temple Road', 'Lake View Road', 'FC Road', 'JM Road', 'Hill Road', 'Main Road'];
const DIR_SITES = ['Justdial', 'IndiaMART', 'Sulekha'];

const slug = (s: string): string => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '').slice(0, 18);

export const generateRecord = (
  category: string, city: string, sourceKey: SourceKey, rng: Rng, area?: string, duplicateOf?: Lead | null,
): Lead => {
  const loc = CITY_AREAS[city] ?? { city, state: 'India', areas: ['City Center'] };
  const areaName = area ?? pick(rng, loc.areas);
  let name: string;
  let phone: string | null = null;
  if (duplicateOf && chance(rng, 0.5)) {
    name = duplicateOf.business_name;
    phone = duplicateOf.phone;
  } else {
    const core = pick(rng, NAME_CORE[category] ?? ['Local Business']);
    name = chance(rng, 0.55) ? `${core} ${pick(rng, NAME_SUFFIX[category] ?? ['Group'])}` : core;
    if (chance(rng, 0.86)) {
      const base = chance(rng, 0.72) ? `9${rint(rng, 600000000, 999999999)}` : `0${rint(rng, 200000000, 299999999)}`;
      phone = pick(rng, [
        `+91 ${base.slice(0, 5)}-${base.slice(5)}`,
        `0${base}`,
        `+91-${base.slice(0, 5)} ${base.slice(5)}`,
        base,
      ]);
    }
  }
  const dirSite = pick(rng, DIR_SITES);
  const domain = `${slug(name)}${pick(rng, ['.com', '.in', '.co.in'])}`;
  const hasWebsite = chance(rng, sourceKey === 'maps' ? 0.55 : 0.4);
  const created = isoNow();

  return {
    id: uid('lead'),
    job_id: null,
    business_name: name,
    category,
    phone,
    email: null,
    website: hasWebsite ? `${chance(rng, 0.45) ? 'https://www.' : chance(rng, 0.5) ? 'http://' : ''}${domain}${chance(rng, 0.3) ? '/' : ''}` : null,
    address: chance(rng, 0.84) ? `Shop ${rint(rng, 1, 48)}, ${rint(rng, 1, 9)}${pick(rng, ['A', 'B', ''])} ${pick(rng, ROADS)}, ${areaName}` : null,
    city: loc.city,
    state: loc.state,
    postal_code: chance(rng, 0.4) ? String(rint(rng, 110001, 590099)) : null,
    country: 'India',
    rating: chance(rng, 0.8) ? Math.round((3.1 + rng() * 1.8) * 10) / 10 : null,
    review_count: chance(rng, 0.72) ? rint(rng, 4, 1400) : null,
    google_maps_url: sourceKey === 'maps'
      ? `https://maps.google.com/?cid=${rint(rng, 1000000000, 9999999999)}`
      : chance(rng, 0.5) ? `https://maps.google.com/?cid=${rint(rng, 1000000000, 9999999999)}` : null,
    facebook_url: null,
    instagram_url: null,
    linkedin_url: null,
    other_social_urls: null,
    source_name: sourceKey === 'maps' ? 'Google Maps' : sourceKey === 'directories' ? dirSite : sourceKey,
    source_url: `https://www.google.com/maps/search/${encodeURIComponent(`${category} in ${areaName}, ${city}`)}`,
    lead_score: 0,
    verification_status: 'Unverified',
    enrichment_status: 'Not Needed',
    website_verified: false,
    created_at: created,
    updated_at: created,
  };
};

export const finalizeLead = (l: Lead): Lead => {
  const next = { ...l };
  next.email = normalizeEmail(l.email);
  next.website = normalizeUrl(l.website);
  next.lead_score = scoreLead(next);
  next.verification_status = verifyLead(next);
  return next;
};

/* ---------------- enrichment extraction simulation ---------------- */

export interface EnrichResult {
  status: EnrichmentStatus;
  email: string | null;
  phone: string | null;
  address: string | null;
  facebook: string | null;
  instagram: string | null;
  linkedin: string | null;
  other: string | null;
  contactPage: string | null;
  pagesCrawled: number;
}

export const simulateEnrichment = (lead: Lead, rng: Rng, maxPages: number): EnrichResult => {
  const domain = normalizeUrl(lead.website) ?? 'unknown.example';
  const pages = ['/', '/contact', '/contact-us', '/about', '/about-us', '/reach-us', '/team'];
  const crawled = Math.min(maxPages, rint(rng, 2, pages.length));
  if (chance(rng, 0.08)) {
    return { status: 'Blocked (robots)', email: null, phone: null, address: null, facebook: null, instagram: null, linkedin: null, other: null, contactPage: null, pagesCrawled: 0 };
  }
  const foundEmail = chance(rng, 0.45);
  const foundPhone = chance(rng, 0.3);
  const s = extractSocialLinks([
    ...(chance(rng, 0.42) ? [`https://facebook.com/${slug(lead.business_name)}`] : []),
    ...(chance(rng, 0.48) ? [`https://instagram.com/${slug(lead.business_name)}`] : []),
    ...(chance(rng, 0.2) ? [`https://linkedin.com/company/${slug(lead.business_name)}`] : []),
    ...(chance(rng, 0.15) ? [`https://youtube.com/@${slug(lead.business_name)}`] : []),
  ]);
  return {
    status: foundEmail || foundPhone ? 'Enriched' : 'No Contact Page',
    email: foundEmail ? `${pick(rng, ['info', 'hello', 'contact', 'enquiries'])}@${domain}` : null,
    phone: foundPhone ? `+91${rint(rng, 7000000000, 9999999999)}` : null,
    address: chance(rng, 0.22) ? `${rint(rng, 1, 40)}, ${pick(rng, ROADS)}, ${lead.city}` : null,
    facebook: s.facebook, instagram: s.instagram, linkedin: s.linkedin, other: s.other,
    contactPage: foundEmail || foundPhone ? `https://${domain}${pick(rng, ['/contact', '/contact-us', '/reach-us'])}` : null,
    pagesCrawled: crawled,
  };
};

/* ---------------- backoff ---------------- */

export const backoffDelay = (retry: number, baseSec: number, rng: Rng): number =>
  Math.round((baseSec * Math.pow(2, retry) + rng() * baseSec) * 10) / 10;

/* ---------------- export helpers ---------------- */

export const escCSV = (v: string | number | null | undefined): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const downloadText = (filename: string, content: string, mime = 'text/csv;charset=utf-8'): void => {
  const blob = new Blob(['\ufeff' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

export const stamp = (): string => new Date().toISOString().slice(0, 10);
