export type CrmStatus =
  | 'New' | 'Qualified' | 'Contacted' | 'Follow-up' | 'Interested'
  | 'Meeting Scheduled' | 'Proposal Sent' | 'Negotiation' | 'Won' | 'Lost'
  | 'Not Interested' | 'Invalid';

export type Quality = 'Hot' | 'High' | 'Medium' | 'Low';
export type Verification = 'Verified' | 'Partially Verified' | 'Unverified' | 'Invalid';
export type Channel = 'Email' | 'WhatsApp';
export type CampaignStatus = 'Draft' | 'Active' | 'Paused' | 'Completed' | 'Stopped';
export type JobStatus = 'Queued' | 'Running' | 'Paused' | 'Completed' | 'Stopped' | 'Failed';
export type Intent =
  | 'Interested' | 'Not Interested' | 'Need More Info' | 'Call Me' | 'Meeting Request'
  | 'Already Have Provider' | 'Wrong Contact' | 'Out of Office' | 'Unsubscribe' | 'Unknown';

export interface User {
  id: string;
  name: string;
  role: 'Admin' | 'Sales';
  email: string;
  color: string;
}

export interface Lead {
  id: string;
  business_name: string;
  category: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string;
  state: string;
  rating: number | null;
  review_count: number | null;
  facebook: string | null;
  instagram: string | null;
  linkedin: string | null;
  source: string;
  source_url: string;
  description: string | null;
  lead_score: number;
  lead_quality: Quality;
  verification_status: Verification;
  crm_status: CrmStatus;
  assigned_to: string | null;
  do_not_contact: boolean;
  messages_sent_count: number;
  followup_count: number;
  last_contacted_at: string | null;
  next_followup_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  lead_id: string;
  ts: string;
  type: 'created' | 'scored' | 'enriched' | 'status' | 'message' | 'reply' | 'note' | 'assign' | 'followup' | 'task' | 'system';
  text: string;
  user: string | null;
}

export interface Note {
  id: string;
  lead_id: string;
  ts: string;
  text: string;
  user: string;
}

export interface Message {
  id: string;
  lead_id: string;
  campaign_id: string | null;
  channel: Channel;
  subject: string;
  body: string;
  status: 'Sent' | 'Delivered' | 'Failed';
  stage: number;
  sent_at: string;
  has_reply: boolean;
}

export interface Reply {
  id: string;
  message_id: string;
  lead_id: string;
  campaign_id: string | null;
  sender: string;
  text: string;
  received_at: string;
  intent: Intent;
  confidence: number;
  action: string;
  processed: boolean;
  auto: boolean;
}

export interface FollowUp {
  id: string;
  lead_id: string;
  campaign_id: string | null;
  stage: number;
  channel: Channel;
  due_at: string;
  status: 'Pending' | 'Done' | 'Cancelled';
  note: string | null;
}

export interface Task {
  id: string;
  lead_id: string | null;
  title: string;
  description: string | null;
  assigned_to: string;
  due_date: string | null;
  priority: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'Done';
  created_at: string;
}

export interface Campaign {
  id: string;
  name: string;
  category: string;
  location: string;
  min_score: number;
  channel: 'Email' | 'WhatsApp' | 'Both';
  template: string;
  subject: string;
  daily_limit: number;
  status: CampaignStatus;
  enrolled: number;
  sent: number;
  failed: number;
  replies: number;
  interested: number;
  sent_lead_ids: string[];
  start_date: string;
  created_at: string;
}

export interface GenFilters {
  hasPhone: boolean;
  hasEmail: boolean;
  hasWebsite: boolean;
  minRating: number;
  minReviews: number;
  crawlWebsites: boolean;
  verifyContacts: boolean;
}

export interface Job {
  id: string;
  type: 'Lead Scrape' | 'Website Enrichment' | 'Campaign Send' | 'Export';
  category: string;
  location: string;
  target: number;
  filters: GenFilters;
  status: JobStatus;
  raw: number;
  unique: number;
  verified: number;
  emails: number;
  phones: number;
  queue: string[];
  done_queries: string[];
  current_query: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  error: string | null;
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  condition: string;
  actions: string;
  enabled: boolean;
  fired: number;
}

export interface LogEntry {
  id: string;
  ts: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'EVENT' | 'JOB';
  module: string;
  text: string;
}

export interface Notification {
  id: string;
  ts: string;
  kind: 'hot' | 'reply' | 'meeting' | 'alert' | 'system';
  text: string;
  read: boolean;
}

export interface ScoreWeights {
  phone: number;
  email: number;
  website: number;
  address: number;
  category: number;
  location: number;
  rating: number;
  reviews: number;
  websiteVerified: number;
  contactPage: number;
}

export interface Settings {
  engineOn: boolean;
  maxFollowups: number;
  maxMessagesPerLead: number;
  followupIntervalMin: [number, number, number];
  emailsPerHour: number;
  whatsappPerHour: number;
  aiMode: 'Rule-based fallback' | 'OpenAI (not configured)' | 'Gemini (not configured)';
  company: string;
  sender: string;
  service: string;
  weights: ScoreWeights;
}

export interface AppState {
  leads: Lead[];
  activities: Activity[];
  notes: Note[];
  messages: Message[];
  replies: Reply[];
  followups: FollowUp[];
  tasks: Task[];
  campaigns: Campaign[];
  jobs: Job[];
  rules: AutomationRule[];
  logs: LogEntry[];
  notifications: Notification[];
  users: User[];
  currentUserId: string;
  settings: Settings;
  toasts: Toast[];
  seededAt: string;
}

export interface Toast {
  id: string;
  tone: 'success' | 'info' | 'warn' | 'danger';
  text: string;
}

export const CRM_STATUSES: CrmStatus[] = [
  'New', 'Qualified', 'Contacted', 'Follow-up', 'Interested', 'Meeting Scheduled',
  'Proposal Sent', 'Negotiation', 'Won', 'Lost', 'Not Interested', 'Invalid',
];

export const PIPELINE_COLUMNS: CrmStatus[] = [
  'New', 'Qualified', 'Contacted', 'Follow-up', 'Interested',
  'Meeting Scheduled', 'Proposal Sent', 'Negotiation', 'Won', 'Lost',
];

export const STATUS_TONE: Record<CrmStatus, string> = {
  'New': 'blue', 'Qualified': 'cyan', 'Contacted': 'violet', 'Follow-up': 'amber',
  'Interested': 'green', 'Meeting Scheduled': 'teal', 'Proposal Sent': 'indigo',
  'Negotiation': 'orange', 'Won': 'green', 'Lost': 'red', 'Not Interested': 'slate', 'Invalid': 'slate',
};

export const QUALITY_TONE: Record<Quality, string> = {
  Hot: 'red', High: 'amber', Medium: 'blue', Low: 'slate',
};

export const VERIFY_TONE: Record<Verification, string> = {
  'Verified': 'green', 'Partially Verified': 'amber', 'Unverified': 'slate', 'Invalid': 'red',
};

export const INTENT_TONE: Record<Intent, string> = {
  'Interested': 'green', 'Call Me': 'teal', 'Meeting Request': 'cyan', 'Need More Info': 'blue',
  'Out of Office': 'slate', 'Unknown': 'slate', 'Already Have Provider': 'orange',
  'Wrong Contact': 'orange', 'Not Interested': 'red', 'Unsubscribe': 'red',
};

export const SOURCES = ['Google Maps', 'Justdial', 'IndiaMART', 'Sulekha', 'Website Crawl', 'Search Engine'];
