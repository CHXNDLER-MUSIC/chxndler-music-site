"use client";

import { useEffect, useMemo, useState } from "react";
type Row = Record<string, any>;
type Kind = "project" | "catalog";
type Opportunity = Row & { key: string; kind: Kind; name: string; displayType: string; companyName: string; contactIds: string[]; oppStatus: string; followUp: string; source: "production" | "catalog" };
const field = "mt-1 w-full rounded-lg border border-white/10 bg-[#101014] px-3 py-2.5 text-sm text-white outline-none focus:border-[#FD52AF]/60";
const displayName = (row: Row) => [row.first_name, row.last_name].filter(Boolean).join(" ") || row.display_name || row.email || "Unnamed contact";
const asDate = (value: unknown) => typeof value === "string" && value ? new Date(value).toLocaleDateString() : "—";
const text = (value: unknown) => typeof value === "string" ? value : "";

function classify(value: unknown, fallback = "") {
  const v = `${text(value)} ${fallback}`.toLowerCase();
  if (/catalog|library|agency|supervisor|submission/.test(v)) return "Catalog";
  if (/film|movie|feature/.test(v)) return "Film";
  if (/television|tv|series|season|episode/.test(v)) return "Television";
  if (/advert|commercial|campaign|brand/.test(v)) return "Advertising";
  if (/game|gaming|interactive/.test(v)) return "Gaming";
  if (/trailer|promo/.test(v)) return "Trailers";
  return "Other";
}

