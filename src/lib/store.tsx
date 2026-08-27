import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import {
  backoffDelay, chance, CITY_AREAS, daysAgo, expandQueries, finalizeLead, findDuplicate, generateRecord,
  hasSocial, isoNow, mergeLead, mulberry32, normalizeEmail, normalizePhone, normalizeUrl, pick, rint,
  scoreLead, simulateEnrichment, uid, verifyLead,
} from './engine';
import { SOURCE_NAMES, type GenFilters, type Job, type Lead, type LogEntry, type RetryItem, type Settings, type SourceKey, type SourceState, type Toast, type ExportRecord } from './types';

export interface AppState {
  tick: number;
  engineOn: boolean;
  leads: Lead[];
  jobs: Job[];
  retry: RetryItem[];
  logs: LogEntry[];
  sources: SourceState[];
  exports: ExportRecord[];
  settings: Settings;
  toasts: Toast[];
  domainHeat: Record<string, number>;
}

export type Action =
  | { type: 'TICK' }
  | { type: 'START_JOB'; category: string; location: string; target: number; filters: GenFilters }
  | { type: 'PAUSE_JOB'; id: string }
  | { type: 'RESUME_JOB'; id: string }
  | { type: 'STOP_JOB'; id: string }
  | { type: 'RETRY_FAILED' }
  | { type: 'SET_ENGINE'; on: boolean }
  | { type: 'SET_SETTINGS'; patch: Partial<Settings> }
  | { type: 'TOGGLE_SOURCE'; key: SourceKey }
  | { type: 'LOG_EXPORT'; kind: 'CSV' | 'Excel'; filename: string; rows: number; note: string }
  | { type: 'RESET' }
  | { type: 'TOAST'; tone: Toast['tone']; text: string }
  | { type: 'DISMISS_TOAST'; id: string };

export const COMPRESSION = 10; // demo time-compression: 120s cooldown → 12s on screen
const TICK_MS = 1300;
const LS_KEY = 'leadharvest-v1';

/* ---------------- helpers ---------------- */

const mkLog = (
  logs: LogEntry[], job_id: string | null, source: string, query: string | null, action: string,
  status: LogEntry['status'], text: string, http: number | null = null, retry: number | null = null, count: number | null = null,
): LogEntry[] =>
  [{ id: uid('log'), ts: isoNow(), job_id, source, query, action, status, http, retry, count, text }, ...logs].slice(0, 400);

const toast = (toasts: Toast[], tone: Toast['tone'], text: string): Toast[] =>
  [...toasts, { id: uid('t'), tone, text }].slice(-4);

const defaultSettings = (): Settings => ({
  maxConcurrentRequests: 5,
  maxRequestsPerDomain: 1,
  minDomainDelay: 3,
  requestTimeout: 20,
  maxRetries: 5,
  domainCooldownSeconds: 120,
  minRetryDelay: 5,
  maxContactPages: 5,
  enable: { maps: true, directories: true, facebook: true, instagram: true, linkedin: true, website: true },
});

const mkSources = (): SourceState[] => [
  { key: 'maps', name: 'Google Maps', kind: 'Playwright · public listings', status: 'Available', cooldown_until: null, requests: 214, found: 118, blocked: 3, last_http: 200, note: 'Scrolling result list · resilient selectors' },
  { key: 'directories', name: 'Business Directories', kind: 'HTTPX + BeautifulSoup', status: 'Available', cooldown_until: null, requests: 96, found: 61, blocked: 5, last_http: 200, note: 'Justdial · IndiaMART · Sulekha' },
  { key: 'facebook', name: 'Facebook Public', kind: 'Public pages only', status: 'Available', cooldown_until: null, requests: 18, found: 6, blocked: 9, last_http: 200, note: 'Stops at login wall — never bypasses' },
  { key: 'instagram', name: 'Instagram Public', kind: 'Public profiles only', status: 'Unavailable', cooldown_until: null, requests: 7, found: 2, blocked: 7, last_http: 403, note: 'Login wall detected — source skipped' },
  { key: 'linkedin', name: 'LinkedIn Public', kind: 'Company pages only', status: 'Unavailable', cooldown_until: null, requests: 3, found: 0, blocked: 3, last_http: 403, note: 'Auth challenge — source skipped' },
  { key: 'website', name: 'Website Crawler', kind: 'HTTPX · BS4 · Playwright fallback', status: 'Available', cooldown_until: null, requests: 152, found: 87, blocked: 11, last_http: 200, note: '/contact, /about · robots.txt respected' },
];

