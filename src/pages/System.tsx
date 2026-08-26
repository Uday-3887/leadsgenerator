import { useState } from 'react';
import { AlertTriangle, Database, Download, Mail, MessageCircle, ShieldCheck, Sparkles } from 'lucide-react';
import { useIsAdmin, useStore } from '../lib/store';
import { Avatar, Btn, Card, Chip, L, Modal, PageHead, inp } from '../components/ui';
import { downloadText, stamp, timeAgo } from '../lib/engine';
import type { LogEntry, ScoreWeights } from '../lib/types';

/* ================= Settings ================= */

export function SettingsPage() {
  const { state, dispatch, toast } = useStore();
  const isAdmin = useIsAdmin();
  const s = state.settings;
  const [confirmReset, setConfirmReset] = useState(false);
  const [weights, setWeights] = useState<ScoreWeights>(s.weights);

  const num = (v: string, fb: number) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : fb);
  const set = (patch: Partial<typeof s>) => dispatch({ type: 'SET_SETTINGS', patch });

  const weightRows: [keyof ScoreWeights, string][] = [
    ['phone', 'Phone available'], ['email', 'Email available'], ['website', 'Website available'],
    ['address', 'Full address'], ['category', 'Category match'], ['location', 'Location match'],
    ['rating', 'Rating available'], ['reviews', 'Reviews available'],
    ['websiteVerified', 'Website verified'], ['contactPage', 'Contact page verified'],
  ];
  const total = Object.values(weights).reduce((a, b) => a + b, 0);

  return (
    <div>
      <PageHead title="Settings" sub="Limits, scoring model, identity and integrations — changes apply to the live engine">
        {!isAdmin && <Chip tone="orange">Read-only for Sales role</Chip>}
      </PageHead>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Compliance & Rate Limits">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <L label="Max Follow-ups / Lead">
                <input className={inp} inputMode="numeric" disabled={!isAdmin} value={s.maxFollowups}
                  onChange={(e) => set({ maxFollowups: Math.min(6, Math.max(0, num(e.target.value, s.maxFollowups))) })} />
              </L>
              <L label="Max Messages / Lead">
                <input className={inp} inputMode="numeric" disabled={!isAdmin} value={s.maxMessagesPerLead}
                  onChange={(e) => set({ maxMessagesPerLead: Math.min(10, Math.max(1, num(e.target.value, s.maxMessagesPerLead))) })} />
              </L>
              <L label="Emails / Hour">
                <input className={inp} inputMode="numeric" disabled={!isAdmin} value={s.emailsPerHour}
                  onChange={(e) => set({ emailsPerHour: Math.min(500, Math.max(5, num(e.target.value, s.emailsPerHour))) })} />
              </L>
              <L label="WhatsApp / Hour">
                <input className={inp} inputMode="numeric" disabled={!isAdmin} value={s.whatsappPerHour}
                  onChange={(e) => set({ whatsappPerHour: Math.min(500, Math.max(5, num(e.target.value, s.whatsappPerHour))) })} />
              </L>
            </div>
            <div>
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Follow-up intervals (demo minutes)</span>
              <div className="grid grid-cols-3 gap-2">
                {s.followupIntervalMin.map((v, i) => (
                  <input key={i} className={inp} inputMode="numeric" disabled={!isAdmin} value={v}
                    onChange={(e) => {
                      const next = [...s.followupIntervalMin] as [number, number, number];
                      next[i] = Math.max(1, num(e.target.value, v));
                      set({ followupIntervalMin: next });
                    }} />
                ))}
              </div>
              <p className="mt-1 text-[10px] font-semibold text-faint">No reply in interval → Follow-up 1 → 2 → Final. Production maps these to days via MAX_FOLLOWUPS.</p>
            </div>
          </div>
        </Card>

        <Card title="Lead Scoring Model" action={<Chip tone={total === 100 ? 'green' : 'amber'}>Σ {total} / 100</Chip>}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            {weightRows.map(([k, label]) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-muted">{label}</span>
                <input
                  className={`${inp} w-14 px-2 py-1 text-center text-xs`} inputMode="numeric" disabled={!isAdmin}
                  value={weights[k]}
                  onChange={(e) => setWeights({ ...weights, [k]: Math.max(0, Math.min(40, num(e.target.value, weights[k]))) })}
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-[10px] font-semibold text-faint">90+ Hot · 75+ High · 55+ Medium</p>
            <Btn size="sm" variant="primary" disabled={!isAdmin || total !== 100}
              onClick={() => { dispatch({ type: 'SET_WEIGHTS', weights }); toast('success', 'Scoring model saved — applies to new leads'); }}>
              Save Model
            </Btn>
          </div>
          {total !== 100 && <p className="mt-1.5 text-[10px] font-bold text-amber-300">Weights must total 100 to save.</p>}
        </Card>

        <div className="space-y-4">
          <Card title="Outreach Identity">
            <div className="space-y-3">
              <L label="Company Name"><input className={inp} disabled={!isAdmin} value={s.company} onChange={(e) => set({ company: e.target.value })} /></L>
              <L label="Sender Name"><input className={inp} disabled={!isAdmin} value={s.sender} onChange={(e) => set({ sender: e.target.value })} /></L>
              <L label="Core Service Offered"><input className={inp} disabled={!isAdmin} value={s.service} onChange={(e) => set({ service: e.target.value })} /></L>
            </div>
          </Card>

          <Card title="Integrations">
            <div className="space-y-2">
              {[
                { icon: <Mail size={14} />, name: 'Email (SMTP / Gmail API)', status: 'Not Configured', tone: 'amber' },
                { icon: <MessageCircle size={14} />, name: 'WhatsApp Business / Twilio', status: 'Not Configured', tone: 'amber' },
                { icon: <Sparkles size={14} />, name: 'AI Provider (OpenAI / Gemini)', status: 'Optional · rule fallback active', tone: 'cyan' },
                { icon: <Database size={14} />, name: 'Database', status: 'Browser store (SQLite stand-in)', tone: 'green' },
              ].map((it) => (
                <div key={it.name} className="flex items-center justify-between gap-2 rounded-lg border border-linesoft bg-panel2/50 px-3 py-2">
                  <span className="flex items-center gap-2 text-[11px] font-bold text-ink">{it.icon} {it.name}</span>
                  <Chip tone={it.tone}>{it.status}</Chip>
                </div>
              ))}
              <p className="text-[10px] font-semibold leading-relaxed text-faint">
                App runs fully without optional credentials. Add <code className="text-cyan-300">SMTP_*</code>, <code className="text-cyan-300">WHATSAPP_TOKEN</code>, <code className="text-cyan-300">AI_API_KEY</code> via environment — never hardcoded.
              </p>
            </div>
          </Card>

          <Card title="Team & Roles">
            <div className="space-y-2">
              {state.users.map((u) => (
                <div key={u.id} className="flex items-center gap-2.5">
                  <Avatar name={u.name} color={u.color} size={26} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-ink">{u.name}</p>
                    <p className="truncate text-[10px] font-semibold text-faint">{u.email}</p>
                  </div>
                  <Chip tone={u.role === 'Admin' ? 'amber' : 'blue'}>{u.role}</Chip>
                  {u.id === state.currentUserId && <Chip tone="green">you</Chip>}
                </div>
              ))}
            </div>
          </Card>

          <Card title="Danger Zone" className="border-red-400/25">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold text-muted">Restore pristine demo dataset. Real collected data would be unaffected in production.</p>
              <Btn variant="danger" size="sm" disabled={!isAdmin} onClick={() => setConfirmReset(true)}>
                <AlertTriangle size={12} /> Reset Data
              </Btn>
            </div>
          </Card>
        </div>
      </div>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset demo data?"
        footer={<>
          <Btn onClick={() => setConfirmReset(false)}>Keep current data</Btn>
          <Btn variant="danger" onClick={() => { dispatch({ type: 'RESET' }); setConfirmReset(false); toast('success', 'Demo data restored'); }}>
            Yes, reset everything
          </Btn>
        </>}
      >
        <p className="text-sm font-medium text-muted">
          This wipes all leads, campaigns, messages, replies, jobs and logs, and reseeds the demo dataset. This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}

/* ================= Logs ================= */

const LEVEL_TONE: Record<LogEntry['level'], string> = {
  INFO: 'blue', WARN: 'amber', ERROR: 'red', EVENT: 'green', JOB: 'cyan',
};

export function LogsPage() {
  const { state, toast } = useStore();
  const [level, setLevel] = useState('All');
  const [mod, setMod] = useState('All');
  const [q, setQ] = useState('');

  const modules = Array.from(new Set(state.logs.map((l) => l.module))).sort();
  const list = state.logs.filter((l) =>
    (level === 'All' || l.level === level) &&
    (mod === 'All' || l.module === mod) &&
    (!q.trim() || l.text.toLowerCase().includes(q.toLowerCase()))
  );

  const exportLogs = () => {
    const rows = [
      'Timestamp,Level,Module,Message',
      ...list.map((l) => [new Date(l.ts).toISOString(), l.level, l.module, `"${l.text.replace(/"/g, '""')}"`].join(',')),
    ].join('\n');
    downloadText(`system_logs_${stamp()}.csv`, rows);
    toast('success', `${list.length} log entries exported`);
  };

  return (
    <div>
      <PageHead title="System Logs" sub={`${state.logs.length} entries · secrets filtered · structured (timestamp · level · module)`}>
        <Btn onClick={exportLogs}><Download size={13} /> Export</Btn>
      </PageHead>

      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-linesoft p-3">
          <input className={`${inp} min-w-[200px] flex-1`} placeholder="Filter messages…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className={`${inp} w-auto`} value={level} onChange={(e) => setLevel(e.target.value)}>
            <option>All</option><option>INFO</option><option>WARN</option><option>ERROR</option><option>EVENT</option><option>JOB</option>
          </select>
          <select className={`${inp} w-auto`} value={mod} onChange={(e) => setMod(e.target.value)}>
            <option>All</option>{modules.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div className="max-h-[62vh] overflow-y-auto font-mono text-[11px] leading-relaxed">
          {list.length === 0 && <p className="p-6 text-center font-body text-xs text-faint">No log entries match.</p>}
          {list.map((l) => (
            <div key={l.id} className="flex gap-3 border-b border-linesoft/50 px-4 py-1.5 transition-colors hover:bg-panel2/50">
              <span className="shrink-0 tabular text-faint">{timeAgo(l.ts)}</span>
              <Chip tone={LEVEL_TONE[l.level]} className="h-5 shrink-0">{l.level}</Chip>
              <span className="w-24 shrink-0 font-bold text-cyan-300/80">{l.module}</span>
              <span className="min-w-0 text-muted">{l.text}</span>
            </div>
          ))}
        </div>
      </Card>

      <p className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-faint">
        <ShieldCheck size={12} className="text-emerald-300" /> Sensitive values (SMTP passwords, tokens, DB credentials) are masked before logging — env-only secrets policy.
      </p>
    </div>
  );
}
