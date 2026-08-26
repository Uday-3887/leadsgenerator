import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CrmStatus, Intent, Quality, Verification } from '../lib/types';
import { INTENT_TONE, QUALITY_TONE, STATUS_TONE, VERIFY_TONE } from '../lib/types';
import { initials } from '../lib/engine';

/* ---------- tones ---------- */

export const TONES: Record<string, string> = {
  amber: 'bg-amber-400/10 text-amber-300 border-amber-400/25',
  green: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/25',
  red: 'bg-red-400/10 text-red-300 border-red-400/25',
  cyan: 'bg-cyan-400/10 text-cyan-300 border-cyan-400/25',
  blue: 'bg-blue-400/10 text-blue-300 border-blue-400/25',
  violet: 'bg-violet-400/10 text-violet-300 border-violet-400/25',
  slate: 'bg-slate-400/10 text-slate-300 border-slate-400/20',
  teal: 'bg-teal-400/10 text-teal-300 border-teal-400/25',
  orange: 'bg-orange-400/10 text-orange-300 border-orange-400/25',
  indigo: 'bg-indigo-400/10 text-indigo-300 border-indigo-400/25',
};

export const SOLID: Record<string, string> = {
  amber: '#FFB224', green: '#3DD68C', red: '#FF6B6B', cyan: '#4CC9F0', blue: '#5B9BFF',
  violet: '#A78BFA', slate: '#64789E', teal: '#2DD4BF', orange: '#FB923C', indigo: '#818CF8',
};

/* ---------- primitives ---------- */

export function Chip({ tone = 'slate', children, className = '' }: { tone?: string; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-[2px] text-[11px] font-semibold leading-4 whitespace-nowrap ${TONES[tone] ?? TONES.slate} ${className}`}>
      {children}
    </span>
  );
}

export const StatusChip = ({ s }: { s: CrmStatus }) => <Chip tone={STATUS_TONE[s]}>{s}</Chip>;
export const QualityChip = ({ q }: { q: Quality }) => (
  <Chip tone={QUALITY_TONE[q]}>{q === 'Hot' && <span className="dot-live inline-block h-1.5 w-1.5 rounded-full bg-red-400" />}{q}</Chip>
);
export const VerifyChip = ({ v }: { v: Verification }) => <Chip tone={VERIFY_TONE[v]}>{v}</Chip>;
export const IntentChip = ({ i, conf }: { i: Intent; conf?: number }) => (
  <Chip tone={INTENT_TONE[i]}>{i}{conf !== undefined && <span className="opacity-70 tabular">{Math.round(conf * 100)}%</span>}</Chip>
);

export function Btn({
  children, onClick, variant = 'soft', size = 'md', disabled, title, className = '', type = 'button',
}: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'soft' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md'; disabled?: boolean; title?: string; className?: string; type?: 'button' | 'submit';
}) {
  const base = 'focusable inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-all duration-150 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap';
  const sizes = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm';
  const variants = {
    primary: 'bg-amber text-[#1a1200] hover:bg-amber-300 shadow-[0_2px_14px_rgba(255,178,36,0.25)]',
    soft: 'bg-panel2 border border-line text-ink hover:border-amber/50 hover:bg-raise',
    ghost: 'text-muted hover:text-ink hover:bg-panel2',
    danger: 'bg-red/15 border border-red/30 text-red-300 hover:bg-red/25',
    success: 'bg-emerald-400/15 border border-emerald-400/30 text-emerald-300 hover:bg-emerald-400/25',
  }[variant];
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick} className={`${base} ${sizes} ${variants} ${className}`}>
      {children}
    </button>
  );
}

export function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`focusable relative h-[22px] w-10 rounded-full transition-colors duration-200 disabled:opacity-40 ${on ? 'bg-amber' : 'bg-raise border border-line'}`}
    >
      <span className={`absolute top-[3px] h-4 w-4 rounded-full transition-all duration-200 ${on ? 'left-[21px] bg-[#1a1200]' : 'left-[3px] bg-faint'}`} />
    </button>
  );
}

export function Progress({ value, tone = 'amber', striped = false }: { value: number; tone?: string; striped?: boolean }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-raise">
      <div
        className={`h-full rounded-full transition-all duration-500 ${striped ? 'progress-stripes' : ''}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: SOLID[tone] ?? SOLID.amber }}
      />
    </div>
  );
}

export function Ring({ value, size = 62 }: { value: number; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const color = value >= 90 ? '#FF6B6B' : value >= 75 ? '#FFB224' : value >= 55 ? '#5B9BFF' : '#64789E';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1b2a47" strokeWidth={5} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={5}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * value) / 100}
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.22,1,0.36,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center font-display text-sm font-700 font-bold tabular" style={{ color }}>
        {value}
      </div>
    </div>
  );
}