export default function SyncPitchStudio({ initialContactId = "", initialType = "project" }: { initialContactId?: string; initialType?: Kind }) {
  void initialContactId;
  void initialType;
  const [data, setData] = useState<{ contacts: Row[]; songs: Row[]; productions: Row[]; productionContacts: Row[]; pitches: Row[]; catalog: Row[]; syncOpportunities: Row[]; opportunityContacts: Row[]; legacyOutreach: Row[]; placements: Row[]; schemaReady: boolean }>({ contacts: [], songs: [], productions: [], productionContacts: [], pitches: [], catalog: [], syncOpportunities: [], opportunityContacts: [], legacyOutreach: [], placements: [], schemaReady: false });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formKind, setFormKind] = useState<Kind>("project");
  const [editing, setEditing] = useState<Opportunity | null>(null);
  const [form, setForm] = useState<Row>({ name: "", opportunityType: "Film", company: "", sourceUrl: "", status: "Research Lead", contacts: [], notes: "", guidelines: "", submissionMethod: "", musicalPreferences: "" });
  const [showPitch, setShowPitch] = useState(false);
  const [pitchKind, setPitchKind] = useState<Kind>("project");
  const [pitchContact, setPitchContact] = useState("");
  const [pitchSongs, setPitchSongs] = useState<string[]>([]);
  const [pitchMessage, setPitchMessage] = useState("");
  const [privateLink, setPrivateLink] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/admin/sync-pitches", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Sync data could not load.");
    setData({ ...result, schemaReady: result.schemaReady !== false });
  }
  useEffect(() => { void load().catch(reason => setError(reason instanceof Error ? reason.message : "Sync data could not load.")); }, []);

  const opportunities = useMemo<Opportunity[]>(() => {
    const projects: Opportunity[] = data.productions.map(row => {
      const contactIds = data.productionContacts.filter(link => link.production_id === row.id).map(link => link.contact_id);
      const related = data.pitches.filter(pitch => pitch.production_id === row.id);
      const latest = [...related].sort((a, b) => text(b.sent_at || b.updated_at).localeCompare(text(a.sent_at || a.updated_at)))[0];
      return { ...row, key: `project:${row.id}`, source: "production", kind: "project", name: row.title, displayType: classify(row.production_type), companyName: row.organization || "—", contactIds, oppStatus: row.opportunity_stage || "Research Lead", outreachStatus: latest?.status || "Not Contacted", followUp: latest?.follow_up_at || "", suggested: related.flatMap(p => (p.sync_pitch_songs || []).map((item: Row) => item.song_id)) };
    });
    const catalogs: Opportunity[] = data.syncOpportunities.map(row => {
      const contactIds = [...new Set([row.contact_id, ...data.opportunityContacts.filter(link => link.opportunity_id === row.id).map(link => link.contact_id)].filter(Boolean))];
      const related = data.pitches.filter(pitch => pitch.sync_opportunity_id === row.id);
      const latest = [...related].sort((a, b) => text(b.sent_at || b.updated_at).localeCompare(text(a.sent_at || a.updated_at)))[0];
      const type = row.opportunity_type === "catalog" ? "Catalog" : row.opportunity_type === "project" ? classify(row.media_type) : classify(row.media_type, row.project_name);
      return { ...row, key: `catalog:${row.id}`, source: "catalog", kind: type === "Catalog" ? "catalog" : "project", name: row.project_name, displayType: type, companyName: row.organization || "—", contactIds, oppStatus: row.opportunity_stage || row.status || "Research Lead", outreachStatus: latest?.status || (row.submitted_at ? "Submitted" : "Not Contacted"), followUp: latest?.follow_up_at || row.follow_up_at || "", suggested: related.flatMap(p => (p.sync_pitch_songs || []).map((item: Row) => item.song_id)).concat(row.song_id || []) };
    });
    return [...projects, ...catalogs].sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);

  const filtered = opportunities.filter(item => (filter === "All" || item.displayType === filter) && `${item.name} ${item.displayType} ${item.companyName} ${item.contactIds.map(id => { const c = data.contacts.find(x => x.id === id); return c ? displayName(c) : ""; }).join(" ")}`.toLowerCase().includes(query.toLowerCase()));
  const metrics = [
    { label: "Opportunities", value: filtered.length, color: "#67e8f9" },
    { label: "Open briefs", value: filtered.filter(item => item.oppStatus.toLowerCase() === "open brief").length, color: "#86efac" },
    { label: "Catalog leads", value: filtered.filter(item => item.displayType === "Catalog").length, color: "#ff8bc4" },
    { label: "Pitched", value: filtered.filter(item => item.outreachStatus !== "Not Contacted" && item.outreachStatus !== "Draft").length, color: "#c4b5fd" },
  ];
  const contactsFor = (item: Opportunity) => item.contactIds.map(id => data.contacts.find(contact => contact.id === id)).filter(Boolean) as Row[];
  const pitchesFor = (item: Opportunity) => data.pitches.filter(pitch => item.source === "production" ? pitch.production_id === item.id : pitch.sync_opportunity_id === item.id);
  const selectedContactRows = selected ? contactsFor(selected) : [];
  const chosenSongs = selected ? data.songs.filter(song => selected.suggested.includes(song.id)) : [];
  const catalogIds = data.catalog.map(row => row.song_id);
  const catalogChanged = pitchSongs.length !== catalogIds.length || pitchSongs.some(id => !catalogIds.includes(id));
  const pitchContacts = selected ? (selectedContactRows.length ? selectedContactRows : data.contacts) : [];
  const matchingPlacements = selected ? data.placements.filter(item => item.project_name?.toLowerCase() === selected.name.toLowerCase() || selected.source === "production" && item.project_name?.toLowerCase() === selected.title?.toLowerCase()) : [];

  async function call(body: Row, method = "POST") {
    const response = await fetch("/api/admin/sync-pitches", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Request could not be completed.");
    return result;
  }
  function startCreate() {
    setEditing(null); setFormKind("project"); setForm({ name: "", opportunityType: "Film", company: "", sourceUrl: "", status: "Research Lead", contacts: [], notes: "", guidelines: "", submissionMethod: "", musicalPreferences: "" }); setShowForm(true); setError("");
  }
  function startEdit(item: Opportunity) {
    setSelected(null); setEditing(item); setFormKind(item.source === "production" ? "project" : "catalog"); setForm({ name: item.name, opportunityType: item.displayType, company: item.companyName === "—" ? "" : item.companyName, sourceUrl: item.opportunity_url || item.source_url || "", status: item.opportunity_stage || item.status || "Research Lead", contacts: item.contactIds, notes: item.notes || item.research_notes || item.description || "", guidelines: item.submission_guidelines || "", submissionMethod: item.submission_method || "", musicalPreferences: JSON.stringify(item.musical_preferences || {}, null, 2) }); setShowForm(true); setError("");
  }
  async function saveOpportunity() {
    setBusy(true); setError("");
    try {
      if (formKind === "project") {
        const body = { action: "save-production", id: editing?.source === "production" ? editing.id : undefined, title: form.name, production_type: form.opportunityType, organization: form.company, source_url: form.sourceUrl, research_notes: form.notes, opportunity_stage: form.status, submission_guidelines: form.guidelines, submission_method: form.submissionMethod, musical_preferences: form.musicalPreferences ? JSON.parse(form.musicalPreferences) : null, contact_ids: form.contacts };
        await call(body);
      } else {
        const body = { action: "save-opportunity", id: editing?.source === "catalog" ? editing.id : undefined, project_name: form.name, opportunity_type: form.opportunityType === "Catalog" ? "catalog" : "project", media_type: form.opportunityType, organization: form.company, opportunity_url: form.sourceUrl, opportunity_stage: form.status, status: editing?.source === "catalog" ? editing.status : "Researching", notes: form.notes, submission_guidelines: form.guidelines, submission_method: form.submissionMethod, musical_preferences: form.musicalPreferences ? JSON.parse(form.musicalPreferences) : null, contact_ids: form.contacts };
        await call(body);
      }
      setShowForm(false); await load(); setNotice(editing ? "Opportunity updated." : "Opportunity added.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Opportunity could not be saved. Check the musical preferences JSON."); }
    finally { setBusy(false); }
  }
  function openPitch(item: Opportunity) {
    setPitchKind(item.kind); setPitchContact(item.contactIds[0] || ""); setPitchSongs(item.kind === "catalog" ? data.catalog.map(row => row.song_id) : item.suggested); setPitchMessage(""); setPrivateLink(""); setShowPitch(true); setError("");
  }
  async function createPitch() {
    if (!selected || !pitchContact) return;
    setBusy(true); setError("");
    try {
      const result = await call({ pitch_type: pitchKind, contact_id: pitchContact, production_id: pitchKind === "project" && selected.source === "production" ? selected.id : undefined, sync_opportunity_id: selected.source === "catalog" ? selected.id : undefined, song_ids: pitchKind === "catalog" ? data.catalog.map(row => row.song_id) : pitchSongs, message: pitchMessage, title: selected.name });
      setPrivateLink(result.private_url); await load(); setNotice("Private pitch page is ready. Review it and send manually.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Pitch could not be created."); }
    finally { setBusy(false); }
  }
  async function saveCatalogSelection() {
    setBusy(true); setError("");
    try { await call({ action: "save-catalog", song_ids: pitchSongs }); await load(); setNotice("Shared sync catalog updated."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Catalog selection could not be saved."); }
    finally { setBusy(false); }
  }
  const titleEmail = selected?.name || "Sync opportunity";
  const selectedPitchContact = data.contacts.find(row => row.id === pitchContact);
  const emailHref = privateLink && selectedPitchContact?.email ? `mailto:${encodeURIComponent(selectedPitchContact.email)}?subject=${encodeURIComponent(`${titleEmail} · CHXNDLER music`)}&body=${encodeURIComponent(`Hi ${selectedPitchContact.first_name || selectedPitchContact.display_name || selectedPitchContact.venue || ""},\n\n${pitchMessage || "I’d love to share music for your consideration."}\n\n${privateLink}\n\nBest,\nCHXNDLER`)}` : "";

  return <section className="mb-5">
    <header className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[.62rem] font-black uppercase tracking-[.16em] text-[#67e8f9]">Sync licensing</p><h2 className="mt-1 text-xl font-bold text-white">Sync Opportunities</h2><p className="mt-1 text-xs text-white/45">Project briefs and catalog introduction leads, linked to your existing contacts.</p></div><button type="button" onClick={startCreate} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-xs font-bold text-black">+ Add Opportunity</button></header>
    {error && <p role="alert" className="mb-3 rounded-lg border border-rose-300/20 bg-rose-300/[.06] p-2.5 text-xs text-rose-100">{error}</p>}{notice && <p role="status" className="mb-3 rounded-lg border border-emerald-300/20 bg-emerald-300/[.06] p-2.5 text-xs text-emerald-100">{notice}</p>}
    <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{metrics.map(metric => <div key={metric.label} className="rounded-lg border border-white/[.08] bg-white/[.02] px-3 py-2"><span className="text-[.62rem] font-bold uppercase tracking-wider" style={{ color: metric.color }}>{metric.label}</span><strong className="ml-2 text-sm" style={{ color: metric.color }}>{metric.value}</strong></div>)}</div>
    <div className="mb-3 flex flex-wrap gap-2">{["All", "Film", "Television", "Advertising", "Gaming", "Trailers", "Catalog"].map(value => <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${filter === value ? "border-[#67e8f9]/40 bg-[#67e8f9]/10 text-[#67e8f9]" : "border-white/10 text-white/50 hover:text-white"}`}>{value}</button>)}</div>
    <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search opportunity, company, or contact…" className={`${field} mb-3 mt-0`}/>
    <div className="overflow-x-auto rounded-xl border border-white/10"><table className="w-full min-w-[1120px] border-collapse text-left"><thead className="bg-white/[.035] text-[.62rem] font-bold uppercase tracking-wider text-white/40"><tr>{["Opportunity", "Type", "Company / network", "Associated contacts", "Suggested songs", "Production / submission", "Outreach", "Follow-up", ""].map(name => <th key={name} className="px-3 py-3">{name}</th>)}</tr></thead><tbody className="divide-y divide-white/[.07]">{filtered.map(item => {
      const names = contactsFor(item).map(displayName);
      const songs = data.songs.filter(song => item.suggested.includes(song.id));
      return <tr key={item.key} onClick={() => { setSelected(item); setNotice(""); }} className="cursor-pointer hover:bg-white/[.035]"><td className="px-3 py-3 text-sm font-semibold text-white">{item.name || "Unnamed opportunity"}<span className="mt-1 block text-[.65rem] font-normal text-white/35">{item.source === "production" ? "Production record" : "Opportunity record"}</span></td><td className="px-3 py-3 text-sm text-white/65">{item.displayType}</td><td className="px-3 py-3 text-sm text-white/65">{item.companyName}</td><td className="max-w-48 px-3 py-3 text-xs text-white/60">{names.length ? names.join(", ") : "No contacts linked"}</td><td className="max-w-48 px-3 py-3 text-xs text-white/60">{songs.length ? songs.slice(0, 3).map(song => song.title).join(", ") : "Not selected"}{songs.length > 3 ? ` +${songs.length - 3}` : ""}</td><td className="px-3 py-3 text-xs text-white/65">{item.oppStatus}</td><td className="px-3 py-3 text-xs text-white/65">{item.outreachStatus}</td><td className="px-3 py-3 text-xs text-white/55">{asDate(item.followUp)}</td><td className="px-3 py-3"><button type="button" onClick={event => { event.stopPropagation(); setSelected(item); }} className="whitespace-nowrap rounded-md border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-[#ff9dcd]">View Profile</button></td></tr>;
    })}{!filtered.length && <tr><td colSpan={9} className="px-4 py-12 text-center text-sm text-white/45">No Sync opportunities in this filter. Add a project or catalog lead to begin.</td></tr>}</tbody></table></div>

    {selected && <Modal title={selected.name} subtitle={`${selected.displayType} · ${selected.companyName}`} onClose={() => setSelected(null)} footer={<><button type="button" onClick={() => startEdit(selected)} className="mr-auto rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70">Edit Opportunity</button>{selected.kind === "project" && <button type="button" onClick={() => openPitch(selected)} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-xs font-bold text-black">Pitch Songs</button>}{selected.displayType === "Catalog" && <button type="button" onClick={() => openPitch({ ...selected, kind: "catalog" })} className="rounded-lg border border-[#FD52AF]/45 px-4 py-2.5 text-xs font-bold text-[#ff9dcd]">Pitch Catalog</button>}</>}>
      <div className="grid gap-5 lg:grid-cols-2"><Info title="Opportunity research"><InfoLine label="Company / network" value={selected.companyName}/><InfoLine label="Type" value={selected.displayType}/><InfoLine label="Stage" value={selected.oppStatus}/><InfoLine label="URL" value={selected.opportunity_url || selected.source_url} link/><InfoLine label="Research notes" value={selected.notes || selected.research_notes || selected.description}/><InfoLine label="Source URLs" value={Array.isArray(selected.research_sources) ? selected.research_sources.map((source: any) => typeof source === "string" ? source : source.url).filter(Boolean).join("\n") : ""}/></Info>
      <Info title="Associated contacts">{selectedContactRows.length ? selectedContactRows.map(contact => <div key={contact.id} className="mb-2 rounded-lg border border-white/[.08] p-3"><strong className="text-sm text-white">{displayName(contact)}</strong><p className="mt-1 text-xs text-white/50">{contact.role_title || "Role unknown"} · {contact.company?.name || contact.sync_organization || contact.venue || "Organization unknown"}</p>{contact.email && <a href={`mailto:${contact.email}`} className="mt-1 block text-xs text-[#ff9dcd]">{contact.email}</a>}</div>) : <p className="text-sm text-white/45">No contacts are linked yet.</p>}</Info>
      <Info title="Musical preferences"><pre className="whitespace-pre-wrap break-words text-xs leading-5 text-white/60">{selected.musical_preferences ? JSON.stringify(selected.musical_preferences, null, 2) : selectedContactRows.map(c => c.musical_preferences).filter(Boolean).map(value => typeof value === "string" ? value : JSON.stringify(value)).join("\n") || "No preferences recorded."}</pre></Info>
      <Info title="Submission guidelines"><p className="whitespace-pre-wrap text-sm leading-6 text-white/60">{selected.submission_guidelines || "No submission guidelines recorded."}</p>{selected.submission_method && <p className="mt-2 text-xs text-white/45">Method: {selected.submission_method}</p>}</Info>
      <Info title="Suggested CHXNDLER songs"><div className="flex flex-wrap gap-2">{chosenSongs.length ? chosenSongs.map(song => <span key={song.id} className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-white/65">{song.title}{song.genre ? ` · ${song.genre}` : ""}</span>) : data.songs.slice(0, 12).map(song => <span key={song.id} className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-white/65">{song.title}{song.genre ? ` · ${song.genre}` : ""}</span>)}</div><p className="mt-2 text-[.65rem] text-white/35">Suggestions reflect linked songs and available catalog metadata; no automated match is claimed.</p></Info>
      <Info title="Previous soundtrack placements">{matchingPlacements.length ? matchingPlacements.map(placement => <p key={placement.id} className="text-xs leading-5 text-white/65">{placement.project_name} · {placement.media_type || "Placement"}{placement.placement_date ? ` · ${asDate(placement.placement_date)}` : ""}</p>) : <p className="text-sm text-white/45">No placements verified for this opportunity.</p>}{selected.soundtrack_references && <pre className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-white/50">{JSON.stringify(selected.soundtrack_references, null, 2)}</pre>}</Info></div>
      <Info title="Pitch history"><div className="divide-y divide-white/[.08]">{pitchesFor(selected).map(pitch => <PitchHistory key={pitch.id} pitch={pitch} onUpdate={async patch => { await call({ id: pitch.id, ...patch }, "PATCH"); await load(); }} />)}{selected.source === "catalog" && selected.submitted_at && <p className="py-2 text-xs text-white/60">Legacy submission · {selected.status || "Status unknown"} · {asDate(selected.submitted_at)}{selected.song_id ? ` · ${data.songs.find(song => song.id === selected.song_id)?.title || "Song linked"}` : ""}</p>}{data.legacyOutreach.filter(row => row.sync_opportunity_id === selected.id).map(row => <p key={row.id} className="py-2 text-xs text-white/60">{row.song_title || data.songs.find(song => song.id === row.song_id)?.title || "Song not specified"} · {row.status || "Status unknown"} · {asDate(row.sent_at || row.last_contacted_at)}</p>)}</div>{!pitchesFor(selected).length && !(selected.source === "catalog" && selected.submitted_at) && !data.legacyOutreach.some(row => row.sync_opportunity_id === selected.id) && <p className="text-sm text-white/45">No pitches recorded for this opportunity.</p>}</Info>
    </Modal>}

    {showForm && <Modal title={editing ? "Edit Sync Opportunity" : "Add Sync Opportunity"} subtitle="Research lead, open brief, or catalog introduction" onClose={() => setShowForm(false)} footer={<><button onClick={() => setShowForm(false)} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/65">Cancel</button><button disabled={busy || !form.name.trim()} onClick={() => void saveOpportunity()} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-xs font-bold text-black disabled:opacity-40">{busy ? "Saving…" : "Save opportunity"}</button></>}>
      <label className="block text-xs text-white/55">Opportunity type<select disabled={Boolean(editing)} value={form.opportunityType} onChange={event => { const value = event.target.value; setFormKind(value === "Catalog" ? "catalog" : "project"); setForm((current: Row) => ({ ...current, opportunityType: value, status: value === "Catalog" ? "Catalog Introduction" : "Research Lead" })); }} className={`${field} disabled:opacity-60`}>{["Film", "Television", "Advertising", "Gaming", "Trailers", "Other", "Catalog"].map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="mt-3 block text-xs text-white/55">Opportunity name<input value={form.name} onChange={event => setForm((current: Row) => ({ ...current, name: event.target.value }))} className={field}/></label>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs text-white/55">Company / network<input value={form.company} onChange={event => setForm((current: Row) => ({ ...current, company: event.target.value }))} className={field}/></label><label className="text-xs text-white/55">Opportunity stage<select value={form.status} onChange={event => setForm((current: Row) => ({ ...current, status: event.target.value }))} className={field}>{["Research Lead", "Catalog Introduction", "Open Brief", "Researching", "Ready to Pitch", "Submitted", "In Discussion", "Licensed", "Passed", "Closed"].map(value => <option key={value}>{value}</option>)}</select></label></div>
      <label className="mt-3 block text-xs text-white/55">Opportunity / source URL<input type="url" value={form.sourceUrl} onChange={event => setForm((current: Row) => ({ ...current, sourceUrl: event.target.value }))} placeholder="https://…" className={field}/></label>
      <label className="mt-3 block text-xs text-white/55">Associated contacts<select multiple value={form.contacts} onChange={event => setForm((current: Row) => ({ ...current, contacts: Array.from(event.target.selectedOptions, option => option.value) }))} className={`${field} min-h-28`}>{data.contacts.map(contact => <option key={contact.id} value={contact.id}>{displayName(contact)} · {contact.company?.name || contact.sync_organization || contact.venue || "Sync contact"}</option>)}</select></label>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs text-white/55">Submission method<input value={form.submissionMethod} onChange={event => setForm((current: Row) => ({ ...current, submissionMethod: event.target.value }))} className={field}/></label><label className="text-xs text-white/55">Musical preferences (JSON)<input value={form.musicalPreferences} onChange={event => setForm((current: Row) => ({ ...current, musicalPreferences: event.target.value }))} placeholder='{"genres":["indie pop"]}' className={field}/></label></div>
      <label className="mt-3 block text-xs text-white/55">Submission guidelines<textarea rows={3} value={form.guidelines} onChange={event => setForm((current: Row) => ({ ...current, guidelines: event.target.value }))} className={field}/></label><label className="mt-3 block text-xs text-white/55">Research notes<textarea rows={3} value={form.notes} onChange={event => setForm((current: Row) => ({ ...current, notes: event.target.value }))} className={field}/></label>
    </Modal>}

    {showPitch && selected && <Modal title={pitchKind === "project" ? `Pitch Songs · ${selected.name}` : `Pitch Catalog · ${selected.name}`} subtitle="Prepare a private branded page. Nothing sends automatically." onClose={() => setShowPitch(false)} footer={<><button onClick={() => setShowPitch(false)} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/65">Cancel</button><button disabled={busy || !pitchContact || (pitchKind === "project" && !pitchSongs.length) || (pitchKind === "catalog" && (!data.catalog.length || catalogChanged))} onClick={() => void createPitch()} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-xs font-bold text-black disabled:opacity-40">{busy ? "Preparing…" : pitchKind === "catalog" && catalogChanged ? "Save catalog selection first" : "Create private pitch"}</button></>}>
      <label className="block text-xs text-white/55">Contact<select value={pitchContact} onChange={event => setPitchContact(event.target.value)} className={field}><option value="">Choose linked contact</option>{pitchContacts.map(contact => <option key={contact.id} value={contact.id}>{displayName(contact)} · {contact.email || "email unknown"}</option>)}</select></label>
      <div className="mt-4 max-h-56 space-y-1 overflow-y-auto rounded-lg border border-white/10 p-2">{data.songs.map(song => <label key={song.id} className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm text-white/70"><input type="checkbox" checked={pitchSongs.includes(song.id)} onChange={() => setPitchSongs(current => current.includes(song.id) ? current.filter(id => id !== song.id) : [...current, song.id])} className="accent-[#FD52AF]"/>{song.title}<span className="ml-auto text-xs text-white/35">{song.genre || "Genre unknown"}</span></label>)}</div>
      {pitchKind === "catalog" && <button type="button" disabled={busy} onClick={() => void saveCatalogSelection()} className="mt-2 rounded-md border border-white/15 px-3 py-1.5 text-xs text-white/70 disabled:opacity-40">Save shared catalog selection</button>}
      <label className="mt-4 block text-xs text-white/55">Personalized note<textarea rows={3} value={pitchMessage} onChange={event => setPitchMessage(event.target.value)} className={`${field} leading-5`}/></label>{privateLink && <div className="mt-4 flex flex-wrap gap-2 rounded-lg border border-emerald-300/20 p-3"><a href={privateLink} target="_blank" rel="noreferrer" className="text-xs text-white/80">Preview private page ↗</a>{emailHref && <a href={emailHref} className="text-xs font-bold text-[#ff9dcd]">Open Email Draft</a>}</div>}
    </Modal>}
  </section>;
}

function Modal({ title, subtitle, onClose, footer, children }: { title: string; subtitle?: string; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode }) {
  return <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-5" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><section role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[#101014] shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"><header className="flex items-start justify-between border-b border-white/10 px-5 py-4"><div><h3 className="text-xl font-bold text-white">{title}</h3>{subtitle && <p className="mt-1 text-sm text-white/50">{subtitle}</p>}</div><button type="button" onClick={onClose} className="rounded-lg border border-white/15 px-3 py-2 text-sm text-white/70">Close</button></header><div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">{children}</div>{footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-white/10 px-5 py-3">{footer}</footer>}</section></div>;
}
function Info({ title, children }: { title: string; children: React.ReactNode }) { return <section className="min-w-0"><h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-white/45">{title}</h4>{children}</section>; }
function InfoLine({ label, value, link = false }: { label: string; value?: string; link?: boolean }) { if (!value) return null; return <p className="mb-2 text-sm"><span className="mr-2 text-white/40">{label}:</span>{link && /^https?:\/\//.test(value) ? <a href={value} target="_blank" rel="noreferrer" className="break-all text-[#ff9dcd]">{value}</a> : <span className="whitespace-pre-wrap break-words text-white/65">{value}</span>}</p>; }
function PitchHistory({ pitch, onUpdate }: { pitch: Row; onUpdate: (patch: Row) => void }) { return <article className="flex flex-wrap items-center gap-3 py-2 text-xs"><span className="min-w-36 flex-1 text-white/75">{pitch.title || (pitch.pitch_type === "catalog" ? "Catalog pitch" : "Project pitch")}</span><span className="text-white/45">{pitch.status} · {asDate(pitch.sent_at)}</span>{pitch.private_token && <a href={`/sync-pitch/${pitch.private_token}`} target="_blank" rel="noreferrer" className="text-[#ff9dcd]">Open pitch ↗</a>}<select aria-label="Update pitch status" value={pitch.status || "Draft"} onChange={event => onUpdate({ status: event.target.value })} className="rounded-md border border-white/10 bg-[#101014] px-2 py-1 text-xs text-white">{["Draft", "Sent", "Replied", "Follow-up", "Licensed", "Declined", "Closed"].map(value => <option key={value}>{value}</option>)}</select></article>; }
