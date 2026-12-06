"use client";

import { useEffect, useMemo, useState } from "react";
type Row = Record<string, any>;
const field = "mt-1 w-full rounded-lg border border-white/10 bg-[#101014] px-3 py-2.5 text-sm text-white outline-none focus:border-[#FD52AF]/60";
const contactName = (row: Row) => [row.first_name, row.last_name].filter(Boolean).join(" ") || row.venue || row.email || "Contact";

export default function SyncPitchStudio({ initialContactId = "", initialType = "project" }: { initialContactId?: string; initialType?: "project" | "catalog" }) {
  const [data, setData] = useState<{ contacts: Row[]; songs: Row[]; productions: Row[]; productionContacts: Row[]; pitches: Row[]; catalog: Row[]; schemaReady: boolean }>({ contacts: [], songs: [], productions: [], productionContacts: [], pitches: [], catalog: [], schemaReady: false });
  const [contactId, setContactId] = useState(initialContactId);
  const [pitchType, setPitchType] = useState<"project" | "catalog">("project");
  const [productionId, setProductionId] = useState("");
  const [selectedSongs, setSelectedSongs] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [productionTitle, setProductionTitle] = useState("");
  const [productionType, setProductionType] = useState("Film");
  const [productionUrl, setProductionUrl] = useState("");
  const [productionContacts, setProductionContacts] = useState<string[]>([]);
  const [showProductionForm, setShowProductionForm] = useState(false);

  async function load() {
    const response = await fetch("/api/admin/sync-pitches", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Sync pitch data could not load.");
    setData({ ...result, schemaReady: result.schemaReady !== false });
    setSelectedSongs(current => current.length ? current : (result.catalog || []).map((row: Row) => row.song_id));
  }
  useEffect(() => { void load().catch(cause => setError(cause instanceof Error ? cause.message : "Sync pitch data could not load.")); }, []);
  useEffect(() => { if (initialContactId) setContactId(initialContactId); }, [initialContactId]);
  useEffect(() => { setPitchType(initialType); }, [initialType]);

  const selectedContact = data.contacts.find(row => row.id === contactId);
  const contactProductions = useMemo(() => {
    const ids = new Set(data.productionContacts.filter(row => row.contact_id === contactId).map(row => row.production_id));
    return data.productions.filter(row => ids.has(row.id));
  }, [data, contactId]);
  const contactPitches = data.pitches.filter(row => row.contact_id === contactId);
  const eligibleSongs = data.songs;
  const currentCatalogIds = data.catalog.map(row => row.song_id);

  function toggleSong(id: string) { setSelectedSongs(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]); }
  async function call(url: string, body: Row, method = "POST") {
    const response = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Request could not be completed.");
    return result;
  }
  async function saveProduction() {
    setBusy(true); setError("");
    try {
      const result = await call("/api/admin/sync-pitches", { action: "save-production", title: productionTitle, production_type: productionType, source_url: productionUrl, contact_ids: productionContacts });
      setProductionId(result.id); setProductionTitle(""); setProductionUrl(""); setProductionContacts([]); setShowProductionForm(false); await load(); setNotice("Production saved and linked to selected contacts.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Production could not be saved."); }
    finally { setBusy(false); }
  }
  async function saveCatalog() {
    setBusy(true); setError("");
    try { await call("/api/admin/sync-pitches", { action: "save-catalog", song_ids: selectedSongs }); await load(); setNotice("Shared sync catalog updated."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Catalog could not be saved."); }
    finally { setBusy(false); }
  }
  async function createPitch() {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await call("/api/admin/sync-pitches", { pitch_type: pitchType, contact_id: contactId, production_id: productionId, song_ids: pitchType === "catalog" ? currentCatalogIds : selectedSongs, message, title: pitchType === "catalog" ? "CHXNDLER Sync Catalog" : data.productions.find(row => row.id === productionId)?.title });
      setLink(result.private_url); await load(); setNotice("Private pitch page is ready. Review it, then use Open Email Draft to send manually.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Pitch could not be prepared."); }
    finally { setBusy(false); }
  }
  async function markSent(pitch: Row) {
    await call("/api/admin/sync-pitches", { id: pitch.id, mark_sent: true }, "PATCH"); await load(); setNotice("Pitch marked sent.");
  }
  const recipient = selectedContact ? contactName(selectedContact) : "";
  const subject = pitchType === "catalog" ? "CHXNDLER — Sync-ready music catalog" : `${data.productions.find(row => row.id === productionId)?.title || "Project"} · CHXNDLER music for consideration`;

  return <section className="mb-5 rounded-xl border border-white/10 bg-[#101014] p-4 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[.62rem] font-black uppercase tracking-[.16em] text-[#67e8f9]">Sync licensing</p><h3 className="mt-1 text-lg font-bold text-white">Pitch projects and catalog</h3><p className="mt-1 max-w-2xl text-xs leading-5 text-white/45">Prepare branded private pages for a specific production or the live sync catalog. Nothing is sent automatically.</p></div><button type="button" onClick={() => setShowProductionForm(value => !value)} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/75">+ Add production</button></header>
    {error && <p role="alert" className="mt-3 rounded-lg border border-rose-300/20 bg-rose-300/[.06] p-2.5 text-xs text-rose-100">{error}</p>}{!error && !data.schemaReady && <p role="status" className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/[.05] p-2.5 text-xs text-amber-100">Contacts and songs are loaded. Apply <code>20270109120000_sync_project_and_catalog_pitches.sql</code> to enable productions, pitch history, and private pitch pages.</p>}{notice && <p role="status" className="mt-3 rounded-lg border border-emerald-300/20 bg-emerald-300/[.06] p-2.5 text-xs text-emerald-100">{notice}</p>}
    {showProductionForm && <div className="mt-4 grid gap-3 rounded-lg border border-white/10 bg-black/20 p-3 sm:grid-cols-2"><label className="text-xs text-white/55">Production title<input value={productionTitle} onChange={event => setProductionTitle(event.target.value)} className={field}/></label><label className="text-xs text-white/55">Type<select value={productionType} onChange={event => setProductionType(event.target.value)} className={field}>{["Film","Television","Video game","Advertising","Other"].map(value => <option key={value}>{value}</option>)}</select></label><label className="text-xs text-white/55 sm:col-span-2">Research/source URL<input type="url" value={productionUrl} onChange={event => setProductionUrl(event.target.value)} placeholder="https://…" className={field}/></label><label className="text-xs text-white/55 sm:col-span-2">Associated contacts<select multiple value={productionContacts} onChange={event => setProductionContacts(Array.from(event.target.selectedOptions, option => option.value))} className={`${field} min-h-24`}>{data.contacts.map(row => <option key={row.id} value={row.id}>{contactName(row)} · {row.venue || row.email || ""}</option>)}</select></label><div className="sm:col-span-2 flex justify-end"><button type="button" disabled={busy || !data.schemaReady || !productionTitle.trim()} onClick={() => void saveProduction()} className="rounded-lg bg-[#FD52AF] px-4 py-2 text-xs font-bold text-black disabled:opacity-40">Save production</button></div></div>}

    <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-3"><label className="block text-xs text-white/55">Contact<select value={contactId} onChange={event => setContactId(event.target.value)} className={field}><option value="">Choose a sync contact</option>{data.contacts.map(row => <option key={row.id} value={row.id}>{contactName(row)}{row.venue ? ` · ${row.venue}` : ""}</option>)}</select></label>
        {selectedContact && <div className="rounded-lg border border-white/[.08] bg-black/20 p-3"><p className="text-sm font-semibold text-white">{contactName(selectedContact)}</p><p className="mt-0.5 text-xs text-white/45">{selectedContact.venue || "Organization not recorded"}{selectedContact.email ? ` · ${selectedContact.email}` : ""}</p><p className="mt-2 text-[.68rem] text-white/40">{contactProductions.length} associated productions · {contactPitches.length} pitches</p>{contactProductions.length > 0 && <p className="mt-1 text-xs text-white/55">{contactProductions.map(row => row.title).join(" · ")}</p>}</div>}
        <div className="flex rounded-lg border border-white/10 bg-black/20 p-1"><button type="button" onClick={() => { setPitchType("project"); setLink(""); }} className={`flex-1 rounded-md px-3 py-2 text-xs font-bold ${pitchType === "project" ? "bg-[#FD52AF]/15 text-[#ff9dcd]" : "text-white/50"}`}>Pitch Project</button><button type="button" onClick={() => { setPitchType("catalog"); setLink(""); setSelectedSongs(currentCatalogIds); }} className={`flex-1 rounded-md px-3 py-2 text-xs font-bold ${pitchType === "catalog" ? "bg-[#FD52AF]/15 text-[#ff9dcd]" : "text-white/50"}`}>Pitch Catalog</button></div>
        {pitchType === "project" ? <label className="block text-xs text-white/55">Production<select value={productionId} onChange={event => setProductionId(event.target.value)} className={field}><option value="">Choose a production</option>{data.productions.map(row => <option key={row.id} value={row.id}>{row.title} · {row.production_type || "Production"}</option>)}</select></label> : <p className="rounded-lg border border-white/[.08] bg-black/20 p-3 text-xs leading-5 text-white/55">This page displays the current shared catalog and updates when its song selection changes.</p>}
      </div>
      <div><p className="mb-2 text-xs font-semibold text-white/60">{pitchType === "catalog" ? "Songs in shared catalog" : "Songs for this project"}</p><div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-white/10 bg-black/20 p-2">{eligibleSongs.map(song => { const checked = selectedSongs.includes(song.id); return <label key={song.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-white/75 hover:bg-white/[.04]"><input type="checkbox" checked={checked} onChange={() => { toggleSong(song.id); setLink(""); }} className="accent-[#FD52AF]"/><span className="min-w-0 flex-1 truncate">{song.title}</span><span className="text-white/35">{song.genre || "Genre unknown"}</span></label>; })}{!eligibleSongs.length && <p className="p-3 text-xs text-white/40">No songs were returned from the catalog.</p>}</div>{pitchType === "catalog" && <button type="button" disabled={busy || !data.schemaReady} onClick={() => void saveCatalog()} className="mt-2 rounded-md border border-white/15 px-3 py-1.5 text-xs text-white/70 disabled:opacity-40">Save live catalog selection</button>}
        <label className="mt-3 block text-xs text-white/55">Personalized note<textarea rows={3} value={message} onChange={event => setMessage(event.target.value)} placeholder={pitchType === "project" ? "A short note about why these songs suit the production…" : "Introduce CHXNDLER and the catalog…"} className={`${field} leading-5`}/></label>
        <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => void createPitch()} disabled={busy || !data.schemaReady || !contactId || (pitchType === "project" && (!productionId || !selectedSongs.length)) || (pitchType === "catalog" && !currentCatalogIds.length)} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-xs font-extrabold text-black disabled:cursor-not-allowed disabled:opacity-40">{busy ? "Preparing…" : "Create private pitch"}</button>{link && <><a href={link} target="_blank" rel="noreferrer" className="rounded-lg border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/80">Preview page ↗</a>{selectedContact?.email && <a href={`mailto:${encodeURIComponent(selectedContact.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${message || `Hi ${recipient},\n\nI’d love to share ${pitchType === "catalog" ? "my sync-ready catalog" : `music for ${data.productions.find(row => row.id === productionId)?.title}`} with you.`}\n\n${link}\n\nBest,\nCHXNDLER`)}`} className="rounded-lg border border-[#FD52AF]/40 px-3 py-2.5 text-xs font-bold text-[#ff9dcd]">Open Email Draft</a>}</>}</div>
      </div>
    </div>
    {contactId && <div className="mt-5 border-t border-white/10 pt-4"><h4 className="text-xs font-bold uppercase tracking-wider text-white/50">Pitch history</h4><div className="mt-2 divide-y divide-white/[.07]">{contactPitches.map(pitch => <PitchRow key={pitch.id} pitch={pitch} onUpdate={async (patch: Row) => { await call("/api/admin/sync-pitches", { id: pitch.id, ...patch }, "PATCH"); await load(); }} onSent={() => void markSent(pitch)} />)}{!contactPitches.length && <p className="py-3 text-xs text-white/40">No pitches for this contact yet.</p>}</div></div>}
  </section>;
}

