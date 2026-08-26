import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet, FileText, LineChart } from 'lucide-react';
import { useStore } from '../lib/store';
import { Avatar, Bars, Btn, Card, Chip, HBars, PageHead, SOLID, useCountUp } from '../components/ui';
import { downloadText, leadsToCSV, safePct, stamp } from '../lib/engine';
import type { Lead } from '../lib/types';

const PERIODS = [
  { k: '7', label: 'Last 7 Days' },
  { k: '30', label: 'Last 30 Days' },
  { k: 'all', label: 'All Time' },
];

const Metric = ({ label, value, suffix = '', tone = '#FFB224', delay = 0 }: { label: string; value: number; suffix?: string; tone?: string; delay?: number }) => {
  const v = useCountUp(value);
  return (
    <div className="anim-rise rounded-xl border border-line bg-panel/90 p-4 transition-all hover:-translate-y-0.5 hover:border-amber/40" style={{ animationDelay: `${delay}ms` }}>
      <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-faint">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular" style={{ color: tone }}>
        {v.toLocaleString('en-IN')}{suffix}
      </p>
    </div>
  );
};

export default function Reports() {
  const { state, dispatch, toast } = useStore();
  const [period, setPeriod] = useState('30');

  const cutoff = period === 'all' ? 0 : Date.now() - parseInt(period, 10) * 86400000;

  const data = useMemo(() => {
    const newLeads = state.leads.filter((l) => new Date(l.created_at).getTime() >= cutoff);
    const msgs = state.messages.filter((m) => new Date(m.sent_at).getTime() >= cutoff);
    const reps = state.replies.filter((r) => new Date(r.received_at).getTime() >= cutoff);
    const qualified = newLeads.filter((l) => ['Qualified', 'Contacted', 'Follow-up', 'Interested', 'Meeting Scheduled', 'Proposal Sent', 'Negotiation', 'Won'].includes(l.crm_status)).length;
    const interested = state.leads.filter((l) => ['Interested', 'Meeting Scheduled'].includes(l.crm_status)).length;
    const meetings = state.leads.filter((l) => l.crm_status === 'Meeting Scheduled').length;
    const won = state.leads.filter((l) => l.crm_status === 'Won').length;
    const replyRate = safePct(reps.length, msgs.length);
    const interestedRate = safePct(interested, Math.max(1, reps.length));
    const convRate = safePct(won, qualified + won);
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * 86400000);
      const key = d.toISOString().slice(0, 10);
      return {
        label: d.toLocaleDateString('en-IN', { day: 'numeric' }),
        value: state.leads.filter((l) => l.created_at.slice(0, 10) === key).length,
      };
    });
    return { newLeads, msgs, reps, qualified, interested, meetings, won, replyRate, interestedRate, convRate, days };
  }, [state, cutoff]);

  const exportCSV = (rows: Lead[], name: string) => {
    const file = `${name}_${stamp()}.csv`;
    downloadText(file, leadsToCSV(rows));
    toast('success', `${rows.length} rows → ${file}`);
    dispatch({ type: 'TOAST', tone: 'info', text: 'Export logged to system logs' });
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const toSheet = (leads: Lead[], name: string) => {
      const aoa: (string | number | null)[][] = [
        ['Business Name', 'Category', 'Phone', 'Email', 'Website', 'City', 'Rating', 'Reviews', 'Score', 'Quality', 'Verification', 'CRM Status', 'Assigned', 'DNC', 'Messages', 'Created'],
        ...leads.map((l) => [
          l.business_name, l.category, l.phone, l.email, l.website, l.city, l.rating, l.review_count,
          l.lead_score, l.lead_quality, l.verification_status, l.crm_status,
          state.users.find((u) => u.id === l.assigned_to)?.name ?? '', l.do_not_contact ? 'YES' : '',
          l.messages_sent_count, new Date(l.created_at).toLocaleDateString('en-IN'),
        ]),
      ];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = aoa[0].map((h, i) => ({ wch: Math.max(10, ...aoa.map((r) => String(r[i] ?? '').length + 2)) }));
      ws['!autofilter'] = { ref: `A1:${String.fromCharCode(65 + aoa[0].length - 1)}${aoa.length}` };
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    toSheet(state.leads, 'All Leads');
    toSheet(state.leads.filter((l) => l.lead_score >= 75), 'Qualified Leads');
    toSheet(state.leads.filter((l) => ['Interested', 'Meeting Scheduled'].includes(l.crm_status)), 'Interested Leads');

    const campAoa: (string | number)[][] = [
      ['Campaign', 'Status', 'Channel', 'Sent', 'Failed', 'Replies', 'Interested', 'Response %', 'Interest %'],
      ...state.campaigns.map((c) => [c.name, c.status, c.channel, c.sent, c.failed, c.replies, c.interested, safePct(c.replies, c.sent), safePct(c.interested, c.replies)]),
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
    wsF['!cols'] = fuAoa[0].map((_, i) => ({ wch: Math.max(12, ...fuAoa.map((r) => String(r[i] ?? '').length + 2)) }));
    XLSX.utils.book_append_sheet(wb, wsF, 'Follow-ups');

    const sumAoa: (string | number)[][] = [
      ['Metric', 'Value'],
      ['Total Leads', state.leads.length],
      ['Qualified (score ≥ 75)', state.leads.filter((l) => l.lead_score >= 75).length],
      ['Messages Sent', state.messages.length],
      ['Replies', state.replies.length],
      ['Reply Rate %', safePct(state.replies.length, state.messages.length)],
      ['Interested', state.leads.filter((l) => ['Interested', 'Meeting Scheduled'].includes(l.crm_status)).length],
      ['Meetings Scheduled', state.leads.filter((l) => l.crm_status === 'Meeting Scheduled').length],
      ['Won Deals', state.leads.filter((l) => l.crm_status === 'Won').length],
      ['Do-Not-Contact', state.leads.filter((l) => l.do_not_contact).length],
    ];
    const wsS = XLSX.utils.aoa_to_sheet(sumAoa);
    wsS['!cols'] = [{ wch: 28 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, wsS, 'Summary');

    XLSX.writeFile(wb, `business_automation_report_${stamp()}.xlsx`);
    toast('success', 'Excel workbook downloaded · 6 sheets · filters applied');
  };

  const campRows = state.campaigns.map((c) => ({
    c,
    won: state.leads.filter((l) => l.crm_status === 'Won' && l.category === c.category && l.city === c.location).length,
  }));

  return (
    <div>
      <PageHead title="Reports" sub="Conversion metrics with safe division · daily & weekly business summaries">
        <div className="flex overflow-hidden rounded-lg border border-line">
          {PERIODS.map((p) => (
            <button key={p.k} onClick={() => setPeriod(p.k)}
              className={`focusable px-3.5 py-1.5 text-xs font-bold transition-colors ${period === p.k ? 'bg-amber text-[#1a1200]' : 'bg-panel2 text-muted hover:text-ink'}`}>
              {p.label}
            </button>
          ))}
        </div>
      </PageHead>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Metric label="Leads Generated" value={data.newLeads.length} tone={SOLID.cyan} delay={0} />
        <Metric label="Qualified" value={data.qualified} tone={SOLID.amber} delay={40} />
        <Metric label="Messages Sent" value={data.msgs.length} tone={SOLID.blue} delay={80} />
        <Metric label="Reply Rate" value={data.replyRate} suffix="%" tone={SOLID.violet} delay={120} />
        <Metric label="Interested Rate" value={data.interestedRate} suffix="%" tone={SOLID.green} delay={160} />
        <Metric label="Meetings" value={data.meetings} tone={SOLID.teal} delay={200} />
        <Metric label="Conversion" value={data.convRate} suffix="%" tone={SOLID.green} delay={240} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Leads per Day" action={<Chip tone="cyan"><LineChart size={11} /> last 14 days</Chip>}>
          <Bars data={data.days} color="#4CC9F0" h={120} />
        </Card>

        <Card title="Campaign Performance" pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-linesoft text-[10px] uppercase tracking-wider text-faint">
                  <th className="px-4 py-2.5 font-bold">Campaign</th>
                  <th className="px-2 py-2.5 font-bold">Sent</th>
                  <th className="px-2 py-2.5 font-bold">Replies</th>
                  <th className="px-2 py-2.5 font-bold">Interested</th>
                  <th className="px-2 py-2.5 font-bold">Won</th>
                  <th className="px-2 py-2.5 font-bold">Response</th>
                  <th className="px-4 py-2.5 font-bold">Conv.</th>
                </tr>
              </thead>
              <tbody>
                {campRows.map(({ c, won }) => (
                  <tr key={c.id} className="border-b border-linesoft/60 hover:bg-panel2/50">
                    <td className="px-4 py-2.5">
                      <p className="font-bold text-ink">{c.name}</p>
                      <p className="text-[10px] font-semibold text-faint">{c.status} · {c.channel}</p>
                    </td>
                    <td className="px-2 py-2.5 tabular text-muted">{c.sent}</td>
                    <td className="px-2 py-2.5 tabular text-muted">{c.replies}</td>
                    <td className="px-2 py-2.5 font-bold tabular text-emerald-300">{c.interested}</td>
                    <td className="px-2 py-2.5 font-bold tabular text-ink">{won}</td>
                    <td className="px-2 py-2.5"><Chip tone={safePct(c.replies, c.sent) >= 10 ? 'green' : 'slate'}>{safePct(c.replies, c.sent)}%</Chip></td>
                    <td className="px-4 py-2.5 font-bold tabular text-amber-300">{safePct(won, c.sent)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Sales User Performance">
          <div className="space-y-3">
            {state.users.filter((u) => u.role === 'Sales').map((u) => {
              const mine = state.leads.filter((l) => l.assigned_to === u.id);
              const items = [
                { label: `${u.name} — pipeline`, value: mine.filter((l) => !['Won', 'Lost', 'Invalid', 'Not Interested'].includes(l.crm_status)).length },
                { label: 'Interested / Meeting', value: mine.filter((l) => ['Interested', 'Meeting Scheduled'].includes(l.crm_status)).length },
                { label: 'Won deals', value: mine.filter((l) => l.crm_status === 'Won').length },
              ];
              return (
                <div key={u.id} className="flex items-center gap-3 rounded-lg border border-linesoft bg-panel2/50 p-3">
                  <Avatar name={u.name} color={u.color} size={34} />
                  <div className="flex-1"><HBars items={items} color={u.color} /></div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card title="Export Center" action={<Chip tone="green">UTF-8 · dated filenames</Chip>}>
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Btn onClick={() => exportCSV(state.leads, 'all_leads')}><FileText size={13} /> All Leads CSV ({state.leads.length})</Btn>
              <Btn onClick={() => exportCSV(state.leads.filter((l) => l.lead_score >= 75), 'qualified_leads_pune')}><FileText size={13} /> Qualified CSV ({state.leads.filter((l) => l.lead_score >= 75).length})</Btn>
              <Btn onClick={() => exportCSV(state.leads.filter((l) => ['Interested', 'Meeting Scheduled'].includes(l.crm_status)), 'interested_leads')}><FileText size={13} /> Interested CSV</Btn>
              <Btn onClick={() => exportCSV(state.leads.filter((l) => l.do_not_contact), 'do_not_contact')}><FileText size={13} /> DNC List CSV</Btn>
            </div>
            <Btn variant="primary" className="w-full" onClick={exportExcel}>
              <FileSpreadsheet size={15} /> Full Excel Workbook — 6 sheets, filters & widths
            </Btn>
            <p className="text-[10px] font-semibold leading-relaxed text-faint">
              Sheets: All Leads · Qualified · Interested · Campaign Results · Follow-ups · Summary.<br />
              Filenames follow <code className="text-amber-300">qualified_leads_pune_{stamp()}.csv</code> convention.
            </p>
          </div>
        </Card>
      </div>

      <Card className="mt-4" title="Daily Business Summary" action={<Chip tone="amber">auto-generated</Chip>}>
        <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-linesoft bg-panel2/60 p-4 font-body text-[12px] leading-relaxed text-muted">{`Daily Business Automation Report — ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}

New Leads:            ${data.newLeads.length}
Qualified Leads:      ${data.qualified}
Emails Sent:          ${data.msgs.filter((m) => m.channel === 'Email').length}
WhatsApp Messages:    ${data.msgs.filter((m) => m.channel === 'WhatsApp').length}
Replies:              ${data.reps.length}
Interested Leads:     ${data.interested}
Meetings Scheduled:   ${data.meetings}
Won Deals:            ${data.won}
Pending Follow-ups:   ${state.followups.filter((f) => f.status === 'Pending').length}
Do-Not-Contact List:  ${state.leads.filter((l) => l.do_not_contact).length}`}</pre>
        <span className="hidden"><Download size={1} /></span>
      </Card>
    </div>
  );
}
