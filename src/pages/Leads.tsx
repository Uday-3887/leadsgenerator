import { useMemo, useState } from 'react';
import { Database, Facebook, Globe2, Instagram, Linkedin, Mail, MapPin, Phone, Star, X } from 'lucide-react';
import { useStore } from '../lib/store';
import { BandChip, Btn, Card, Chip, EmptyState, EnrichChip, KV, PageHead, VerifyChip, inp } from '../components/ui';
import { fmtDateTime, hasSocial, normalizeEmail, normalizePhone, normalizeUrl, scoreBand } from '../lib/engine';
import { exportCSV } from '../lib/exporters';
import type { Lead, ScoreBand, Verification } from '../lib/types';

const scoreColor = (s: number) => (s >= 90 ? '#FF7A6B' : s >= 75 ? '#F5B841' : s >= 55 ? '#6BC6E8' : '#64789E');

const SocialIcon = ({ url, kind }: { url: string | null; kind: 'fb' | 'ig' | 'li' }) => {
  if (!url) return <span className="text-line">—</span>;
  const Icon = kind === 'fb' ? Facebook : kind === 'ig' ? Instagram : Linkedin;
  const color = kind === 'fb' ? 'text-blue-400' : kind === 'ig' ? 'text-red-300' : 'text-cyan-300';
  return <a href={`https://${url}`} target="_blank" rel="noreferrer" className={`${color} transition-transform hover:scale-125`} title={url}><Icon size={13} /></a>;
};

