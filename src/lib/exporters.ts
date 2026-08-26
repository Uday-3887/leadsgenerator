import * as XLSX from 'xlsx';
import type { AppState, Lead } from './types';
import { downloadText, leadsToCSV, safePct, stamp } from './engine';

export const exportCSV = (leads: Lead[], base: string): string => {
  const file = `${base}_${stamp()}.csv`;
  downloadText(file, leadsToCSV(leads));
  return file;
};

export const exportWorkbook = (state: AppState): string => {
  const wb = XLSX.utils.book_new();
  const toSheet = (leads: Lead[], name: string) => {
    const aoa: (string | number | null)[][] = [
      ['Business Name', 'Category', 'Phone', 'Email', 'Website', 'City', 'State', 'Rating', 'Reviews', 'Score', 'Quality', 'Verification', 'CRM Status', 'Assigned', 'DNC', 'Messages', 'Last Contact', 'Created'],
      ...leads.map((l) => [
        l.business_name, l.category, l.phone, l.email, l.website, l.city, l.state, l.rating, l.review_count,
        l.lead_score, l.lead_quality, l.verification_status, l.crm_status,
        state.users.find((u) => u.id === l.assigned_to)?.name ?? '', l.do_not_contact ? 'YES' : '',
        l.messages_sent_count,
        l.last_contacted_at ? new Date(l.last_contacted_at).toLocaleDateString('en-IN') : '',
        new Date(l.created_at).toLocaleDateString('en-IN'),
      ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = aoa[0].map((_, i) => ({ wch: Math.min(34, Math.max(10, ...aoa.map((r) => String(r[i] ?? '').length + 2))) }));
    ws['!autofilter'] = { ref: `A1:R${aoa.length}` };
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  toSheet(state.leads, 'All Leads');
  toSheet(state.leads.filter((l) => l.lead_score >= 75), 'Qualified Leads');
  toSheet(state.leads.filter((l) => ['Interested', 'Meeting Scheduled'].includes(l.crm_status)), 'Interested Leads');

  const campAoa: (string | number)[][] = [
    ['Campaign', 'Status', 'Channel', 'Category', 'Location', 'Min Score', 'Daily Limit', 'Sent', 'Failed', 'Replies', 'Interested', 'Response %', 'Interest %'],
    ...state.campaigns.map((c) => [c.name, c.status, c.channel, c.category, c.location, c.min_score, c.daily_limit, c.sent, c.failed, c.replies, c.interested, safePct(c.replies, c.sent), safePct(c.interested, c.replies)]),
  ];
  const wsC = XLSX.utils.aoa_to_sheet(campAoa);
  wsC['!cols'] = campAoa[0].map((_, i) => ({ wch: Math.max(12, ...campAoa.map((r) => String(r[i] ?? '').length + 2)) }));
  XLSX.utils.book_append_sheet(wb, wsC, 'Campaign Results');

  const fuAoa: (string | number | null)[][] = [
    ['Lead', 'Stage', 'Channel', 'Due', 'Status', 'Note'],
    ...state.followups.map((f) => [
      state.leads.find((l) => l.id === f.lead_id)?.business_name ?? f.lead_id, f.stage, f.channel,
      new Date(f.due_at).toLocaleString('en-IN'), f.status, f.note,
    ]),
  ];
  const wsF = XLSX.utils.aoa_to_sheet(fuAoa);
  wsF['!cols'] = fuAoa[0].map((_, i) => ({ wch: Math.max(14, ...fuAoa.map((r) => String(r[i] ?? '').length + 2)) }));
  XLSX.utils.book_append_sheet(wb, wsF, 'Follow-ups');

  const sumAoa: (string | number)[][] = [
    ['Metric', 'Value'],
    ['Total Leads', state.leads.length],
    ['Hot Leads (90+)', state.leads.filter((l) => l.lead_score >= 90).length],
    ['Qualified (75+)', state.leads.filter((l) => l.lead_score >= 75).length],
    ['Messages Sent', state.messages.length],
    ['Replies Received', state.replies.length],
    ['Reply Rate %', safePct(state.replies.length, state.messages.length)],
    ['Interested + Meetings', state.leads.filter((l) => ['Interested', 'Meeting Scheduled'].includes(l.crm_status)).length],
    ['Won Deals', state.leads.filter((l) => l.crm_status === 'Won').length],
    ['Lost', state.leads.filter((l) => l.crm_status === 'Lost').length],
    ['Do-Not-Contact', state.leads.filter((l) => l.do_not_contact).length],
    ['Pending Follow-ups', state.followups.filter((f) => f.status === 'Pending').length],
  ];
  const wsS = XLSX.utils.aoa_to_sheet(sumAoa);
  wsS['!cols'] = [{ wch: 28 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsS, 'Summary');

  const file = `business_automation_report_${stamp()}.xlsx`;
  XLSX.writeFile(wb, file);
  return file;
};
