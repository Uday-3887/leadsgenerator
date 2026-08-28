export type Verification = 'Verified' | 'Partially Verified' | 'Unverified' | 'Invalid';
export type EnrichmentStatus = 'Not Needed' | 'Pending' | 'Enriched' | 'No Contact Page' | 'Blocked (robots)' | 'Failed';
export type ScoreBand = 'Excellent' | 'Good' | 'Medium' | 'Incomplete';
export type SourceKey = 'maps' | 'directories' | 'facebook' | 'instagram' | 'linkedin' | 'website';
export type SourceHealth = 'Available' | 'Rate Limited' | 'Unavailable' | 'Disabled';
export type JobStatus = 'Queued' | 'Running' | 'Paused' | 'Completed' | 'Partial' | 'Failed' | 'Stopped';

export interface Lead {
  id: string;
  job_id: string | null;
  business_name: string;
  category: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string;
  state: string;
  postal_code: string | null;
  country: string;
  rating: number | null;
  review_count: number | null;
  google_maps_url: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
  other_social_urls: string | null;
  source_name: string;
  source_url: string;
  lead_score: number;
  verification_status: Verification;
  enrichment_status: EnrichmentStatus;
  website_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface SourceProgress {
  key: SourceKey;
  name: string;
  status: 'Pending' | 'Running' | 'Done' | 'Unavailable' | 'Disabled' | 'Skipped';
  requests: number;
  found: number;
  blocked: number;
  note: string | null;
}

export interface Job {
  id: string;
  category: string;
  location: string;
  target: number;
  filters: GenFilters;
  status: JobStatus;
  raw_found: number;
  unique_found: number;
  duplicates_removed: number;
  phones_found: number;
  emails_found: number;
  websites_found: number;
  social_profiles_found: number;
  verified_found: number;
  excellent_found: number;
  current_source: string | null;
  current_query: string | null;
  progress: number;
  queries: string[];
  done_queries: string[];
  sources: SourceProgress[];
  done_sources: SourceKey[];
  started_at: string | null;
  completed_at: string | null;
  last_error: string | null;
  created_at: string;
}

export interface GenFilters {
  requirePhone: boolean;
  requireEmail: boolean;
  requireWebsite: boolean;
  minRating: number;
  minReviews: number;
  crawlWebsites: boolean;
  searchSocial: boolean;
  removeDuplicates: boolean;
  validateContacts: boolean;
}

export interface RetryItem {
  id: string;
  job_id: string | null;
  domain: string;
  source: string;
  query: string | null;
  retry_count: number;
  next_retry_at: string;
  last_http_status: number;
  last_error: string;
  status: 'Waiting' | 'Resolved' | 'Dead';
}

export interface LogEntry {
  id: string;
  ts: string;
  job_id: string | null;
  source: string;
  query: string | null;
  action: string;
  status: 'OK' | 'INFO' | 'WARN' | 'ERROR';
  http: number | null;
  retry: number | null;
  count: number | null;
  text: string;
}

export interface SourceState {
  key: SourceKey;
  name: string;
  kind: string;
  status: SourceHealth;
  cooldown_until: number | null;
  requests: number;
  found: number;
  blocked: number;
  last_http: number | null;
  note: string;
}

export interface ExportRecord {
  id: string;
  ts: string;
  kind: 'CSV' | 'Excel';
  filename: string;
  rows: number;
  note: string;
}

export interface Settings {
  maxConcurrentRequests: number;
  maxRequestsPerDomain: number;
  minDomainDelay: number;
  requestTimeout: number;
  maxRetries: number;
  domainCooldownSeconds: number;
  minRetryDelay: number;
  maxContactPages: number;
  enable: Record<SourceKey, boolean>;
}

export interface Toast { id: string; tone: 'success' | 'info' | 'warn' | 'danger'; text: string }

export const BAND_TONE: Record<ScoreBand, string> = {
  Excellent: 'green', Good: 'amber', Medium: 'cyan', Incomplete: 'slate',
};

export const VERIFY_TONE: Record<Verification, string> = {
  Verified: 'green', 'Partially Verified': 'amber', Unverified: 'slate', Invalid: 'red',
};

export const JOB_TONE: Record<JobStatus, string> = {
  Queued: 'slate', Running: 'amber', Paused: 'cyan', Completed: 'green',
  Partial: 'orange', Failed: 'red', Stopped: 'violet',
};

export const HEALTH_TONE: Record<SourceHealth, string> = {
  Available: 'green', 'Rate Limited': 'amber', Unavailable: 'red', Disabled: 'slate',
};

export const ENRICH_TONE: Record<EnrichmentStatus, string> = {
  'Not Needed': 'slate', Pending: 'cyan', Enriched: 'green',
  'No Contact Page': 'amber', 'Blocked (robots)': 'red', Failed: 'red',
};

export const SOURCE_ORDER: SourceKey[] = ['maps', 'directories', 'facebook', 'instagram', 'linkedin', 'website'];

export const SOURCE_NAMES: Record<SourceKey, string> = {
  maps: 'Google Maps',
  directories: 'Business Directories',
  facebook: 'Facebook Public',
  instagram: 'Instagram Public',
  linkedin: 'LinkedIn Public',
  website: 'Website Crawler',
};