export function Avatar({ name, color = '#FFB224', size = 28 }: { name: string; color?: string; size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-full font-display font-bold"
      style={{ width: size, height: size, background: `${color}22`, color, border: `1px solid ${color}55`, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}

/* ---------- layout ---------- */

export function Card({ title, action, children, className = '', pad = true }: {
  title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean;
}) {
  return (
    <section className={`rounded-xl border border-line bg-panel/90 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset,0_10px_30px_rgba(2,6,18,0.35)] ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-linesoft px-4 py-3">
          <h3 className="font-display text-[13px] font-semibold tracking-wide text-ink">{title}</h3>
          {action}
        </header>
      )}
      <div className={pad ? 'p-4' : ''}>{children}</div>
    </section>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="anim-rise mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-[22px] font-bold tracking-tight text-ink">{title}</h1>
        {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, sub, action }: { icon: ReactNode; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-panel/50 px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-panel2 text-muted">{icon}</div>
      <p className="font-display text-sm font-semibold text-ink">{title}</p>
      {sub && <p className="mt-1 max-w-sm text-xs text-muted">{sub}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070f]/70 p-4 backdrop-blur-[3px]" onMouseDown={onClose}>
      <div
        className={`anim-pop max-h-[88vh] w-full overflow-y-auto rounded-xl border border-line bg-panel shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-linesoft bg-panel px-5 py-3.5">
          <h3 className="font-display text-sm font-bold text-ink">{title}</h3>
          <button onClick={onClose} className="focusable rounded-md p-1 text-muted hover:bg-panel2 hover:text-ink" aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </header>
        <div className="p-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-linesoft px-5 py-3.5">{footer}</footer>}
      </div>
    </div>
  );
}

/* ---------- form fields ---------- */

export function L({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-[11px] font-bold uppercase tracking-[0.08em] text-faint">
        {label}{hint && <em className="normal-case font-medium not-italic text-faint/80">{hint}</em>}
      </span>
      {children}
    </label>
  );
}

export const inp =
  'focusable w-full rounded-lg border border-line bg-panel2 px-3 py-2 text-sm text-ink placeholder-faint transition-colors focus:border-amber/60 focus:outline-none';

/* ---------- charts (hand-rolled SVG) ---------- */

export function Spark({ data, color = '#FFB224', h = 34, w = 120 }: { data: number[]; color?: string; h?: number; w?: number }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - (v / max) * (h - 4) - 2}`).join(' ');
  return (
    <svg width={w} height={h} className="overflow-visible">
      <polygon points={`0,${h} ${pts} ${w},${h}`} fill={color} opacity={0.12} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={w} cy={h - (data[data.length - 1] / max) * (h - 4) - 2} r={2.6} fill={color} />
    </svg>
  );
}

export function Bars({ data, color = '#4CC9F0', h = 90 }: { data: { label: string; value: number }[]; color?: string; h?: number }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-1.5" style={{ height: h }}>
      {data.map((d, i) => (
        <div key={i} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.label}: ${d.value}`}>
          <span className="text-[9px] font-bold tabular text-muted opacity-0 transition-opacity group-hover:opacity-100">{d.value}</span>
          <div
            className="w-full rounded-t-[3px] transition-all duration-500 group-hover:opacity-100"
            style={{ height: `${Math.max(3, (d.value / max) * (h - 22))}px`, background: color, opacity: 0.75 }}
          />
          <span className="max-w-full truncate text-[9px] font-semibold text-faint">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({ parts, size = 132, centerLabel }: {
  parts: { label: string; value: number; color: string }[]; size?: number; centerLabel?: string;
}) {
  const total = Math.max(1, parts.reduce((s, p) => s + p.value, 0));
  const r = size / 2 - 9;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1b2a47" strokeWidth={11} />
        {parts.filter((p) => p.value > 0).map((p, i) => {
          const len = (p.value / total) * c;
          const off = -acc;
          acc += len;
          return (
            <circle
              key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={11}
              strokeDasharray={`${len} ${c - len}`} strokeDashoffset={off} strokeLinecap="butt"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-lg font-bold tabular text-ink">{total}</span>
        <span className="text-[9px] font-bold uppercase tracking-wider text-faint">{centerLabel ?? 'Total'}</span>
      </div>
    </div>
  );
}

export function HBars({ items, color = '#5B9BFF' }: {
  items: { label: string; value: number; sub?: string }[]; color?: string;
}) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="space-y-2.5">
      {items.map((it, i) => (
        <div key={i}>
          <div className="mb-1 flex items-baseline justify-between text-[11px]">
            <span className="font-semibold text-muted">{it.label}</span>
            <span className="font-display font-bold tabular text-ink">{it.value.toLocaleString('en-IN')}{it.sub && <span className="ml-1 font-body font-semibold text-faint">{it.sub}</span>}</span>
          </div>
          <div className="h-[7px] overflow-hidden rounded-full bg-raise">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(it.value / max) * 100}%`, background: color, opacity: 1 - i * 0.1 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- hooks ---------- */

export function useCountUp(target: number, duration = 650): number {
  const [val, setVal] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const from = prev.current;
    prev.current = target;
    if (from === target) { setVal(target); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(from + (target - from) * e));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

export function KV({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-linesoft py-1.5 text-[13px] last:border-0">
      <span className="shrink-0 font-semibold text-faint">{k}</span>
      <span className="min-w-0 truncate text-right font-medium text-ink">{children}</span>
    </div>
  );
}