/* ---------------- seed ---------------- */

const buildSeed = (): AppState => {
  const rng = mulberry32(20260117);
  const leads: Lead[] = [];
  const ingest = (raw: Lead, jobId: string) => {
    const l = finalizeLead({ ...raw, job_id: jobId });
    const dup = findDuplicate(leads, l);
    if (dup) { Object.assign(dup, mergeLead(dup, l)); return; }
    leads.push(l);
  };
  const jobs: [string, string, string, number][] = [
    ['JOB-1041', 'Gyms & Fitness Centers', 'Bengaluru', 40],
    ['JOB-1042', 'Restaurants & Cafes', 'Pune', 26],
    ['JOB-1043', 'Dental Clinics', 'Nagpur', 18],
  ];
  for (const [jid, cat, city, n] of jobs) {
    const areas = CITY_AREAS[city].areas;
    for (let i = 0; i < n; i++) {
      const key: SourceKey = rng() < 0.55 ? 'maps' : 'directories';
      const raw = generateRecord(cat, city, key, rng, areas[i % areas.length], rng() < 0.08 ? leads[rint(rng, 0, leads.length - 1)] : null);
      raw.created_at = daysAgo(rint(rng, 1, 9), rint(rng, 0, 20));
      raw.updated_at = raw.created_at;
      ingest(raw, jid);
    }
  }
  // enrich a slice of website-owning leads
  for (const l of leads.filter((x) => x.website).slice(0, 22)) {
    const res = simulateEnrichment(l, rng, 5);
    if (res.status === 'Blocked (robots)') { l.enrichment_status = res.status; continue; }
    l.enrichment_status = res.status;
    l.email = l.email ?? res.email;
    l.phone = l.phone ?? res.phone;
    l.address = l.address ?? res.address;
    l.facebook_url = l.facebook_url ?? res.facebook;
    l.instagram_url = l.instagram_url ?? res.instagram;
    l.linkedin_url = l.linkedin_url ?? res.linkedin;
    l.other_social_urls = l.other_social_urls ?? res.other;
    l.website_verified = res.status === 'Enriched' && chance(rng, 0.8);
    l.lead_score = scoreLead(l);
    l.verification_status = verifyLead(l);
  }
  const stats = (jid: string) => {
    const own = leads.filter((l) => l.job_id === jid);
    return {
      phones_found: own.filter((l) => normalizePhone(l.phone)).length,
      emails_found: own.filter((l) => normalizeEmail(l.email)).length,
      websites_found: own.filter((l) => normalizeUrl(l.website)).length,
      social_profiles_found: own.filter(hasSocial).length,
      verified_found: own.filter((l) => l.verification_status === 'Verified').length,
      excellent_found: own.filter((l) => l.lead_score >= 90).length,
    };
  };
  const jobObjs: Job[] = [
    { id: 'JOB-1041', category: 'Gyms & Fitness Centers', location: 'Bengaluru', target: 40, status: 'Completed', raw_found: 57, unique_found: 0, duplicates_removed: 6, progress: 100, queries: [], done_queries: expandQueries('Gyms & Fitness Centers', 'Bengaluru').slice(0, 12), sources: [], done_sources: ['maps', 'directories', 'facebook', 'instagram', 'linkedin', 'website'], started_at: daysAgo(6, 5), completed_at: daysAgo(6, 3), last_error: null, created_at: daysAgo(6, 5), current_source: null, current_query: null, filters: { requirePhone: false, requireEmail: false, requireWebsite: false, minRating: 0, minReviews: 0, crawlWebsites: true, searchSocial: true, removeDuplicates: true, validateContacts: true }, ...stats('JOB-1041') },
    { id: 'JOB-1042', category: 'Restaurants & Cafes', location: 'Pune', target: 60, status: 'Partial', raw_found: 34, unique_found: 0, duplicates_removed: 4, progress: 53, queries: [], done_queries: expandQueries('Restaurants & Cafes', 'Pune').slice(0, 8), sources: [], done_sources: ['maps', 'directories', 'website'], started_at: daysAgo(3, 8), completed_at: daysAgo(3, 6), last_error: 'Queries exhausted at 53% of target — stopped honestly, no fabrication', created_at: daysAgo(3, 8), current_source: null, current_query: null, filters: { requirePhone: false, requireEmail: false, requireWebsite: false, minRating: 0, minReviews: 0, crawlWebsites: true, searchSocial: false, removeDuplicates: true, validateContacts: true }, ...stats('JOB-1042') },
    { id: 'JOB-1043', category: 'Dental Clinics', location: 'Nagpur', target: 18, status: 'Completed', raw_found: 24, unique_found: 0, duplicates_removed: 3, progress: 100, queries: [], done_queries: expandQueries('Dental Clinics', 'Nagpur').slice(0, 6), sources: [], done_sources: ['maps', 'directories', 'website'], started_at: daysAgo(1, 4), completed_at: daysAgo(1, 3), last_error: null, created_at: daysAgo(1, 4), current_source: null, current_query: null, filters: { requirePhone: false, requireEmail: false, requireWebsite: false, minRating: 0, minReviews: 0, crawlWebsites: true, searchSocial: false, removeDuplicates: true, validateContacts: true }, ...stats('JOB-1043') },
  ];
  for (const j of jobObjs) j.unique_found = leads.filter((l) => l.job_id === j.id).length;

  let logs: LogEntry[] = [];
  logs = mkLog(logs, null, 'system', null, 'boot', 'INFO', 'Engine started · SQLite browser store attached · 6 source adapters registered');
  logs = mkLog(logs, 'JOB-1043', 'Google Maps', 'dental clinics in Dharampeth, Nagpur', 'scrape', 'OK', '200 · 7 results parsed', 200, null, 7);
  logs = mkLog(logs, 'JOB-1043', 'Website Crawler', null, 'enrich', 'WARN', 'robots.txt disallows /contact on smilecraft.in — skipped politely', null, null, null);
  logs = mkLog(logs, 'JOB-1042', 'LinkedIn Public', 'restaurants in Baner, Pune', 'scrape', 'WARN', '403 auth challenge — source marked unavailable, partial data saved', 403);
  logs = mkLog(logs, 'JOB-1041', 'Business Directories', 'gyms in Koramangala, Bengaluru', 'scrape', 'WARN', '429 Too Many Requests — Retry-After 45s respected, domain cooled down', 429, 1);
  logs = mkLog(logs, 'JOB-1043', 'orchestrator', null, 'finalize', 'INFO', 'Dedupe pass: 3 records merged (phone + name·city keys)');

  return {
    tick: 0,
    engineOn: true,
    leads,
    jobs: jobObjs,
    retry: [
      { id: uid('rt'), job_id: 'JOB-1041', domain: 'justdial.com', source: 'Business Directories', query: 'fitness centers in HSR Layout, Bengaluru', retry_count: 2, next_retry_at: new Date(Date.now() - 60000).toISOString(), last_http_status: 429, last_error: 'Too Many Requests — Retry-After honored', status: 'Waiting' },
      { id: uid('rt'), job_id: 'JOB-1042', domain: 'instagram.com', source: 'Instagram Public', query: 'restaurants in Kothrud, Pune', retry_count: 5, next_retry_at: daysAgo(3), last_http_status: 403, last_error: 'Login wall — gave up after 5 retries', status: 'Dead' },
    ],
    logs,
    sources: mkSources(),
    exports: [{ id: uid('ex'), ts: daysAgo(1, 2), kind: 'Excel', filename: `leads_export_${new Date(Date.now() - 86400000).toISOString().slice(0, 10)}.xlsx`, rows: 74, note: '7 sheets · filters applied' }],
    settings: defaultSettings(),
    toasts: [],
    domainHeat: {},
  };
};