function PitchRow({ pitch, onUpdate, onSent }: { pitch: Row; onUpdate: (patch: Row) => Promise<void>; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState("");
  const privateUrl = pitch.private_token ? `/sync-pitch/${pitch.private_token}` : "";
  return <article className="py-2.5"><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => setOpen(value => !value)} className="min-w-0 flex-1 text-left"><span className="text-xs font-semibold text-white">{pitch.title || pitch.sync_productions?.title || "Sync pitch"}</span><span className="ml-2 text-[.65rem] text-white/40">{pitch.pitch_type === "catalog" ? "Catalog" : "Project"} · {pitch.status} · {pitch.sent_at ? new Date(pitch.sent_at).toLocaleDateString() : "Not sent"}</span></button>{privateUrl && <a href={privateUrl} target="_blank" rel="noreferrer" className="rounded-md border border-white/15 px-2 py-1 text-[.65rem] text-white/70">Preview page ↗</a>}<select aria-label="Pitch status" value={pitch.status} onChange={event => void onUpdate({ status: event.target.value })} className="rounded-md border border-white/10 bg-[#101014] px-2 py-1 text-xs text-white">{["Draft","Sent","Replied","Follow-up","Licensed","Declined","Closed"].map(value => <option key={value}>{value}</option>)}</select>{pitch.status === "Draft" && <button type="button" onClick={onSent} className="rounded-md border border-[#FD52AF]/35 px-2 py-1 text-[.65rem] text-[#ff9dcd]">Mark sent</button>}</div>{open && <div className="mt-2 grid gap-2 rounded-lg bg-black/20 p-3 sm:grid-cols-2"><p className="text-xs leading-5 text-white/60 sm:col-span-2">{pitch.message || "No note saved."}</p>{pitch.sent_at && <p className="text-[.68rem] text-white/40">Sent {new Date(pitch.sent_at).toLocaleString()}</p>}<label className="text-[.68rem] text-white/50">Follow-up date<input type="date" defaultValue={pitch.follow_up_at || ""} onBlur={event => void onUpdate({ follow_up_at: event.target.value })} className={field}/></label><label className="text-[.68rem] text-white/50 sm:col-span-2">Reply or internal response<textarea value={reply} onChange={event => setReply(event.target.value)} rows={2} className={field}/></label><button type="button" onClick={() => void onUpdate({ reply })} className="justify-self-start rounded-md border border-white/15 px-3 py-1.5 text-xs text-white/70">Save reply</button></div>}</article>;
}
