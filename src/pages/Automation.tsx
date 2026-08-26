import { Bot, Power, Zap } from 'lucide-react';
import { useIsAdmin, useStore } from '../lib/store';
import { Card, Chip, PageHead, Toggle } from '../components/ui';
import { timeAgo } from '../lib/engine';

export default function Automation() {
  const { state, dispatch } = useStore();
  const isAdmin = useIsAdmin();
  const engineLogs = state.logs.filter((l) => ['automation', 'reply', 'followup', 'compliance'].includes(l.module)).slice(0, 12);

  return (
    <div>
      <PageHead title="Automation Rules" sub="Explainable rule engine — every trigger, condition and action is auditable">
        <div className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2 ${state.settings.engineOn ? 'border-emerald-400/30 bg-emerald-400/10' : 'border-line bg-panel2'}`}>
          <Power size={14} className={state.settings.engineOn ? 'text-emerald-300' : 'text-faint'} />
          <div className="mr-1 text-left">
            <p className="text-xs font-bold text-ink">Automation Engine</p>
            <p className="text-[10px] font-semibold text-faint">{state.settings.engineOn ? 'Running · scheduler + rules live' : 'Stopped — no automated actions'}</p>
          </div>
          <Toggle on={state.settings.engineOn} disabled={!isAdmin} onChange={(v) => dispatch({ type: 'SET_SETTINGS', patch: { engineOn: v } })} />
        </div>
      </PageHead>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {state.rules.map((r, i) => (
            <div key={r.id} className="anim-rise flex flex-wrap items-center gap-4 rounded-xl border border-line bg-panel/90 p-4 transition-colors hover:border-amber/30" style={{ animationDelay: `${i * 40}ms` }}>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-panel2">
                <Zap size={16} className={r.enabled ? 'text-amber' : 'text-faint'} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-[13px] font-bold text-ink">{r.name}</h3>
                  <Chip tone="violet">{r.trigger}</Chip>
                  <Chip tone="slate">fired ×{r.fired}</Chip>
                </div>
                <p className="mt-1 text-[11px] font-semibold text-muted">
                  <span className="text-faint">IF</span> {r.condition} <span className="ml-2 text-faint">THEN</span> <span className="text-cyan-300">{r.actions}</span>
                </p>
              </div>
              <Toggle on={r.enabled} disabled={!isAdmin} onChange={() => dispatch({ type: 'TOGGLE_RULE', id: r.id })} />
            </div>
          ))}
        </div>

        <div className="space-y-4">
          <Card title="AI Integration" action={<Chip tone="cyan"><Bot size={10} /> optional</Chip>}>
            <div className="space-y-2 text-[12px] font-semibold text-muted">
              <p className="flex items-center justify-between">Lead Qualification <Chip tone="green">rule-based active</Chip></p>
              <p className="flex items-center justify-between">Reply Classification <Chip tone="green">rule-based active</Chip></p>
              <p className="flex items-center justify-between">Message Personalization <Chip tone="slate">template engine</Chip></p>
              <p className="flex items-center justify-between">External AI API <Chip tone="amber">not configured</Chip></p>
            </div>
            <p className="mt-3 rounded-lg border border-linesoft bg-panel2/60 p-2.5 text-[10px] font-semibold leading-relaxed text-faint">
              The platform runs fully without any AI API. When <code className="text-cyan-300">AI_API_KEY</code> is provided, qualification, classification and personalization upgrade to the provider — rule-based fallback stays as safety net.
            </p>
          </Card>

          <Card title="Rule Engine Activity" action={<span className="dot-live h-2 w-2 rounded-full bg-emerald-400" />}>
            {engineLogs.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-faint">No automation events yet.</p>
            ) : (
              <div className="space-y-0.5">
                {engineLogs.map((l) => (
                  <div key={l.id} className="border-b border-linesoft/60 py-1.5 last:border-0">
                    <p className="truncate text-[11px] font-semibold text-ink">{l.text}</p>
                    <p className="text-[9px] font-bold uppercase tracking-wide text-faint">{l.module} · {timeAgo(l.ts)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Compliance Guardrails">
            <ul className="space-y-1.5 text-[11px] font-semibold text-muted">
              <li className="flex gap-2"><span className="text-emerald-300">✓</span> Do-Not-Contact list honoured across all channels</li>
              <li className="flex gap-2"><span className="text-emerald-300">✓</span> Per-lead cap: {state.settings.maxMessagesPerLead} messages</li>
              <li className="flex gap-2"><span className="text-emerald-300">✓</span> Max {state.settings.maxFollowups} follow-ups per lead</li>
              <li className="flex gap-2"><span className="text-emerald-300">✓</span> Hourly provider limits: {state.settings.emailsPerHour} email / {state.settings.whatsappPerHour} WhatsApp</li>
              <li className="flex gap-2"><span className="text-emerald-300">✓</span> Unsubscribes processed instantly, never re-contacted</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