/* ---------------- tick engine ---------------- */

const recount = (leads: Lead[], job: Job): Job => {
  const own = leads.filter((l) => l.job_id === job.id);
  return {
    ...job,
    unique_found: own.length,
    phones_found: own.filter((l) => normalizePhone(l.phone)).length,
    emails_found: own.filter((l) => normalizeEmail(l.email)).length,
    websites_found: own.filter((l) => normalizeUrl(l.website)).length,
    social_profiles_found: own.filter(hasSocial).length,
    verified_found: own.filter((l) => l.verification_status === 'Verified').length,
    excellent_found: own.filter((l) => l.lead_score >= 90).length,
    progress: Math.min(100, Math.round((own.length / Math.max(1, job.target)) * 100)),
  };
};

const tick = (st: AppState): AppState => {
  const now = Date.now();
  const rng = mulberry32(st.tick * 7919 + 17);
  let { leads, logs, toasts, sources, retry, domainHeat } = st;
  const jobs = st.jobs.map((j) => ({ ...j, sources: j.sources.map((s) => ({ ...s })) }));
  sources = sources.map((s) => ({ ...s }));
  retry = retry.map((r) => ({ ...r }));
  logs = [...logs];
  domainHeat = { ...domainHeat };
  leads = leads.map((l) => ({ ...l }));
  const tickN = st.tick + 1;

  /* 1 · clear expired cooldowns */
  for (const s of sources) {
    if (s.status === 'Rate Limited' && s.cooldown_until && s.cooldown_until <= now) {
      s.status = 'Available'; s.cooldown_until = null;
      logs = mkLog(logs, null, s.name, null, 'cooldown', 'INFO', `${s.name} cooldown elapsed — requests resumed`);
    }
  }

  /* 2 · retry queue */
  for (const r of retry) {
    if (r.status !== 'Waiting' || new Date(r.next_retry_at).getTime() > now) continue;
    const src = sources.find((s) => s.name === r.source);
    if (chance(rng, 0.72)) {
      r.status = 'Resolved';
      if (src) { src.requests += 1; src.last_http = 200; }
      logs = mkLog(logs, r.job_id, r.source, r.query, 'retry', 'OK', `Retry #${r.retry_count + 1} succeeded · 200`, 200, r.retry_count + 1);
      toasts = toast(toasts, 'success', `Retry resolved · ${r.domain} responded 200`);
    } else {
      r.retry_count += 1;
      if (r.retry_count >= st.settings.maxRetries) {
        r.status = 'Dead';
        if (src) { src.blocked += 1; src.last_http = r.last_http_status; }
        logs = mkLog(logs, r.job_id, r.source, r.query, 'retry', 'ERROR', `Gave up on ${r.domain} after ${r.retry_count} retries (${r.last_http_status})`, r.last_http_status, r.retry_count);
      } else {
        const delay = backoffDelay(r.retry_count, st.settings.minRetryDelay, rng) / COMPRESSION;
        r.next_retry_at = new Date(now + delay * 1000).toISOString();
        logs = mkLog(logs, r.job_id, r.source, r.query, 'retry', 'WARN', `Retry #${r.retry_count} failed · backoff ${Math.round(delay * COMPRESSION)}s (+jitter)`, r.last_http_status, r.retry_count);
      }
    }
  }

  /* 3 · run active job */
  let job = jobs.find((j) => j.status === 'Queued');
  if (job) {
    job.status = 'Running';
    job.started_at = isoNow();
    job.queries = expandQueries(job.category, job.location);
    job.sources = (['maps', 'directories', 'facebook', 'instagram', 'linkedin', 'website'] as SourceKey[]).map((k) => ({
      key: k, name: SOURCE_NAMES[k], status: 'Pending' as const, requests: 0, found: 0, blocked: 0, note: null,
    }));
    logs = mkLog(logs, job.id, 'orchestrator', null, 'start', 'INFO', `Job started · ${job.target} target · ${job.queries.length} expanded queries · ${job.category} in ${job.location}`);
    toasts = toast(toasts, 'info', `${job.id} started · ${job.queries.length} queries expanded`);
  }

  job = jobs.find((j) => j.status === 'Running');
  if (job && st.engineOn) {
    /* choose source */
    const prog = job.sources.find((s) => s.status === 'Pending' || s.status === 'Running');
    if (prog) {
      prog.status = 'Running';
      job.current_source = prog.name;
      const health = sources.find((s) => s.key === prog.key);
      const enabled = st.settings.enable[prog.key];
      const wantSocial = job.filters.searchSocial;
      const wantCrawl = job.filters.crawlWebsites;

      if (!enabled) {
        prog.status = 'Disabled'; prog.note = 'Disabled in settings (ENABLE_*=false)';
        logs = mkLog(logs, job.id, prog.name, null, 'skip', 'INFO', 'Source disabled in settings — skipped');
      } else if (prog.key === 'website' && !wantCrawl) {
        prog.status = 'Skipped'; prog.note = 'Website crawling switched off for this job';
        logs = mkLog(logs, job.id, prog.name, null, 'skip', 'INFO', 'crawl_websites=false — enrichment skipped');
      } else if ((prog.key === 'facebook' || prog.key === 'instagram' || prog.key === 'linkedin') && !wantSocial) {
        prog.status = 'Skipped'; prog.note = 'Social search switched off for this job';
        logs = mkLog(logs, job.id, prog.name, null, 'skip', 'INFO', 'search_social=false — source skipped');
      } else if (health?.status === 'Unavailable') {
        prog.status = 'Unavailable'; prog.note = health.note; prog.blocked += 1;
        logs = mkLog(logs, job.id, prog.name, null, 'skip', 'WARN', `${health.note} — continuing with other sources`);
      } else if (health?.status === 'Rate Limited') {
        prog.status = 'Pending'; // wait for cooldown, try other sources meanwhile
        const otherPending = job.sources.some((s) => s.status === 'Pending' && s.key !== prog.key);
        if (!otherPending) {
          logs = mkLog(logs, job.id, prog.name, null, 'throttle', 'WARN', `Domain cooling down — engine idling ${Math.ceil(((health.cooldown_until ?? now) - now) / 1000)}s`);
        }
      } else if (prog.key === 'website') {
        /* enrichment pass */
        const pendingLeads = leads.filter((l) => l.enrichment_status === 'Pending').slice(0, 2);
        if (pendingLeads.length === 0) {
          prog.status = 'Done'; prog.note = 'All reachable websites enriched';
          job.current_query = null;
          logs = mkLog(logs, job.id, prog.name, null, 'enrich', 'INFO', `Enrichment pass complete · ${prog.found} contact datapoints extracted`);
        } else {
          for (const l of pendingLeads) {
            const dom = normalizeUrl(l.website) ?? 'site.example';
            const last = domainHeat[dom] ?? -99;
            if (tickN - last < Math.max(1, Math.round(st.settings.minDomainDelay / (TICK_MS / 1000)))) continue;
            domainHeat[dom] = tickN;
            prog.requests += 1;
            if (health) { health.requests += 1; health.last_http = 200; }
            const res = simulateEnrichment(l, rng, st.settings.maxContactPages);
            l.enrichment_status = res.status;
            if (res.status === 'Blocked (robots)') {
              prog.blocked += 1;
              if (health) health.blocked += 1;
              logs = mkLog(logs, job.id, prog.name, null, 'enrich', 'WARN', `robots.txt disallows crawling ${dom} — skipped politely`);
              continue;
            }
            if (res.email) l.email = l.email ?? res.email;
            if (res.phone) l.phone = l.phone ?? res.phone;
            if (res.address) l.address = l.address ?? res.address;
            if (res.facebook) l.facebook_url = l.facebook_url ?? res.facebook;
            if (res.instagram) l.instagram_url = l.instagram_url ?? res.instagram;
            if (res.linkedin) l.linkedin_url = l.linkedin_url ?? res.linkedin;
            if (res.other) l.other_social_urls = l.other_social_urls ?? res.other;
            if (res.status === 'Enriched') l.website_verified = chance(rng, 0.8);
            l.lead_score = scoreLead(l);
            l.verification_status = verifyLead(l);
            l.updated_at = isoNow();
            const gained = [res.email, res.phone, res.facebook, res.instagram, res.linkedin].filter(Boolean).length;
            prog.found += gained;
            if (health) health.found += gained;
            logs = mkLog(logs, job.id, prog.name, null, 'enrich', 'OK', `200 · crawled ${res.pagesCrawled}/${st.settings.maxContactPages} pages on ${dom} · +${gained} datapoints · score ${l.lead_score}`, 200, null, gained);
          }
        }
      } else if (prog.key === 'facebook' || prog.key === 'instagram' || prog.key === 'linkedin') {
        /* public social pass — high block probability, fail gracefully */
        const q = job.queries.shift();
        if (!q) { prog.status = 'Done'; job.current_query = null; }
        else {
          job.current_query = q;
          job.done_queries.push(q);
          prog.requests += 1;
          if (health) { health.requests += 1; }
          const blockP = prog.key === 'linkedin' ? 0.55 : prog.key === 'instagram' ? 0.4 : 0.3;
          if (chance(rng, blockP)) {
            prog.status = 'Unavailable';
            prog.blocked += 1;
            prog.note = 'Login wall / CAPTCHA detected — skipped per compliance';
            if (health) { health.status = 'Unavailable'; health.blocked += 1; health.last_http = 403; health.note = prog.note; }
            logs = mkLog(logs, job.id, prog.name, q, 'scrape', 'WARN', '403 · access requires login/CAPTCHA — no bypass attempted, source marked unavailable', 403);
            toasts = toast(toasts, 'warn', `${prog.name} blocked (login wall) — skipped, other sources continue`);
          } else {
            health!.last_http = 200;
            const n = rint(rng, 0, 2);
            for (let i = 0; i < n; i++) {
              const area = q.split(' in ')[1]?.split(',')[0];
              const raw = generateRecord(job.category, job.location, prog.key, rng, area, null);
              const slugName = raw.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16);
              if (prog.key === 'facebook') raw.facebook_url = `facebook.com/${slugName}`;
              if (prog.key === 'instagram') raw.instagram_url = `instagram.com/${slugName}`;
              if (prog.key === 'linkedin') raw.linkedin_url = `linkedin.com/company/${slugName}`;
              raw.job_id = job.id;
              job.raw_found += 1;
              leads.push(finalizeLead(raw));
            }
            prog.found += n;
            if (health) health.found += n;
            logs = mkLog(logs, job.id, prog.name, q, 'scrape', 'OK', `200 · public page parsed · ${n} profile(s)`, 200, null, n);
          }
        }
      } else {
        /* maps & directories: query-based collection */
        const q = job.queries.shift();
        if (!q) { prog.status = 'Done'; prog.note = 'All queries processed'; job.current_query = null; }
        else {
          job.current_query = q;
          const dom = prog.key === 'maps' ? 'maps.google.com' : pick(rng, ['justdial.com', 'indiamart.com', 'sulekha.com']);
          const last = domainHeat[dom] ?? -99;
          if (tickN - last < Math.max(1, Math.round(st.settings.minDomainDelay / (TICK_MS / 1000)))) {
            job.queries.unshift(q);
            prog.status = 'Pending';
          } else {
            domainHeat[dom] = tickN;
            job.done_queries.push(q);
            prog.requests += 1;
            if (health) { health.requests += 1; }
            const r429 = chance(rng, prog.key === 'maps' ? 0.12 : 0.1);
            const r5xx = !r429 && chance(rng, 0.06);
            if (r429 || r5xx) {
              const code = r429 ? 429 : pick(rng, [500, 502, 503, 504]);
              if (health) { health.last_http = code; }
              if (r429) {
                const cool = st.settings.domainCooldownSeconds / COMPRESSION;
                if (health) { health.status = 'Rate Limited'; health.cooldown_until = now + cool * 1000; health.blocked += 1; }
                logs = mkLog(logs, job.id, prog.name, q, 'scrape', 'WARN', `429 Too Many Requests on ${dom} — Retry-After respected, domain cooled ${st.settings.domainCooldownSeconds}s`, 429, null, 0);
                toasts = toast(toasts, 'warn', `429 on ${dom} — cooled down ${st.settings.domainCooldownSeconds}s, continuing elsewhere`);
              } else {
                logs = mkLog(logs, job.id, prog.name, q, 'scrape', 'WARN', `${code} from ${dom} — queued for retry with exponential backoff`, code);
              }
              retry = [...retry, {
                id: uid('rt'), job_id: job.id, domain: dom, source: prog.name, query: q,
                retry_count: 0,
                next_retry_at: new Date(now + (st.settings.minRetryDelay / COMPRESSION) * 1000).toISOString(),
                last_http_status: code, last_error: r429 ? 'Too Many Requests — Retry-After honored' : 'Temporary server error',
                status: 'Waiting',
              }];
              prog.blocked += 1;
            } else {
              if (health) health.last_http = 200;
              const area = q.split(' in ')[1]?.split(',')[0];
              const batch = rint(rng, prog.key === 'maps' ? 6 : 4, prog.key === 'maps' ? 13 : 8);
              let added = 0, dupes = 0;
              for (let i = 0; i < batch; i++) {
                job.raw_found += 1;
                const dupeSeed = chance(rng, 0.12) && leads.length > 0 ? leads[rint(rng, 0, leads.length - 1)] : null;
                let raw = generateRecord(job.category, job.location, prog.key, rng, area, dupeSeed);
                raw.job_id = job.id;
                raw = finalizeLead(raw);
                const f = job.filters;
                const passes =
                  (!f.requirePhone || raw.phone) && (!f.requireEmail || raw.email) && (!f.requireWebsite || raw.website) &&
                  (f.minRating <= 0 || (raw.rating !== null && raw.rating >= f.minRating)) &&
                  (f.minReviews <= 0 || (raw.review_count !== null && raw.review_count >= f.minReviews));
                if (!passes) continue;
                raw.enrichment_status = raw.website && f.crawlWebsites ? 'Pending' : 'Not Needed';
                const dup = f.removeDuplicates ? findDuplicate(leads, raw) : undefined;
                if (dup) {
                  Object.assign(dup, mergeLead(dup, raw));
                  job.duplicates_removed += 1;
                  dupes += 1;
                } else {
                  leads.push(raw);
                  added += 1;
                }
              }
              prog.found += added;
              if (health) health.found += added;
              logs = mkLog(logs, job.id, prog.name, q, 'scrape', 'OK', `200 · ${batch} listings parsed · ${added} unique stored · ${dupes} duplicates merged`, 200, null, added);
            }
          }
        }
      }
    }

    /* completion & target checks */
    const updated = recount(leads, jobs.find((j) => j.id === job!.id)!);
    Object.assign(job, updated);
    const allDone = job.sources.every((s) => ['Done', 'Unavailable', 'Disabled', 'Skipped'].includes(s.status));
    const queriesLeft = job.queries.length > 0;
    const activeSource = job.sources.find((s) => s.status === 'Running' || s.status === 'Pending');
    if (updated.unique_found >= updated.target) {
      job.status = 'Completed'; job.completed_at = isoNow(); job.current_query = null; job.current_source = null;
      logs = mkLog(logs, job.id, 'orchestrator', null, 'complete', 'INFO', `Target reached · ${updated.unique_found}/${updated.target} unique verified leads · duplicates removed: ${updated.duplicates_removed}`);
      toasts = toast(toasts, 'success', `${job.id} completed · ${updated.unique_found} unique leads (target ${updated.target})`);
    } else if (allDone || !activeSource || !queriesLeft) {
      job.status = 'Partial'; job.completed_at = isoNow(); job.current_query = null; job.current_source = null;
      job.last_error = `Queries exhausted — stopped honestly at ${updated.unique_found}/${updated.target}. No leads fabricated.`;
      logs = mkLog(logs, job.id, 'orchestrator', null, 'complete', 'WARN', `Partial · ${updated.unique_found}/${updated.target} — search combinations exhausted, refusing to fabricate leads`);
      toasts = toast(toasts, 'warn', `${job.id} finished partial · ${updated.unique_found}/${updated.target} (no fabrication)`);
    }
  }

  /* cap retry list & persist-friendly return */
  retry = retry.slice(-60);
  return { ...st, tick: tickN, leads, jobs, logs, toasts, sources, retry, domainHeat };
};

