"use client";
import { useEffect, useMemo, useState } from "react";

type Contact = { id: string; first_name: string | null; last_name: string | null; display_name?: string | null; email: string | null; phone: string | null; venue: string | null; note: string | null; industry_category: string; categories?: string[]; role_title?: string | null; contact_type?: string | null; website_url?: string | null; curator_profile_url?: string | null; curator_public_links?: unknown; curator_social_handles?: unknown; curator_data_source?: string | null; curator_data_retrieved_at?: string | null; source_url?: string | null; verified_at?: string | null; outreach_eligible?: boolean; social_profiles?: Record<string,string>; relationship: string | null; referred_by: string | null; connection_status: string; last_contacted_at: string | null; follow_up_at: string | null; site_profile_status: "unknown" | "has_profile" | "no_profile"; sources: string[]; editable: boolean };
const statuses = ["not_contacted", "connected", "follow_up", "active", "do_not_contact"];
const standardContactCategories = ["Artist", "Brand / Business", "Booking / Venue", "Friend", "Influencer", "Management", "Media / Press", "Musician / Producer", "Playlist", "Radio", "Record Label", "Recording / Production", "Sync", "Video / Film", "Other"];
const statusLabel: Record<string, string> = { not_contacted: "Not contacted", connected: "Connected", follow_up: "Follow up", active: "Active connection", do_not_contact: "Do not contact" };
const profileStatusLabel: Record<Contact["site_profile_status"], string> = { unknown: "Not checked", has_profile: "Has a profile", no_profile: "No profile" };
const categoryPalette = ["#f9a8d4", "#c4b5fd", "#7dd3fc", "#86efac", "#fcd34d", "#fdba74", "#67e8f9", "#a5b4fc", "#fda4af", "#bef264", "#d8b4fe", "#5eead4"];
const categoryTone = (category: string) => {
  const value = category.toLowerCase();
  if (value.includes("venue") || value.includes("booking")) return { color: "#86efac", background: "rgba(34,197,94,.14)", borderColor: "rgba(34,197,94,.38)" };
  if (value.includes("influencer")) return { color: "#fcd34d", background: "rgba(245,158,11,.14)", borderColor: "rgba(245,158,11,.38)" };
  if (value.includes("recording") || value.includes("mastering") || value.includes("production")) return { color: "#67e8f9", background: "rgba(6,182,212,.14)", borderColor: "rgba(6,182,212,.38)" };
  if (value.includes("film") || value.includes("video")) return { color: "#7dd3fc", background: "rgba(56,189,248,.14)", borderColor: "rgba(56,189,248,.38)" };
  if (value.includes("connection") || value.includes("friend")) return { color: "#d8b4fe", background: "rgba(168,85,247,.14)", borderColor: "rgba(168,85,247,.38)" };
  if (value.includes("sync")) return { color: "#a5b4fc", background: "rgba(99,102,241,.14)", borderColor: "rgba(99,102,241,.38)" };
  if (value.includes("playlist")) return { color: "#fdba74", background: "rgba(249,115,22,.14)", borderColor: "rgba(249,115,22,.38)" };
  if (["producer", "artist", "musician", "influencer"].some(term => value.includes(term))) return { color: "#f9a8d4", background: "rgba(236,72,153,.14)", borderColor: "rgba(236,72,153,.38)" };
  if (value.includes("management") || value.includes("label")) return { color: "#c4b5fd", background: "rgba(139,92,246,.14)", borderColor: "rgba(139,92,246,.38)" };
  if (value.includes("press") || value.includes("media") || value.includes("playlist")) return { color: "#7dd3fc", background: "rgba(56,189,248,.14)", borderColor: "rgba(56,189,248,.38)" };
  if (value.includes("radio")) return { color: "#fcd34d", background: "rgba(245,158,11,.14)", borderColor: "rgba(245,158,11,.38)" };
  if (value.includes("brand") || value.includes("business")) return { color: "#86efac", background: "rgba(34,197,94,.14)", borderColor: "rgba(34,197,94,.38)" };
  let hash = 0;
  for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  const color = categoryPalette[Math.abs(hash) % categoryPalette.length];
  return { color, background: `${color}20`, borderColor: `${color}55` };
};
const blank = { first_name: "", last_name: "", display_name: "", email: "", phone: "", venue: "", industry_category: "Other", categories: [] as string[], role_title: "", contact_type: "", website_url: "", curator_profile_url: "", curator_public_links: "", curator_social_handles: "", curator_data_source: "", curator_data_retrieved_at: "", source_url: "", relationship: "", referred_by: "", note: "", follow_up_at: "", outreach_eligible: true };
const dateValue = (value: string | null) => value ? value.slice(0, 10) : "";
const canonicalCategory = (value: string) => {
  const normalized = value.trim();
  if (/^pie\s*shop$/i.test(normalized)) return "Venue / Booking";
  if (/^gig\s*outreach$/i.test(normalized)) return "Gig";
  return normalized;
};
const displayCategory = (value: string) => canonicalCategory(value).toLocaleUpperCase();
function ContactCategoryPicker({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  return <div className="mt-2 flex flex-wrap gap-1.5">{standardContactCategories.map(category => {
    const selected = value.map(canonicalCategory).includes(canonicalCategory(category));
    return <button key={category} type="button" aria-pressed={selected} onClick={() => onChange(selected ? value.filter(item => canonicalCategory(item) !== canonicalCategory(category)) : [...value, canonicalCategory(category)])} className={`rounded-full border px-2.5 py-1.5 text-[.68rem] font-semibold transition ${selected ? "border-[#FD52AF]/55 bg-[#FD52AF]/15 text-[#ff9dcd]" : "border-white/10 bg-white/[.025] text-white/55 hover:border-white/25 hover:text-white/80"}`}>{category}</button>;
  })}</div>;
}

export default function IndustryConnectionsTab({ onPitchContact, onPitchSyncContact, onOpenOpportunity, initialContactId, onInitialContactOpened }: { onPitchContact?: (contactId: string) => void; onPitchSyncContact?: (contactId: string, type: "project" | "catalog") => void; onOpenOpportunity?: (opportunityId: string) => void; initialContactId?: string; onInitialContactOpened?: () => void } = {}) {
  const [contacts, setContacts] = useState<Contact[]>([]), [query, setQuery] = useState(""), [category, setCategory] = useState("All"), [statusFilter, setStatusFilter] = useState("All statuses"), [columnFilters, setColumnFilters] = useState({ category: "", organization: "" }), [activeColumn, setActiveColumn] = useState<keyof typeof columnFilters | null>(null), [draft, setDraft] = useState(blank), [editingId, setEditingId] = useState<string | null>(null), [editDraft, setEditDraft] = useState(blank), [adding, setAdding] = useState(false), [error, setError] = useState(""), [loading, setLoading] = useState(true), [deleting, setDeleting] = useState(false), [profile, setProfile] = useState<Contact | null>(null), [categoryMenuId, setCategoryMenuId] = useState<string | null>(null);
  const [directory, setDirectory] = useState<any>(null);
  const [syncPitchData, setSyncPitchData] = useState<any>(null);
  const [addingPlaylistForContact, setAddingPlaylistForContact] = useState(false);
  const [contactPlaylistDraft, setContactPlaylistDraft] = useState({ playlist_name: "", platform: "Spotify", playlist_url: "" });
  const [existingPlaylistId, setExistingPlaylistId] = useState("");
  async function load() { setLoading(true); setError(""); const response = await fetch("/api/admin/contact-directory", { cache: "no-store" }); const result = await response.json(); if (!response.ok) { setError(result.error || "Unable to load contacts."); setLoading(false); return; } setContacts(result.contacts || []); setLoading(false); }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!categoryMenuId) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const openMenu = document.querySelector(`[data-contact-category-menu="${categoryMenuId}"]`);
      if (!(event.target instanceof Node) || !openMenu?.contains(event.target)) setCategoryMenuId(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setCategoryMenuId(null); };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [categoryMenuId]);
  const categories = useMemo(() => ["All", ...new Set(contacts.map(item => canonicalCategory(item.industry_category || "Other")))].sort(), [contacts]);
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    contacts.forEach(contact => {
      const value = canonicalCategory(contact.industry_category || "Other");
      if (value.toLocaleLowerCase() === "guest profile") return;
      counts.set(value, (counts.get(value) || 0) + 1);
    });
    return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [contacts]);
  const contactKpiColor = category === "All" ? "#FD52AF" : categoryTone(category).color;
  const searchTerms = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const visible = contacts.filter(contact => {
    const contactCategories = (contact.categories?.length ? contact.categories : [contact.industry_category || "Other"]).map(canonicalCategory);
    const text = `${contact.first_name || ""} ${contact.last_name || ""} ${contact.email || ""} ${contact.phone || ""} ${contact.venue || ""} ${contactCategories.join(" ")} ${contact.role_title || ""} ${contact.relationship || ""} ${contact.referred_by || ""} ${contact.note || ""} ${contact.sources.join(" ")}`.toLowerCase();
    const columns = { category: canonicalCategory(contact.industry_category || "Other"), organization: [contact.venue, contact.relationship].filter(Boolean).join(" · ") || "—" };
    const matchesSearch = searchTerms.every(term => text.includes(term));
    const matchesFilters = (category === "All" || columns.category === category) && (statusFilter === "All statuses" || contact.connection_status === statusFilter) && Object.entries(columnFilters).every(([key, value]) => !value || columns[key as keyof typeof columns] === value);
    return matchesSearch && matchesFilters;
  }).sort((a, b) => {
    const dateA = a.follow_up_at ? Date.parse(a.follow_up_at) : Number.POSITIVE_INFINITY;
    const dateB = b.follow_up_at ? Date.parse(b.follow_up_at) : Number.POSITIVE_INFINITY;
    if (dateA !== dateB) return dateA - dateB;
    return `${a.first_name || ""} ${a.last_name || ""}`.localeCompare(`${b.first_name || ""} ${b.last_name || ""}`);
  });
  const filterOptions = (column: keyof typeof columnFilters) => [...new Set(contacts.map(contact => column === "category" ? canonicalCategory(contact.industry_category || "Other") : [contact.venue, contact.relationship].filter(Boolean).join(" · ") || "—"))].sort();
  const filterHeader = (label: string, column: keyof typeof columnFilters) => <div className="relative"><button type="button" onClick={() => setActiveColumn(current => current === column ? null : column)} aria-expanded={activeColumn === column} className={`text-left uppercase tracking-wider hover:text-white ${columnFilters[column] ? "text-[#ff9dce]" : ""}`}>{label}{columnFilters[column] ? " •" : ""}</button>{activeColumn === column && <div className={`absolute left-0 top-full z-30 mt-2 rounded-lg border border-white/15 bg-[#15151b] p-2 shadow-xl ${column === "category" ? "min-w-72" : "min-w-48"}`}>{column === "category" ? <div role="listbox" aria-label="Filter by category" className="max-h-72 overflow-y-auto">{[{ value: "", label: "All category" }, ...filterOptions(column).map(value => ({ value, label: displayCategory(value) }))].map(option => { const tone = option.value ? categoryTone(option.value) : null; return <button key={option.value || "all"} type="button" role="option" aria-selected={columnFilters[column] === option.value} onClick={() => { setColumnFilters(current => ({ ...current, [column]: option.value })); setActiveColumn(null); }} className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition hover:bg-white/[.07] ${columnFilters[column] === option.value ? "bg-white/[.07] text-white" : "text-white/80"}`}><span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={tone ? { background: tone.color, boxShadow: `0 0 9px ${tone.color}66` } : { background: "#a1a1aa" }}/><span className="flex-1">{option.label}</span>{columnFilters[column] === option.value && <span aria-hidden="true" className="text-[#FD52AF]">✓</span>}</button>; })}</div> : <select autoFocus aria-label={`Filter by ${label.toLowerCase()}`} value={columnFilters[column]} onChange={event => { setColumnFilters(current => ({ ...current, [column]: event.target.value })); setActiveColumn(null); }} className="w-full rounded-md border border-white/10 bg-[#101014] px-3 py-2 text-sm text-white"><option value="">All {label.toLowerCase()}</option>{filterOptions(column).map(value => <option key={value} value={value}>{value}</option>)}</select>}{columnFilters[column] && <button type="button" onClick={() => { setColumnFilters(current => ({ ...current, [column]: "" })); setActiveColumn(null); }} className="mt-2 px-2 py-1 text-xs text-[#ff9dcd]">Clear filter</button>}</div>}</div>;
  async function update(contact: Contact, fields: Record<string, unknown>) {
    const promotedContact = {
      first_name: contact.first_name || "",
      last_name: contact.last_name || "",
      display_name: contact.display_name || "",
      email: contact.email || "",
      phone: contact.phone || "",
      venue: contact.venue || "",
      note: contact.note || "",
      industry_category: contact.industry_category || "Other",
      categories: (contact.categories || [contact.industry_category || "Other"]).map(canonicalCategory),
      role_title: contact.role_title || "",
      contact_type: contact.contact_type || "",
      website_url: contact.website_url || "",
      source_url: contact.source_url || "",
      verified_at: contact.verified_at || null,
      outreach_eligible: contact.outreach_eligible !== false,
      relationship: contact.relationship || "",
      referred_by: contact.referred_by || "",
      connection_status: contact.connection_status,
      follow_up_at: contact.follow_up_at,
      ...fields,
    };
    const response = await fetch("/api/admin/industry-connections", {
      method: contact.editable ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(contact.editable ? { id: contact.id, ...fields } : promotedContact),
    });
    const result = await response.json();
    if (response.ok) {
      if (contact.editable) setContacts(current => current.map(item => item.id === contact.id ? { ...item, ...fields } as Contact : item));
      else await load();
    }
    else setError(result.error || "Unable to save contact.");
  }
  async function addContact(event: React.FormEvent) {
    event.preventDefault(); setError("");
    const response = await fetch("/api/admin/industry-connections", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) });
    const result = await response.json();
    if (!response.ok) { setError(result.error || "Unable to add contact."); return; }
    setDraft(blank); setAdding(false); await load();
  }
  async function saveDetails(event: React.FormEvent, contact: Contact) {
    event.preventDefault();
    const response = await fetch("/api/admin/industry-connections", {
      method: contact.editable ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...(contact.editable ? { id: contact.id } : {}), ...editDraft, curator_public_links: String(editDraft.curator_public_links || "").split(/[\n,]+/).map((item: string) => item.trim()).filter(Boolean), curator_social_handles: String(editDraft.curator_social_handles || "").split(/[\n,]+/).map((item: string) => item.trim()).filter(Boolean) }),
    });
    const result = await response.json();
    if (!response.ok) { setError(result.error || "Unable to update connection."); return; }
    setEditingId(null); setProfile(null); await load();
  }
  function openProfile(contact: Contact) {
    setProfile(contact);
    setEditingId(contact.id);
    setEditDraft({ first_name: contact.first_name || "", last_name: contact.last_name || "", display_name: contact.display_name || "", email: contact.email || "", phone: contact.phone || "", venue: contact.venue || "", industry_category: contact.industry_category || "Other", categories: (contact.categories || [contact.industry_category || "Other"]).map(canonicalCategory), role_title: contact.role_title || "", contact_type: contact.contact_type || "", website_url: contact.website_url || "", source_url: contact.source_url || "", relationship: contact.relationship || "", referred_by: contact.referred_by || "", note: contact.note || "", follow_up_at: dateValue(contact.follow_up_at), outreach_eligible: contact.outreach_eligible !== false, curator_profile_url: contact.curator_profile_url || "", curator_public_links: Array.isArray(contact.curator_public_links) ? contact.curator_public_links.join("\n") : "", curator_social_handles: Array.isArray(contact.curator_social_handles) ? contact.curator_social_handles.join("\n") : "", curator_data_source: contact.curator_data_source || "", curator_data_retrieved_at: dateValue(contact.curator_data_retrieved_at || null) });
    setError("");
    void fetch("/api/admin/outreach-directory", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(data => setDirectory(data));
    void fetch("/api/admin/sync-pitches", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(data => setSyncPitchData(data));
  }
  useEffect(() => {
    if (!initialContactId || loading) return;
    const contact = contacts.find(item => item.id === initialContactId);
    if (contact) { openProfile(contact); onInitialContactOpened?.(); }
  }, [initialContactId, loading, contacts]);
  async function deleteContact(contact: Contact) {
    const canRemove = contact.editable || contact.id.startsWith("phone-signup:");
    if (!canRemove || !window.confirm(`Remove ${[contact.first_name, contact.last_name].filter(Boolean).join(" ") || "this contact"} from your contacts? This cannot be undone.`)) return;
    setDeleting(true); setError("");
    try {
      const response = await fetch("/api/admin/industry-connections", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: contact.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to delete this contact.");
      setProfile(null); setEditingId(null); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete this contact."); }
    finally { setDeleting(false); }
  }
  async function createPlaylistForContact() {
    if (!profile || !contactPlaylistDraft.playlist_name.trim()) return;
    setError("");
    try {
      const created = await fetch("/api/admin/outreach-directory", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "save-playlist", ...contactPlaylistDraft }) }), playlistResult = await created.json();
      if (!created.ok) throw new Error(playlistResult.error || "Playlist could not be created.");
      const linked = await fetch("/api/admin/outreach-directory", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "link-playlist-contact", playlistId: playlistResult.id, contactId: profile.id, primary: true, relationshipType: "Curator", verificationSource: contactPlaylistDraft.playlist_url || "Manually verified in Contacts", lastVerifiedAt: new Date().toISOString() }) }), linkResult = await linked.json();
      if (!linked.ok) throw new Error(linkResult.error || "Playlist was created but the contact could not be linked.");
      setAddingPlaylistForContact(false); setContactPlaylistDraft({ playlist_name: "", platform: "Spotify", playlist_url: "" });
      const refreshed = await fetch("/api/admin/outreach-directory", { cache: "no-store" }); if (refreshed.ok) setDirectory(await refreshed.json());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Playlist could not be created."); }
  }
  async function linkExistingPlaylistToContact() {
    if (!profile || !existingPlaylistId) return;
    const response = await fetch("/api/admin/outreach-directory", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "link-playlist-contact", playlistId: existingPlaylistId, contactId: profile.id, relationshipType: "Curator", verificationSource: "Manually verified in Contacts", lastVerifiedAt: new Date().toISOString() }) }), result = await response.json();
    if (!response.ok) { setError(result.error || "Playlist could not be linked."); return; }
    setExistingPlaylistId(""); const refreshed = await fetch("/api/admin/outreach-directory", { cache: "no-store" }); if (refreshed.ok) setDirectory(await refreshed.json());
  }
  return <section>
    <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-stretch">
      <div className="rounded-xl border px-4 py-3 lg:w-56 lg:shrink-0" style={{ borderColor: `${contactKpiColor}55`, backgroundColor: `${contactKpiColor}10` }}>
        <p className="text-4xl font-black leading-none" style={{ color: contactKpiColor }}>{loading ? "—" : visible.filter(contact => canonicalCategory(contact.industry_category || "Other").toLocaleLowerCase() !== "guest profile").length.toLocaleString()}</p>
        <p className="mt-2 text-sm font-bold uppercase tracking-[.14em] text-white/65">Contacts</p>
      </div>
      <section aria-label="Contacts by category" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[.025] px-4 py-3">
        <h3 className="text-xs font-bold uppercase tracking-[.14em] text-white/55">Contacts by category</h3>
        {categoryCounts.length ? <div className="mt-3 max-h-36 space-y-2 overflow-y-auto pr-1">
          {categoryCounts.map(({ name, count }) => <button key={name} type="button" aria-pressed={category === name} aria-label={`Filter people by ${name}: ${count}`} onClick={() => setCategory(current => current === name ? "All" : name)} className={`grid w-full grid-cols-[minmax(5rem,9rem)_minmax(4rem,1fr)_2rem] items-center gap-2 rounded text-left text-xs transition hover:bg-white/[.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FD52AF] ${category === name ? "bg-white/[.05]" : ""}`}>
            <span className="truncate" style={{ color: categoryTone(name).color }} title={displayCategory(name)}>{displayCategory(name)}</span>
            <span className="h-2 overflow-hidden rounded-full bg-white/[.07]" aria-hidden="true"><span className="block h-full rounded-full bg-[#FD52AF]" style={{ width: `${Math.max(3, (count / Math.max(...categoryCounts.map(item => item.count))) * 100)}%` }} /></span>
            <span className="text-right tabular-nums text-white/45">{count}</span>
          </button>)}
        </div> : <p className="mt-3 text-xs text-white/40">{loading ? "Loading categories…" : "No categories yet."}</p>}
      </section>
    </div>
    <div className="mb-4 flex flex-col gap-2 sm:flex-row"><input value={query} onChange={e => { const value = e.target.value; setQuery(value); if (value.trim()) { setCategory("All"); setStatusFilter("All statuses"); setColumnFilters({ category: "", organization: "" }); setActiveColumn(null); } }} placeholder="Search people, companies, roles…" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm"/><select aria-label="Filter by industry" value={category} onChange={e => setCategory(e.target.value)} className="rounded-lg border border-white/10 bg-[#111116] px-3 py-2.5 text-sm">{categories.map(value => <option key={value} value={value}>{value === "All" ? value : displayCategory(value)}</option>)}</select><select aria-label="Filter by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-lg border border-white/10 bg-[#111116] px-3 py-2.5 text-sm"><option>All statuses</option>{statuses.map(value => <option key={value} value={value}>{statusLabel[value]}</option>)}</select><button onClick={() => setAdding(value => !value)} className="rounded-lg bg-[#ff3ea5] px-4 py-2.5 text-sm font-bold text-black">{adding ? "Close" : "+ Add connection"}</button></div>
    {error && <p className="mb-4 rounded-lg border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-200">{error}</p>}
    {adding && <form onSubmit={addContact} className="mb-5 grid gap-3 rounded-xl border border-[#ff3ea5]/25 bg-white/[.03] p-4 sm:grid-cols-2">{(["first_name","last_name","display_name","email","phone","venue","role_title","contact_type","website_url","source_url","industry_category","relationship","referred_by"] as const).map(field => <label key={field} className="text-xs capitalize text-white/60">{field.replaceAll("_", " ")}<input required={field === "first_name"} type={field === "email" ? "email" : "text"} value={draft[field]} onChange={event => setDraft(current => ({ ...current, [field]: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-sm text-white"/></label>)}<label className="text-xs text-white/60 sm:col-span-2">Contact categories<ContactCategoryPicker value={draft.categories} onChange={categories => setDraft(current => ({ ...current, categories }))}/></label><label className="flex items-center gap-2 text-xs text-white/60 sm:col-span-2"><input type="checkbox" checked={draft.outreach_eligible} onChange={event => setDraft(current => ({ ...current, outreach_eligible: event.target.checked }))} className="accent-[#FD52AF]"/>Eligible for outreach</label><label className="text-xs text-white/60 sm:col-span-2">Notes<textarea value={draft.note} onChange={event => setDraft(current => ({ ...current, note: event.target.value }))} rows={3} className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-sm text-white"/></label><button className="justify-self-start rounded-lg border border-white/20 px-4 py-2 text-sm sm:col-span-2">Save connection</button></form>}
    {loading ? <p className="p-8 text-center text-white/45">Loading connections…</p> : <div className="overflow-x-auto divide-y divide-white/[.07]">
      <div className="grid min-w-[720px] grid-cols-[minmax(0,1.05fr)_minmax(7rem,.8fr)_minmax(8rem,1fr)_minmax(10rem,1.3fr)] gap-4 border-b border-white/10 py-2 text-[.65rem] font-semibold uppercase tracking-wider text-white/35"><span>Contact</span>{filterHeader("Category", "category")}{filterHeader("Organization / role", "organization")}<span>Notes</span></div>
      {visible.map(contact => <article key={contact.id} className="min-w-[720px] py-3">
      <div className="grid grid-cols-[minmax(0,1.05fr)_minmax(7rem,.8fr)_minmax(8rem,1fr)_minmax(10rem,1.3fr)] items-center gap-x-4">
        <div className="min-w-0"><button type="button" onClick={() => openProfile(contact)} aria-label={`${[contact.first_name, contact.last_name].filter(Boolean).join(" ") || "Unnamed contact"}${contact.site_profile_status === "has_profile" ? ", has a chxndler.world profile" : ""}`} className="block max-w-full truncate text-left text-sm font-semibold text-white hover:text-[#ff9dce] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3ea5]">{contact.site_profile_status === "has_profile" && <span aria-hidden="true" title="Has a chxndler.world profile" className="mr-1 text-amber-300">★</span>}{[contact.first_name, contact.last_name].filter(Boolean).join(" ") || "Unnamed contact"}</button><p className="truncate text-[.68rem] text-white/40">{contact.email || contact.phone || "No contact details"}</p>{contact.sources.filter(source => source !== "Personal contacts").length > 0 && <p className="truncate text-[.58rem] text-white/30">{contact.sources.filter(source => source !== "Personal contacts").join(" · ")}</p>}</div>
        <div className="relative" data-contact-category-menu={contact.id}><button type="button" onClick={() => setCategoryMenuId(current => current === contact.id ? null : contact.id)} aria-expanded={categoryMenuId === contact.id} aria-label={`Change category for ${contact.first_name || "contact"}`} title="Change contact category" className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[.68rem] font-semibold transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FD52AF]" style={categoryTone(contact.industry_category || "Other")}><span className="truncate">{displayCategory(contact.industry_category || "Other")}</span><span aria-hidden="true" className="text-[.55rem] opacity-70">▾</span></button>{categoryMenuId === contact.id && <div role="listbox" aria-label="Choose contact category" className="absolute left-0 top-full z-40 mt-2 max-h-64 min-w-52 overflow-y-auto rounded-xl border border-white/15 bg-[#15151b] p-1.5 shadow-xl">{[...new Set([contact.industry_category || "Other", ...standardContactCategories, ...categories.filter(value => value !== "All")].map(canonicalCategory))].sort((a, b) => a.localeCompare(b)).map(value => { const tone = categoryTone(value); const selected = canonicalCategory(contact.industry_category || "Other") === value; return <button key={value} type="button" role="option" aria-selected={selected} onClick={() => { setCategoryMenuId(null); if (!selected) void update(contact, { industry_category: canonicalCategory(value) }); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-white/[.07]" style={{ color: tone.color }}><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: tone.color, boxShadow: `0 0 8px ${tone.color}55` }}/><span className="flex-1" style={{ color: tone.color }}>{displayCategory(value)}</span>{selected && <span aria-hidden="true" className="text-[#FD52AF]">✓</span>}</button>; })}</div>}</div>
        <span className="min-w-0 truncate text-xs text-white/55">{[contact.venue, contact.relationship].filter(Boolean).join(" · ") || "—"}</span>
        <button type="button" onClick={() => openProfile(contact)} title={contact.note || "Open contact profile to add notes"} className="min-w-0 truncate text-left text-xs text-white/55 hover:text-white">{contact.note || "—"}</button>
      </div>
    </article>)}{visible.length === 0 && <p className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-white/45">{contacts.length ? "No matching connections." : "No contacts found. Add a contact or reload the directory."}</p>}</div>}
    {profile && (
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        role="presentation"
        onMouseDown={event => {
          if (event.target === event.currentTarget) {
            setProfile(null);
            setEditingId(null);
          }
        }}
      >
        <section role="dialog" aria-modal="true" aria-labelledby="contact-profile-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/10 bg-[#111116] p-5 shadow-2xl sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[.65rem] font-bold uppercase tracking-[.16em] text-[#ff62b2]">Contact profile</p>
              <h2 id="contact-profile-title" className="mt-1 break-words text-2xl font-bold">{[profile.first_name, profile.last_name].filter(Boolean).join(" ") || "Unnamed contact"}</h2>
              <p className="mt-1 text-sm text-white/50">{profile.relationship || profile.industry_category}</p>
            </div>
            <button type="button" aria-label="Close contact profile" onClick={() => { setProfile(null); setEditingId(null); }} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-white/65 hover:text-white">Close</button>
          </div>
          {editingId === profile.id ? (
            <form onSubmit={event => void saveDetails(event, profile)} className="mt-5 grid gap-3 sm:grid-cols-2">
              {(["first_name", "last_name", "display_name", "email", "phone", "venue", "role_title", "contact_type", "website_url", "curator_profile_url", "curator_data_source", "curator_data_retrieved_at", "source_url", "industry_category", "relationship", "referred_by"] as const).map(field => (
                <label key={field} className="text-xs capitalize text-white/55">
                  {field.replaceAll("_", " ")}
                  <input type={field === "email" ? "email" : field === "curator_data_retrieved_at" ? "date" : "text"} value={editDraft[field]} onChange={event => setEditDraft(current => ({ ...current, [field]: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 p-2 text-sm text-white" />
                </label>
              ))}
              <label className="text-xs text-white/55 sm:col-span-2">Curator public links<textarea rows={2} value={editDraft.curator_public_links} onChange={event => setEditDraft(current => ({ ...current, curator_public_links: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 p-2 text-sm text-white" placeholder="One URL per line" /></label><label className="text-xs text-white/55 sm:col-span-2">Curator social profiles<textarea rows={2} value={editDraft.curator_social_handles} onChange={event => setEditDraft(current => ({ ...current, curator_social_handles: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 p-2 text-sm text-white" placeholder="One profile URL per line" /></label><label className="text-xs text-white/55 sm:col-span-2">Contact categories<ContactCategoryPicker value={editDraft.categories || []} onChange={categories => setEditDraft(current => ({ ...current, categories }))}/></label>
              <label className="flex items-center gap-2 text-xs text-white/55 sm:col-span-2"><input type="checkbox" checked={editDraft.outreach_eligible !== false} onChange={event => setEditDraft(current => ({ ...current, outreach_eligible: event.target.checked }))} className="accent-[#FD52AF]"/>Eligible for outreach</label>
              <label className="text-xs text-white/55 sm:col-span-2">Notes<textarea rows={3} value={editDraft.note} onChange={event => setEditDraft(current => ({ ...current, note: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 p-2 text-sm text-white" /></label>
              <label className="text-xs text-white/55">Follow-up date<input type="date" value={editDraft.follow_up_at} onChange={event => setEditDraft(current => ({ ...current, follow_up_at: event.target.value }))} className="mt-1 block rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white" /></label>
              {error && <p role="alert" className="rounded-lg border border-red-300/20 bg-red-300/[.06] p-3 text-sm text-red-100 sm:col-span-2">{error}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">{profile.editable || profile.id.startsWith("phone-signup:") ? <button type="button" disabled={deleting} onClick={() => void deleteContact(profile)} className="rounded-lg border border-red-300/25 px-4 py-2 text-sm text-red-200 hover:bg-red-300/10 disabled:opacity-50">{deleting ? "Removing…" : "Remove contact"}</button> : <p className="text-xs text-white/40">Saving creates an editable contact linked to this record.</p>}<button disabled={deleting} className="rounded-lg bg-[#ff3ea5] px-4 py-2 text-sm font-bold text-black disabled:opacity-50">Save details</button></div>
            </form>
          ) : (
            <div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  { label: "Email", value: profile.email },
                  { label: "Phone", value: profile.phone },
                  { label: "Organization", value: profile.venue },
                  { label: "Contact categories", value: (profile.categories?.length ? profile.categories : [profile.industry_category]).map(displayCategory).join(" · ") },
                  { label: "Role / title", value: profile.role_title || profile.relationship },
                  { label: "Website", value: profile.website_url },
                  { label: "Curator profile", value: profile.curator_profile_url },
                  { label: "Curator data source", value: profile.curator_data_source },
                  { label: "Curator data retrieved", value: profile.curator_data_retrieved_at ? dateValue(profile.curator_data_retrieved_at) : null },
                  { label: "Curator public links", value: Array.isArray(profile.curator_public_links) ? profile.curator_public_links.join(" · ") : null },
                  { label: "Curator social profiles", value: Array.isArray(profile.curator_social_handles) ? profile.curator_social_handles.join(" · ") : null },
                  { label: "chxndler.world profile", value: profileStatusLabel[profile.site_profile_status || "unknown"] },
                  { label: "Referred by", value: profile.referred_by },
                  { label: "Last contacted", value: profile.last_contacted_at ? dateValue(profile.last_contacted_at) : null },
                ].filter(field => field.value).map(field => (
                  <div key={field.label} className="rounded-lg border border-white/[.07] bg-white/[.025] p-3">
                    <p className="text-[.62rem] font-bold uppercase tracking-wider text-white/35">{field.label}</p>
                    <p className="mt-1 break-words text-sm text-white/80">{field.value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <p className="text-[.62rem] font-bold uppercase tracking-wider text-white/35">Notes &amp; follow-up</p>
                {profile.note ? <p className="mt-2 whitespace-pre-wrap rounded-lg border border-white/[.07] bg-white/[.025] p-3 text-sm leading-6 text-white/75">{profile.note}</p> : <p className="mt-2 text-sm text-white/40">No notes yet.</p>}
                <label className="mt-4 block text-xs text-white/45">Follow-up date
                  <input aria-label={`Follow up date for ${profile.first_name || "contact"}`} type="date" value={dateValue(profile.follow_up_at)} onChange={event => {
                    const value = event.target.value || null;
                    setProfile(current => current ? { ...current, follow_up_at: value } : null);
                    void update(profile, { follow_up_at: value });
                  }} disabled={!profile.editable} className="mt-1.5 block rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white disabled:opacity-50" />
                </label>
              </div>
              {syncPitchData && <section className="mt-5 space-y-4 border-t border-white/10 pt-4"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold">Sync profile</h3><div className="flex gap-2"><button type="button" onClick={() => onPitchSyncContact?.(profile.id, "project")} className="rounded-md border border-[#67e8f9]/25 px-2.5 py-1.5 text-[.68rem] font-semibold text-cyan-100">Pitch Project</button><button type="button" onClick={() => onPitchSyncContact?.(profile.id, "catalog")} className="rounded-md border border-[#FD52AF]/30 px-2.5 py-1.5 text-[.68rem] font-semibold text-[#ff9dcd]">Pitch Catalog</button></div></div>{!syncPitchData.schemaReady && <p className="text-xs text-amber-100/70">Apply the Sync pitch migration to enable production and pitch history.</p>}<div><p className="text-[.65rem] font-bold uppercase tracking-wider text-white/40">Associated productions</p><div className="mt-1 space-y-1">{(syncPitchData.productions || []).filter((production: any) => (syncPitchData.productionContacts || []).some((link: any) => link.production_id === production.id && link.contact_id === profile.id)).map((production: any) => <p key={production.id} className="text-xs text-white/65">{production.title} <span className="text-white/35">· {production.production_type || "Type unknown"}</span></p>)}{!(syncPitchData.productionContacts || []).some((link: any) => link.contact_id === profile.id) && <p className="text-xs text-white/35">No production associations recorded.</p>}</div></div><div><p className="text-[.65rem] font-bold uppercase tracking-wider text-white/40">Suggested sync songs</p><div className="mt-1 flex flex-wrap gap-1.5">{(syncPitchData.catalog || []).slice(0, 8).map((item: any) => <span key={item.song_id} className="rounded-full border border-[#FD52AF]/20 px-2 py-1 text-[.65rem] text-white/65">{item.songs?.title || "Catalog song"}</span>)}{!(syncPitchData.catalog || []).length && <p className="text-xs text-white/35">No songs are in the shared sync catalog.</p>}</div></div><div><p className="text-[.65rem] font-bold uppercase tracking-wider text-white/40">Sync pitches &amp; outreach</p><div className="mt-1 divide-y divide-white/[.06]">{(syncPitchData.pitches || []).filter((pitch: any) => pitch.contact_id === profile.id).map((pitch: any) => <article key={pitch.id} className="py-2"><p className="text-xs font-semibold text-white/75">{pitch.title || pitch.sync_productions?.title || (pitch.pitch_type === "catalog" ? "CHXNDLER Sync Catalog" : "Project pitch")}</p><p className="mt-0.5 text-[.65rem] text-white/40">{pitch.pitch_type === "catalog" ? "Catalog" : "Project"} · {pitch.status} · {pitch.sent_at ? new Date(pitch.sent_at).toLocaleDateString() : "Draft"}</p><p className="mt-1 text-[.68rem] text-white/55">{(pitch.sync_pitch_songs || []).map((item: any) => item.songs?.title).filter(Boolean).join(" · ") || (pitch.pitch_type === "catalog" ? "Live catalog" : "No songs selected")}{pitch.follow_up_at ? ` · Follow-up ${pitch.follow_up_at}` : ""}</p>{(pitch.sync_pitch_responses || []).map((response: any) => <p key={response.id} className="mt-1 text-xs text-white/60">Reply from {response.sender_name} ({response.sender_email}): {response.message}</p>)}{pitch.reply && <p className="mt-1 text-xs text-white/60">Note: {pitch.reply}</p>}</article>)}{!(syncPitchData.pitches || []).some((pitch: any) => pitch.contact_id === profile.id) && <p className="py-2 text-xs text-white/35">No sync pitches recorded.</p>}</div></div></section>}
              {directory && profile.editable && <div className="mt-6 space-y-5 border-t border-white/10 pt-5">
                <section><div className="flex items-center justify-between"><h3 className="text-sm font-bold">Associated Playlists</h3><div className="flex gap-3"><button type="button" onClick={() => setAddingPlaylistForContact(value => !value)} className="text-xs text-white/65">{addingPlaylistForContact ? "Cancel" : "+ Add playlist"}</button><button type="button" onClick={() => onPitchContact?.(profile.id)} className="text-xs font-semibold text-[#ff8bc9]">Pitch a song</button></div></div>{addingPlaylistForContact && <><div className="mt-2 grid gap-2 rounded-lg bg-white/[.035] p-3 sm:grid-cols-[1fr_8rem_1.3fr_auto]"><input aria-label="Playlist name" placeholder="Playlist name" value={contactPlaylistDraft.playlist_name} onChange={event=>setContactPlaylistDraft(current=>({...current,playlist_name:event.target.value}))} className="rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm"/><select aria-label="Playlist platform" value={contactPlaylistDraft.platform} onChange={event=>setContactPlaylistDraft(current=>({...current,platform:event.target.value}))} className="rounded-lg border border-white/10 bg-[#111116] px-3 py-2 text-sm">{["Spotify","Apple Music","YouTube Music","Other"].map(value=><option key={value}>{value}</option>)}</select><input aria-label="Playlist URL" placeholder="Playlist URL" value={contactPlaylistDraft.playlist_url} onChange={event=>setContactPlaylistDraft(current=>({...current,playlist_url:event.target.value}))} className="rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm"/><button type="button" onClick={()=>void createPlaylistForContact()} className="rounded-lg bg-[#FD52AF] px-3 py-2 text-xs font-bold text-black">Create &amp; link</button></div><div className="mt-2 flex flex-wrap gap-2"><select aria-label="Existing playlist" value={existingPlaylistId} onChange={event=>setExistingPlaylistId(event.target.value)} className="min-w-48 flex-1 rounded-lg border border-white/10 bg-[#111116] px-3 py-2 text-sm"><option value="">Link an existing playlist…</option>{(directory.playlists || []).filter((item:any)=>!(directory.playlistContacts || []).some((link:any)=>link.playlist_id===item.id&&link.contact_id===profile.id)).map((item:any)=><option key={item.id} value={item.id}>{item.playlist_name}</option>)}</select><button type="button" onClick={()=>void linkExistingPlaylistToContact()} disabled={!existingPlaylistId} className="rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-40">Link existing</button></div></>}<div className="mt-2 divide-y divide-white/[.07]">{(directory.playlistContacts || []).filter((link: any) => link.contact_id === profile.id).map((link: any) => { const list = (directory.playlists || []).find((item: any) => item.id === link.playlist_id); if (!list) return null; return <div key={list.id} className="flex items-center gap-3 py-2">{list.playlist_artwork_url && <img src={list.playlist_artwork_url} alt="" className="h-9 w-9 rounded object-cover"/>}<div className="min-w-0 flex-1"><a href={list.playlist_url || undefined} target="_blank" rel="noreferrer" className="truncate text-sm font-semibold hover:text-[#ff9dcd]">{list.playlist_name}{list.playlist_url ? " ↗" : ""}</a><p className="text-xs text-white/45">{list.platform || "Platform not set"} · {(list.genres || []).join(", ") || "Genres unknown"}</p></div><button type="button" onClick={() => onPitchContact?.(profile.id)} className="text-xs text-[#ff8bc9]">Pitch Song</button></div>; })}{!(directory.playlistContacts || []).some((link: any) => link.contact_id === profile.id) && <p className="py-2 text-xs text-white/40">No verified playlists associated.</p>}</div></section>
                <details className="border-t border-white/[.07] pt-3"><summary className="cursor-pointer text-sm font-bold">Outreach history <span className="ml-1 text-xs font-normal text-white/45">{(directory.opportunities || []).filter((row: any) => row.contact_id === profile.id).length}</span></summary><div className="mt-2 divide-y divide-white/[.07]">{(directory.opportunities || []).filter((row: any) => row.contact_id === profile.id).map((row: any) => <button key={row.id} type="button" onClick={() => onOpenOpportunity?.(row.id)} className="grid w-full grid-cols-[1fr_1fr_auto] gap-2 py-2 text-left"><span className="truncate text-sm">{row.song_title || "Song"} · {row.category}</span><span className="truncate text-xs text-white/55">{row.playlist_name || row.target_name || row.organization || "Opportunity"}</span><span className="text-xs text-white/55">{row.status || "Planned"}<small className="block">{row.follow_up_at ? `Follow-up ${row.follow_up_at}` : row.sent_at || "Not sent"}</small></span></button>)}{!(directory.opportunities || []).some((row: any) => row.contact_id === profile.id) && <p className="py-2 text-xs text-white/40">No pitches linked yet.</p>}</div></details>
                <section><h3 className="text-sm font-bold">Relationship activity</h3><div className="mt-2 max-h-36 divide-y divide-white/[.07] overflow-y-auto">{(directory.communications || []).filter((entry: any) => (directory.opportunities || []).some((row: any) => row.id === entry.outreach_record_id && row.contact_id === profile.id)).slice(0, 12).map((entry: any) => <p key={entry.id} className="py-2 text-xs text-white/55">{new Date(entry.occurred_at).toLocaleDateString()} · {entry.channel} · {entry.summary}</p>)}{!(directory.communications || []).some((entry: any) => (directory.opportunities || []).some((row: any) => row.id === entry.outreach_record_id && row.contact_id === profile.id)) && <p className="py-2 text-xs text-white/40">No communication history yet.</p>}</div></section>
              </div>}
              {(profile.editable || profile.id.startsWith("phone-signup:")) && <div className="mt-5 flex justify-end"><button type="button" onClick={() => void deleteContact(profile)} className="rounded-lg border border-red-300/25 px-4 py-2 text-sm text-red-200 hover:bg-red-300/10">Remove contact</button></div>}
            </div>
          )}
        </section>
      </div>
    )}
  </section>;
}