export default function Leads() {
  const { state, dispatch } = useStore();
  const [q, setQ] = useState('');
  const [fPhone, setFPhone] = useState(false);
  const [fEmail, setFEmail] = useState(false);
  const [fWebsite, setFWebsite] = useState(false);
  const [fSocial, setFSocial] = useState(false);
  const [fVerify, setFVerify] = useState<'All' | Verification>('All');
  const [fBand, setFBand] = useState<'All' | ScoreBand>('All');
  const [fCity, setFCity] = useState('All');
  const [fSource, setFSource] = useState('All');
  const [sel, setSel] = useState<string | null>(null);
  const [sortDesc, setSortDesc] = useState(true);

  const cities = useMemo(() => Array.from(new Set(state.leads.map((l) => l.city))).sort(), [state.leads]);
  const srcs = useMemo(() => Array.from(new Set(state.leads.map((l) => l.source_name))).sort(), [state.leads]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return state.leads.filter((l) => {
      if (term && ![l.business_name, l.category, l.city, l.phone ?? '', l.email ?? '', l.website ?? ''].some((v) => v.toLowerCase().includes(term))) return false;
      if (fPhone && !normalizePhone(l.phone)) return false;
      if (fEmail && !normalizeEmail(l.email)) return false;
      if (fWebsite && !normalizeUrl(l.website)) return false;
      if (fSocial && !hasSocial(l)) return false;
      if (fVerify !== 'All' && l.verification_status !== fVerify) return false;
      if (fBand !== 'All' && scoreBand(l.lead_score) !== fBand) return false;
      if (fCity !== 'All' && l.city !== fCity) return false;
      if (fSource !== 'All' && l.source_name !== fSource) return false;
      return true;
    }).sort((a, b) => (sortDesc ? b.lead_score - a.lead_score : a.lead_score - b.lead_score));
  }, [state.leads, q, fPhone, fEmail, fWebsite, fSocial, fVerify, fBand, fCity, fSource, sortDesc]);

  const lead = state.leads.find((l) => l.id === sel) ?? null;
  const anyFilter = q || fPhone || fEmail || fWebsite || fSocial || fVerify !== 'All' || fBand !== 'All' || fCity !== 'All' || fSource !== 'All';

  const clearAll = () => {
    setQ(''); setFPhone(false); setFEmail(false); setFWebsite(false); setFSocial(false);
    setFVerify('All'); setFBand('All'); setFCity('All'); setFSource('All');
  };

  return (
    <div>
      <PageHead title="Lead Database" kicker={`${state.leads.length} records · normalized · deduped · scored`}>
        <Btn size="sm" onClick={() => { const f = exportCSV(filtered, 'leads_filtered'); dispatch({ type: 'LOG_EXPORT', kind: 'CSV', filename: f, rows: filtered.length, note: 'filtered set' }); }}>
          Export Filtered ({filtered.length})
        </Btn>
        <Btn size="sm" variant="primary" onClick={() => { const f = exportCSV(state.leads, 'all_leads'); dispatch({ type: 'LOG_EXPORT', kind: 'CSV', filename: f, rows: state.leads.length, note: 'full base' }); }}>
          Export All CSV
        </Btn>
      </PageHead>

      {/* filter bar */}
      <Card className="mb-4" pad={false}>
        <div className="flex flex-wrap items-center gap-2 p-3">
          <div className="relative min-w-[220px] flex-1">
            <Database size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input className={`${inp} pl-8`} placeholder="Search name, category, city, phone, email, website…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {([['Phone', fPhone, setFPhone], ['Email', fEmail, setFEmail], ['Website', fWebsite, setFWebsite], ['Social', fSocial, setFSocial]] as const).map(([label, on, set]) => (
            <button key={label} onClick={() => set(!on)}
              className={`focusable rounded-md border px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wide transition-colors ${on ? 'border-amber/60 bg-amber/15 text-amber-300' : 'border-line bg-panel2 text-muted hover:text-ink'}`}>
              {label}
            </button>
          ))}
          <select className={`${inp} w-auto`} value={fVerify} onChange={(e) => setFVerify(e.target.value as typeof fVerify)}>
            <option value="All">Verification: All</option><option>Verified</option><option>Partially Verified</option><option>Unverified</option><option>Invalid</option>
          </select>
          <select className={`${inp} w-auto`} value={fBand} onChange={(e) => setFBand(e.target.value as typeof fBand)}>
            <option value="All">Score: All</option><option>Excellent</option><option>Good</option><option>Medium</option><option>Incomplete</option>
          </select>
          <select className={`${inp} w-auto`} value={fCity} onChange={(e) => setFCity(e.target.value)}>
            <option value="All">City: All</option>{cities.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select className={`${inp} w-auto`} value={fSource} onChange={(e) => setFSource(e.target.value)}>
            <option value="All">Source: All</option>{srcs.map((c) => <option key={c}>{c}</option>)}
          </select>
          {anyFilter && <Btn size="sm" variant="ghost" onClick={clearAll}><X size={11} /> Clear</Btn>}
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState icon={<Database size={20} />} title={anyFilter ? 'No leads match these filters' : 'No leads yet'}
          sub={anyFilter ? 'Loosen a filter or clear the search to see the full database.' : 'Run a job from Generate Leads to start collecting.'}
          action={anyFilter ? <Btn onClick={clearAll}>Clear filters</Btn> : undefined} />
      ) : (
        <Card pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-linesoft font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                  <th className="px-4 py-2.5 font-semibold">Business</th>
                  <th className="px-2 py-2.5 font-semibold">Category</th>
                  <th className="px-2 py-2.5 font-semibold">Phone</th>
                  <th className="px-2 py-2.5 font-semibold">Email</th>
                  <th className="px-2 py-2.5 font-semibold">Website</th>
                  <th className="px-2 py-2.5 font-semibold">City</th>
                  <th className="px-2 py-2.5 font-semibold"><Star size={9} className="inline" /> Rt/Rev</th>
                  <th className="px-2 py-2.5 font-semibold">Social</th>
                  <th className="px-2 py-2.5 cursor-pointer font-semibold hover:text-amber-300" onClick={() => setSortDesc(!sortDesc)}>
                    Score {sortDesc ? '↓' : '↑'}
                  </th>
                  <th className="px-4 py-2.5 font-semibold">Verification</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 80).map((l) => (
                  <tr key={l.id} className={`cursor-pointer border-b border-linesoft/60 transition-colors hover:bg-panel2/60 ${Date.now() - new Date(l.created_at).getTime() < 20000 ? 'row-new' : ''}`} onClick={() => setSel(l.id)}>
                    <td className="max-w-[190px] truncate px-4 py-2.5">
                      <span className="font-bold text-ink">{l.business_name}</span>
                      <span className="block font-mono text-[9px] text-faint">{l.source_name} · {l.job_id ?? 'seed'}</span>
                    </td>
                    <td className="max-w-[120px] truncate px-2 py-2.5 text-muted">{l.category}</td>
                    <td className="px-2 py-2.5 font-mono text-[10.5px] text-muted">{l.phone ? <span className="flex items-center gap-1 text-teal-300"><Phone size={9} />{l.phone}</span> : <span className="text-faint">—</span>}</td>
                    <td className="max-w-[150px] truncate px-2 py-2.5 font-mono text-[10.5px]">{l.email ? <span className="flex items-center gap-1 text-blue-300"><Mail size={9} />{l.email}</span> : <span className="text-faint">—</span>}</td>
                    <td className="max-w-[130px] truncate px-2 py-2.5 font-mono text-[10.5px]">{l.website ? <span className="flex items-center gap-1 text-cyan-300"><Globe2 size={9} />{normalizeUrl(l.website)}</span> : <span className="text-faint">—</span>}</td>
                    <td className="px-2 py-2.5 text-muted">{l.city}</td>
                    <td className="px-2 py-2.5 font-mono text-[10.5px] tabular text-muted">{l.rating ?? '—'} / {l.review_count ?? '—'}</td>
                    <td className="px-2 py-2.5">
                      <span className="flex items-center gap-2">
                        <SocialIcon url={l.facebook_url} kind="fb" />
                        <SocialIcon url={l.instagram_url} kind="ig" />
                        <SocialIcon url={l.linkedin_url} kind="li" />
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: scoreColor(l.lead_score) }} />
                        <span className="font-display text-[13px] font-bold tabular" style={{ color: scoreColor(l.lead_score) }}>{l.lead_score}</span>
                        <BandChip b={scoreBand(l.lead_score)} />
                      </span>
                    </td>
                    <td className="px-4 py-2.5"><VerifyChip v={l.verification_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > 80 && <p className="border-t border-linesoft px-4 py-2 text-center font-mono text-[10px] text-faint">showing 80 of {filtered.length} — narrow filters to see more</p>}
        </Card>
      )}

      {/* detail drawer */}
      {lead && (
        <div className="fixed inset-0 z-40" onClick={() => setSel(null)}>
          <div className="absolute inset-0 bg-[#04090a]/60 backdrop-blur-[2px]" />
          <aside className="anim-drawer absolute right-0 top-0 h-full w-full max-w-[440px] overflow-y-auto border-l border-line bg-panel shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <header className="sticky top-0 z-10 border-b border-linesoft bg-panel/95 px-5 py-4 backdrop-blur">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[17px] font-bold text-ink">{lead.business_name}</h2>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-muted"><MapPin size={10} /> {lead.address ?? lead.city}, {lead.city}, {lead.state}</p>
                </div>
                <button onClick={() => setSel(null)} className="focusable rounded-md p-1 text-muted hover:bg-panel2 hover:text-ink" aria-label="Close"><X size={16} /></button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <VerifyChip v={lead.verification_status} />
                <EnrichChip e={lead.enrichment_status} />
                <BandChip b={scoreBand(lead.lead_score)} />
                {lead.website_verified && <Chip tone="green">listing ↔ site agree</Chip>}
              </div>
            </header>

            <div className="space-y-4 p-5">
              <div className="flex items-center gap-4 rounded-lg border border-line bg-panel2/60 p-4">
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                  <svg width="64" height="64" className="-rotate-90">
                    <circle cx="32" cy="32" r="26" fill="none" stroke="#1c3840" strokeWidth="6" />
                    <circle cx="32" cy="32" r="26" fill="none" stroke={scoreColor(lead.lead_score)} strokeWidth="6" strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 26} strokeDashoffset={2 * Math.PI * 26 * (1 - lead.lead_score / 100)}
                      style={{ transition: 'stroke-dashoffset .7s cubic-bezier(.22,1,.36,1)' }} />
                  </svg>
                  <span className="absolute font-display text-lg font-bold tabular" style={{ color: scoreColor(lead.lead_score) }}>{lead.lead_score}</span>
                </div>
                <div className="text-[11px] font-semibold leading-relaxed text-muted">
                  Quality score combines phone (+20), email (+20), website (+15), address (+10), category/location match (+10 each), rating/reviews (+5 each) and website verification (+5).
                </div>
              </div>

              <div>
                <p className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-faint">Contact Details</p>
                <div className="rounded-lg border border-linesoft bg-panel2/40 px-3">
                  <KV k="Phone">{lead.phone ?? <em className="text-faint">not found</em>}</KV>
                  <KV k="Email">{lead.email ?? <em className="text-faint">not found</em>}</KV>
                  <KV k="Website">{lead.website ? <a className="text-cyan-300 hover:underline" href={`https://${normalizeUrl(lead.website)}`} target="_blank" rel="noreferrer">{normalizeUrl(lead.website)}</a> : <em className="text-faint">not found</em>}</KV>
                  <KV k="Google Maps">{lead.google_maps_url ? <a className="text-cyan-300 hover:underline" href={lead.google_maps_url} target="_blank" rel="noreferrer">view listing</a> : <em className="text-faint">—</em>}</KV>
                </div>
              </div>

              <div>
                <p className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-faint">Social Profiles</p>
                <div className="rounded-lg border border-linesoft bg-panel2/40 px-3">
                  <KV k="Facebook">{lead.facebook_url ? <a className="text-blue-300 hover:underline" href={`https://${lead.facebook_url}`} target="_blank" rel="noreferrer">{lead.facebook_url}</a> : <em className="text-faint">—</em>}</KV>
                  <KV k="Instagram">{lead.instagram_url ? <a className="text-red-300 hover:underline" href={`https://${lead.instagram_url}`} target="_blank" rel="noreferrer">{lead.instagram_url}</a> : <em className="text-faint">—</em>}</KV>
                  <KV k="LinkedIn">{lead.linkedin_url ? <a className="text-cyan-300 hover:underline" href={`https://${lead.linkedin_url}`} target="_blank" rel="noreferrer">{lead.linkedin_url}</a> : <em className="text-faint">—</em>}</KV>
                  <KV k="Other">{lead.other_social_urls ?? <em className="text-faint">—</em>}</KV>
                </div>
              </div>

              <div>
                <p className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-faint">Business Record</p>
                <div className="rounded-lg border border-linesoft bg-panel2/40 px-3">
                  <KV k="Category">{lead.category}</KV>
                  <KV k="City / State">{lead.city}, {lead.state} {lead.postal_code ? `· ${lead.postal_code}` : ''}</KV>
                  <KV k="Rating">{lead.rating !== null ? `${lead.rating} ★ (${lead.review_count ?? 0} reviews)` : 'not listed'}</KV>
                  <KV k="Source">{lead.source_name}</KV>
                  <KV k="Source URL"><a className="text-cyan-300 hover:underline" href={lead.source_url} target="_blank" rel="noreferrer">open</a></KV>
                  <KV k="Job">{lead.job_id ?? 'seed data'}</KV>
                  <KV k="Created">{fmtDateTime(lead.created_at)}</KV>
                  <KV k="Updated">{fmtDateTime(lead.updated_at)}</KV>
                </div>
              </div>

              <p className="rounded-md border border-dashed border-line px-3 py-2 text-[10px] font-semibold leading-relaxed text-faint">
                Missing fields are stored as null — the platform never invents contact data. Enrichment only fills values extracted from the business's own public pages.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