/* ---------------- reducer ---------------- */

const reducer = (st: AppState, a: Action): AppState => {
  switch (a.type) {
    case 'TICK': return tick(st);
    case 'START_JOB': {
      const job: Job = {
        id: `JOB-${1044 + st.jobs.length}`,
        category: a.category, location: a.location, target: a.target, filters: a.filters,
        status: 'Queued', raw_found: 0, unique_found: 0, duplicates_removed: 0,
        phones_found: 0, emails_found: 0, websites_found: 0, social_profiles_found: 0,
        verified_found: 0, excellent_found: 0, current_source: null, current_query: null,
        progress: 0, queries: [], done_queries: [], sources: [], done_sources: [],
        started_at: null, completed_at: null, last_error: null, created_at: isoNow(),
      };
      return {
        ...st, jobs: [job, ...st.jobs],
        logs: mkLog(st.logs, job.id, 'orchestrator', null, 'queue', 'INFO', `Job queued · ${a.category} · ${a.location} · target ${a.target}`),
        toasts: toast(st.toasts, 'info', `${job.id} queued · expanding queries…`),
      };
    }
    case 'PAUSE_JOB':
      return {
        ...st,
        jobs: st.jobs.map((j) => (j.id === a.id && j.status === 'Running' ? { ...j, status: 'Paused' } : j)),
        logs: mkLog(st.logs, a.id, 'orchestrator', null, 'pause', 'INFO', 'Job paused — collected data preserved for resume'),
      };
    case 'RESUME_JOB':
      return {
        ...st,
        jobs: st.jobs.map((j) => (j.id === a.id && (j.status === 'Paused' || j.status === 'Stopped') ? { ...j, status: 'Running', completed_at: null } : j)),
        logs: mkLog(st.logs, a.id, 'orchestrator', null, 'resume', 'INFO', 'Job resumed — continuing from saved queries & sources'),
        toasts: toast(st.toasts, 'info', `${a.id} resumed from checkpoint`),
      };
    case 'STOP_JOB':
      return {
        ...st,
        jobs: st.jobs.map((j) => (j.id === a.id && (j.status === 'Running' || j.status === 'Paused' || j.status === 'Queued') ? { ...j, status: 'Stopped', completed_at: isoNow(), current_query: null } : j)),
        logs: mkLog(st.logs, a.id, 'orchestrator', null, 'stop', 'INFO', 'Job stopped by user — partial data kept'),
      };
    case 'RETRY_FAILED': {
      const nowIso = isoNow();
      return {
        ...st,
        retry: st.retry.map((r) => (r.status === 'Dead' || r.status === 'Waiting' ? { ...r, status: 'Waiting', next_retry_at: nowIso, retry_count: 0 } : r)),
        sources: st.sources.map((s) => (s.status === 'Unavailable' ? { ...s, status: 'Available', note: 'Manual retry — will stop again if blocked' } : s)),
        logs: mkLog(st.logs, null, 'retry', null, 'retry-failed', 'INFO', 'Retry-failed triggered · queued items reset, unavailable sources re-armed'),
        toasts: toast(st.toasts, 'info', 'Failed sources re-armed · retry queue reset'),
      };
    }
    case 'SET_ENGINE':
      return { ...st, engineOn: a.on, logs: mkLog(st.logs, null, 'system', null, 'engine', 'INFO', a.on ? 'Engine resumed' : 'Engine paused by user') };
    case 'SET_SETTINGS':
      return { ...st, settings: { ...st.settings, ...a.patch }, logs: mkLog(st.logs, null, 'system', null, 'config', 'INFO', `Settings updated · ${Object.keys(a.patch).join(', ')}`) };
    case 'TOGGLE_SOURCE': {
      const on = !st.settings.enable[a.key];
      return {
        ...st,
        settings: { ...st.settings, enable: { ...st.settings.enable, [a.key]: on } },
        sources: st.sources.map((s) => (s.key === a.key ? { ...s, status: on ? 'Available' : 'Disabled', note: on ? 'Re-enabled' : 'Disabled in settings' } : s)),
        logs: mkLog(st.logs, null, 'system', null, 'config', 'INFO', `${SOURCE_NAMES[a.key]} ${on ? 'enabled' : 'disabled'} (ENABLE_${a.key.toUpperCase()}=${on})`),
      };
    }
    case 'LOG_EXPORT':
      return {
        ...st,
        exports: [{ id: uid('ex'), ts: isoNow(), kind: a.kind, filename: a.filename, rows: a.rows, note: a.note }, ...st.exports].slice(0, 30),
        logs: mkLog(st.logs, null, 'export', null, 'export', 'INFO', `${a.kind} exported → ${a.filename} (${a.rows} rows)`),
      };
    case 'RESET':
      return buildSeed();
    case 'TOAST':
      return { ...st, toasts: toast(st.toasts, a.tone, a.text) };
    case 'DISMISS_TOAST':
      return { ...st, toasts: st.toasts.filter((t) => t.id !== a.id) };
    default:
      return st;
  }
};

/* ---------------- context ---------------- */

const Ctx = createContext<{ state: AppState; dispatch: Dispatch<Action> } | null>(null);

const load = (): AppState => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.leads) && parsed.settings) {
        return { ...parsed, toasts: [], jobs: parsed.jobs.map((j) => (j.status === 'Running' || j.status === 'Queued' ? { ...j, status: 'Paused' } : j)) };
      }
    }
  } catch { /* corrupted storage → reseed */ }
  return buildSeed();
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    const t = setInterval(() => dispatch({ type: 'TICK' }), TICK_MS);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const h = setTimeout(() => {
      try { localStorage.setItem(LS_KEY, JSON.stringify({ ...state, toasts: [] })); } catch { /* quota */ }
    }, 400);
    return () => clearTimeout(h);
  }, [state]);
  return <Ctx.Provider value={{ state, dispatch }}>{children}</Ctx.Provider>;
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore outside provider');
  return c;
}
