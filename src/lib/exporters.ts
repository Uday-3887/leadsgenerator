import * as XLSX from 'xlsx';
import type { Lead } from './types';
import { downloadText, escCSV, fmtDateTime, hasSocial, normalizeEmail, normalizePhone, normalizeUrl, safePct, stamp } from './engine';
import type { AppState } from './store';

const HEADERS = [
  'Business Name', 'Category', 'Phone', 'Email', 'Website', 'Address', 'City', 'State',
  'Rating', 'Reviews', 'Facebook', 'Instagram', 'LinkedIn', 'Other Social',
  'Lead Score', 'Verification', 'Enrichment', 'Source', 'Source URL', 'Google Maps URL', 'Created',
];

const row = (l: Lead): (string | number | null)[] => [
  l.business_name, l.category, l.phone, l.email, l.website, l.address, l.city, l.state,
  l.rating, l.review_count, l.facebook_url, l.instagram_url, l.linkedin_url, l.other_social_urls,
  l.lead_score, l.verification_status, l.enrichment_status, l.source_name, l.source_url, l.google_maps_url,
  fmtDateTime(l.created_at),
];

export const exportCSV = (leads: Lead[], base: string): string => {
  const filename = `${base}_${stamp()}.csv`;
  const body = [HEADERS.map(escCSV).join(','), ...leads.map((l) => row(l).map(escCSV).join(','))].join('\n');
  downloadText(filename, body);
  return filename;
};

const sheet = (wb: XLSX.WorkBook, name: string, leads: Lead[]) => {
  const aoa = [HEADERS, ...leads.map(row)];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = HEADERS.map((h, i) => ({ wch: Math.max(10, Math.min(34, ...aoa.map((r) => String(r[i] ?? '').length + 2))) }));
  ws['!autofilter'] = { ref: `A1:${String.fromCharCode(65 + HEADERS.length - 1)}${aoa.length}` };
  XLSX.utils.book_append_sheet(wb, ws, name);
};

export const exportWorkbook = (st: AppState): string => {
  const wb = XLSX.utils.book_new();
  sheet(wb, 'All Leads', st.leads);
  sheet(wb, 'Verified Leads', st.leads.filter((l) => l.verification_status === 'Verified'));
  sheet(wb, 'With Emails', st.leads.filter((l) => normalizeEmail(l.email)));
  sheet(wb, 'With Phones', st.leads.filter((l) => normalizePhone(l.phone)));
  sheet(wb, 'With Websites', st.leads.filter((l) => normalizeUrl(l.website)));
  sheet(wb, 'Social Profiles', st.leads.filter(hasSocial));

  const sum: (string | number)[][] = [
    ['Metric', 'Value'],
    ['Total Leads', st.leads.length],
    ['Verified', st.leads.filter((l) => l.verification_status === 'Verified').length],
    ['With Email', st.leads.filter((l) => normalizeEmail(l.email)).length],
    ['With Phone', st.leads.filter((l) => normalizePhone(l.phone)).length],
    ['With Website', st.leads.filter((l) => normalizeUrl(l.website)).length],
    ['With Social Profile', st.leads.filter(hasSocial).length],
    ['Excellent (90+)', st.leads.filter((l) => l.lead_score >= 90).length],
    ['Good (75-89)', st.leads.filter((l) => l.lead_score >= 75 && l.lead_score < 90).length],
    ['Medium (55-74)', st.leads.filter((l) => l.lead_score >= 55 && l.lead_score < 75).length],
    ['Incomplete (<55)', st.leads.filter((l) => l.lead_score < 55).length],
    ['Jobs Completed', st.jobs.filter((j) => j.status === 'Completed').length],
    ['Retry Queue Open', st.retry.filter((r) => r.status === 'Waiting').length],
    ['Verified Rate %', safePct(st.leads.filter((l) => l.verification_status === 'Verified').length, st.leads.length)],
  ];
  const wsS = XLSX.utils.aoa_to_sheet(sum);
  wsS['!cols'] = [{ wch: 26 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsS, 'Summary');

  const filename = `lead_harvest_${stamp()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
};
