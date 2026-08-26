import { FileSpreadsheet, FileText, FolderDown } from 'lucide-react';
import { useStore } from '../lib/store';
import { Btn, Card, Chip, PageHead } from '../components/ui';
import { exportCSV, exportWorkbook } from '../lib/exporters';
import { stamp, timeAgo } from '../lib/engine';

export default function Exports() {
  const { state, toast } = useStore();
  const qualified = state.leads.filter((l) => l.lead_score >= 75);
  const interested = state.leads.filter((l) => ['Interested', 'Meeting Scheduled'].includes(l.crm_status));
  const dnc = state.leads.filter((l) => l.do_not_contact);
  const exportLogs = state.logs.filter((l) => l.module === 'export' || l.text.toLowerCase().includes('export')).slice(0, 8);

  const csv = (leads: typeof state.leads, base: string) => {
    const f = exportCSV(leads, base);
    toast('success', `${leads.length} rows → ${f}`);
  };

  const sets = [
    { label: 'All Leads', desc: 'Complete normalized & scored database', count: state.leads.length, base: 'all_leads', tone: 'cyan', data: state.leads },
    { label: 'Qualified Leads', desc: 'Score ≥ 75 — campaign ready', count: qualified.length, base: 'qualified_leads_pune', tone: 'amber', data: qualified },
    { label: 'Interested Leads', desc: 'Replied positively or meeting stage', count: interested.length, base: 'interested_leads', tone: 'green', data: interested },
    { label: 'Do-Not-Contact', desc: 'Compliance suppression list', count: dnc.length, base: 'do_not_contact', tone: 'red', data: dnc },
  ];

  return (
    <div>
      <PageHead title="Exports" sub="UTF-8 CSV + multi-sheet Excel · dated filenames · full column set">
        <Btn variant="primary" onClick={() => { const f = exportWorkbook(state); toast('success', `Workbook downloaded → ${f}`); }}>
          <FileSpreadsheet size={14} /> Download Excel Workbook
        </Btn>
      </PageHead>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {sets.map((s) => (
          <div key={s.base} className="anim-rise flex flex-col rounded-xl border border-line bg-panel/90 p-4 transition-all hover:-translate-y-0.5 hover:border-amber/40">
            <div className="flex items-center justify-between">
              <span className="font-display text-2xl font-bold tabular text-ink">{s.count.toLocaleString('en-IN')}</span>
              <Chip tone={s.tone}>{s.label}</Chip>
            </div>
            <p className="mt-1 flex-1 text-[11px] font-semibold text-muted">{s.desc}</p>
            <Btn className="mt-3" onClick={() => csv(s.data, s.base)}><FileText size={13} /> Export CSV</Btn>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Excel Workbook Contents" action={<Chip tone="green">6 sheets</Chip>}>
          <div className="grid grid-cols-2 gap-2">
            {['All Leads', 'Qualified Leads', 'Interested Leads', 'Campaign Results', 'Follow-ups', 'Summary'].map((s, i) => (
              <div key={s} className="flex items-center gap-2 rounded-lg border border-linesoft bg-panel2/50 px-3 py-2">
                <FileSpreadsheet size={13} className="text-emerald-300" />
                <span className="text-[11px] font-bold text-ink">{s}</span>
                <span className="ml-auto text-[9px] font-bold uppercase text-faint">sheet {i + 1}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[10px] font-semibold leading-relaxed text-faint">
            Auto-adjusted column widths · auto-filters on headers · summary metrics computed at export time.<br />
            Filename: <code className="text-amber-300">business_automation_report_{stamp()}.xlsx</code>
          </p>
        </Card>

        <Card title="Recent Export Activity" action={<FolderDown size={13} className="text-muted" />}>
          {exportLogs.length === 0 ? (
            <p className="py-6 text-center text-[11px] text-faint">No exports yet — downloads will be logged here.</p>
          ) : (
            <div className="space-y-0.5">
              {exportLogs.map((l) => (
                <div key={l.id} className="flex items-center gap-3 border-b border-linesoft/60 py-2 last:border-0">
                  <FileText size={13} className="shrink-0 text-cyan-300" />
                  <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-ink">{l.text}</p>
                  <span className="shrink-0 text-[10px] font-semibold text-faint">{timeAgo(l.ts)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
