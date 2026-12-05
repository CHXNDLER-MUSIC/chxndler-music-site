"use client";

import { useEffect, useMemo, useState } from "react";
import { composeOutreachMessage, renderOutreachEmailHtml, resolvePublicAsset } from "@/lib/outreachEmail";
import { songCoverPath } from "@/lib/songCover";

type Row = Record<string, any>;
type Directory = { contacts: Row[]; playlists: Row[]; songs: Row[]; ideas: Row[]; opportunities: Row[]; playlistContacts: Row[]; communications: Row[]; engagement: Row[]; researchMatches: Row[] };
const empty: Directory = { contacts: [], playlists: [], songs: [], ideas: [], opportunities: [], playlistContacts: [], communications: [], engagement: [], researchMatches: [] };
const statuses = ["Suggested", "Sent", "Replied", "Accepted", "Placed", "Declined"];
const input = "w-full rounded-lg border border-white/10 bg-[#111116] px-3 py-2.5 text-sm text-white outline-none focus:border-[#FD52AF]/60";
const statusTone: Record<string, string> = {
  Suggested: "text-white/70",
  Sent: "text-sky-200",
  Replied: "text-violet-200",
  Accepted: "text-emerald-200",
  Placed: "text-emerald-300",
  Declined: "text-white/40",
};
const nameOf = (contact?: Row) => contact ? [contact.first_name, contact.last_name].filter(Boolean).join(" ") || contact.email || "Contact" : "Contact not linked";
const isPlaylistContact = (contact: Row) => [...(Array.isArray(contact.categories) ? contact.categories : []), contact.industry_category || ""].some(value => String(value).trim().toLowerCase() === "playlist");
const statusOf = (row: Row) => {
  if (statuses.includes(row.status)) return row.status;
  if (["Contacted", "Follow-up", "Planned", "Draft Ready"].includes(row.status)) return row.sent_at ? "Sent" : "Suggested";
  if (["In Discussion", "In Conversation", "Interested"].includes(row.status)) return "Replied";
  if (["Completed", "Won"].includes(row.status)) return "Placed";
  if (["Closed", "Not interested"].includes(row.status)) return "Declined";
  return "Suggested";
};
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export default function PlaylistSyncWorkspace({ category, songId = "", contactId = "", launchOpportunityId = "", launchContactId = "", onLaunchConsumed }: { category: "Playlists" | "Sync"; songId?: string; contactId?: string; launchOpportunityId?: string; launchContactId?: string; onLaunchConsumed?: () => void }) {
  const [data, setData] = useState<Directory>(empty);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [songFilter, setSongFilter] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [draft, setDraft] = useState<Row>({});
  const [invite, setInvite] = useState("");
  const [history, setHistory] = useState<Row[]>([]);
  const [preview, setPreview] = useState("");
  const [sendingId, setSendingId] = useState("");
  const [saving, setSaving] = useState(false);
  const [followUpMode, setFollowUpMode] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addSongId, setAddSongId] = useState(songId);
  const [addContactId, setAddContactId] = useState(contactId || launchContactId);
  const [addContactSearch, setAddContactSearch] = useState("");
  const [addPlaylistId, setAddPlaylistId] = useState("");
  const [addTargetName, setAddTargetName] = useState("");
  const [addTargetUrl, setAddTargetUrl] = useState("");

  async function load() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/outreach-directory", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Outreach targets could not load.");
      setData(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Outreach targets could not load.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { void load(); }, []);

  const categoryRecords = useMemo(() => data.opportunities.filter(row => category === "Playlists" ? ["Playlists", "PLAYLIST", "PLAYLISTS"].includes(row.category) : row.category === "Sync"), [data.opportunities, category]);
  const visible = useMemo(() => categoryRecords.filter(row => {
    if ((songId && row.song_id !== songId) || (!songId && songFilter && row.song_id !== songFilter)) return false;
    if (contactId && row.contact_id !== contactId) return false;
    const status = statusOf(row);
    if (statusFilter !== "All statuses" && status !== statusFilter) return false;
    const contact = data.contacts.find(item => item.id === row.contact_id);
    const playlist = data.playlists.find(item => item.id === row.playlist_id);
    const haystack = `${row.song_title || ""} ${row.target_name || ""} ${playlist?.playlist_name || row.playlist_name || ""} ${nameOf(contact)} ${contact?.email || row.contact_email || ""} ${contact?.venue || row.organization || ""} ${status} ${row.pitch || ""}`.toLowerCase();
    return !query.trim() || haystack.includes(query.trim().toLowerCase());
  }).sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || "")), [categoryRecords, songId, songFilter, contactId, statusFilter, query, data.contacts, data.playlists]);

  function playlistsForContact(id: string) {
    const ids = new Set(data.playlistContacts.filter(link => link.contact_id === id).map(link => link.playlist_id));
    return data.playlists.filter(playlist => ids.has(playlist.id)).sort((a, b) => a.playlist_name.localeCompare(b.playlist_name));
  }
  function readiness(row: Row) {
    const contact = data.contacts.find(item => item.id === row.contact_id);
    const song = data.songs.find(item => item.id === row.song_id);
    if (!song) return "Assign a song";
    if (!contact) return "Link a contact";
    if (category === "Playlists" && !isPlaylistContact(contact)) return "Contact needs Playlist tag";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email || "")) return "Add contact email";
    if (contact.connection_status === "do_not_contact") return "Do not contact";
    if (category === "Playlists" && row.playlist_id && !data.playlistContacts.some(link => link.playlist_id === row.playlist_id && link.contact_id === contact.id)) return "Link playlist to contact";
    if (category === "Sync" && !row.pitch?.trim()) return "Add personalized sync pitch";
    return "";
  }
  function engagementFor(id: string) {
    const events = data.engagement.filter(event => event.outreach_record_id === id);
    return {
      viewed: events.filter(event => event.event_type === "invitation_viewed").length,
      played: events.filter(event => ["playback_started", "playback_activity"].includes(event.event_type)).length,
      replied: events.some(event => event.event_type === "recipient_response" || event.event_type === "manual_response"),
    };
  }
  function contactFor(row: Row) { return data.contacts.find(item => item.id === row.contact_id); }
  function playlistFor(row: Row) { return data.playlists.find(item => item.id === row.playlist_id); }
  function displayTarget(row: Row) {
    const playlist = playlistFor(row);
    if (category === "Playlists") return playlist?.playlist_name || "General curator / submission target";
    return row.target_name || row.organization || "Sync submission target";
  }

  async function openTarget(row: Row, followUp = false) {
    setError("");
    setNotice("");
    setSelected(row);
    setFollowUpMode(followUp);
    setDraft({ ...row, status: statusOf(row), email_subject: row.email_subject || "", pitch: row.pitch || "", follow_up_at: row.follow_up_at || "", notes: row.notes || "", placement_type: row.placement_type || "" });
    setInvite("");
    setHistory([]);
    const [workspaceResponse, historyResponse] = await Promise.all([
      fetch("/api/admin/outreach-workspace", { cache: "no-store" }),
      fetch(`/api/admin/outreach-communications?opportunity=${encodeURIComponent(row.id)}`, { cache: "no-store" }),
    ]);
    const [workspaceData, historyData] = await Promise.all([workspaceResponse.json(), historyResponse.json()]);
    const current = (workspaceData.records || []).find((item: Row) => item.id === row.id);
    if (current?.invitation_link) setInvite(current.invitation_link);
    setHistory(historyData.communications || []);
    if (current) setSelected((value: Row | null) => value ? { ...value, ...current } : value);
  }

  async function createTarget() {
    setError("");
    setNotice("");
    const chosenSong = songId || addSongId;
    if (!chosenSong) { setError("Choose a song for this target."); return; }
    if (category === "Playlists" && !addContactId) { setError("Choose an existing Playlist contact."); return; }
    if (category === "Sync" && !addTargetName.trim()) { setError("Enter the licensing target or project name."); return; }
    try {
      const response = await fetch("/api/admin/outreach-directory", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create-opportunity", category, songId: chosenSong, contactId: addContactId, playlistId: category === "Playlists" ? addPlaylistId || null : null, targetName: category === "Sync" ? addTargetName : "", targetUrl: addTargetUrl }) });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409 && result.existing?.id) {
          setNotice("This song and target are already on the worklist.");
          setAdding(false);
          await load();
          return;
        }
        throw new Error(result.error || "Target could not be added.");
      }
      setAdding(false);
      setAddContactId(""); setAddContactSearch(""); setAddPlaylistId(""); setAddTargetName(""); setAddTargetUrl("");
      if (!songId) setAddSongId("");
      setNotice("Target added to the outreach worklist.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Target could not be added.");
    }
  }

  async function sendTarget(row: Row, followUp = false) {
    if (sendingId) return;
    setSendingId(row.id);
    setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/outreach-workspace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: followUp ? "send-follow-up" : "send-pitch", id: row.id, idempotencyKey: crypto.randomUUID(), pitch: row.pitch || "", email_subject: row.email_subject || "", follow_up_subject: row.follow_up_subject || "", follow_up_message: row.follow_up_message || "" }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Email could not be sent.");
      setNotice(followUp ? "Follow-up sent." : "Pitch sent.");
      await load();
      if (selected?.id === row.id) await openTarget({ ...row, sent_at: result.sentAt, status: result.status, follow_up_at: result.followUpAt }, followUp);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Email could not be sent. Retry is available.");
    } finally {
      setSendingId("");
    }
  }

  async function saveTarget() {
    if (!selected) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/outreach-directory", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: selected.id, song_id: draft.song_id, contact_id: draft.contact_id || null, playlist_id: category === "Playlists" ? draft.playlist_id || null : null, target_name: category === "Sync" ? draft.target_name : null, project_type: category === "Sync" ? draft.project_type : null, opportunity_url: category === "Sync" ? draft.opportunity_url : null, email_subject: draft.email_subject, pitch: draft.pitch, status: draft.status, follow_up_at: draft.follow_up_at || null, notes: draft.notes, placement_type: draft.placement_type || null }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Target could not be saved.");
      setNotice("Outreach target saved.");
      await load();
      setSelected((current: Row | null) => current ? { ...current, ...draft } : current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Target could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function makeInvitation() {
    if (!selected) return;
    setError("");
    const response = await fetch("/api/admin/outreach-workspace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create-invitation", id: selected.id }) });
    const result = await response.json();
    if (!response.ok) { setError(result.error || "Private listening invitation could not be created."); return; }
    setInvite(result.link || "");
    setNotice("Private listening invitation is ready.");
  }

  function previewEmail() {
    if (!selected) return;
    const contact = data.contacts.find(item => item.id === draft.contact_id);
    const song = data.songs.find(item => item.id === draft.song_id);
    const playlist = data.playlists.find(item => item.id === draft.playlist_id);
    if (!invite) { setError("Create or open the private invitation before previewing the email."); return; }
    const first = (nameOf(contact).split(/\s+/)[0] || "there");
    const pitch = draft.pitch || `Hey ${first},\n\nI'm CHXNDLER, an independent alternative pop artist based in Brooklyn.\n\nI thought ${song?.title || "this song"} could be a good fit for ${playlist?.playlist_name || "your curation"} and wanted to share it with you.\n\nI've put together a private listening experience for you to explore the song and the world behind it.`;
    const message = composeOutreachMessage(pitch, first, song?.title || "my song", song?.is_released !== false, song?.release_date);
    setPreview(renderOutreachEmailHtml({ recipientName: nameOf(contact), recipientFirstName: first, songTitle: song?.title || "A song from CHXNDLER", coverUrl: song?.slug ? resolvePublicAsset(songCoverPath(song.slug, song.title)) : "", invitationUrl: invite, message, subject: draft.email_subject || `A song for ${playlist?.playlist_name || draft.target_name || "you"}`, ctaText: "Open Your Private Invitation →" }));
  }

  const selectedContact = data.contacts.find(item => item.id === draft.contact_id);
  const selectedPlaylists = playlistsForContact(draft.contact_id || "");
  const filteredAddContacts = data.contacts.filter(contact => (category !== "Playlists" || isPlaylistContact(contact)) && `${nameOf(contact)} ${contact.email || ""} ${contact.venue || ""} ${contact.role_title || ""}`.toLowerCase().includes(addContactSearch.toLowerCase()));
  const addContactPlaylists = playlistsForContact(addContactId);
  const scopedSong = data.songs.find(song => song.id === songId);
  const tableColumns = songId ? "minmax(16rem,2fr) 8rem 10rem 8rem 7rem" : "7rem minmax(16rem,2fr) 8rem 10rem 8rem 7rem";

  return <section>
    <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[.62rem] font-bold uppercase tracking-[.15em] text-[#FD52AF]">{songId ? scopedSong?.title || "Song outreach" : "All songs"}</p><h2 className="mt-1 text-lg font-bold">{category === "Playlists" ? "Playlist Outreach" : "Sync Outreach"}</h2></div>
      <button type="button" onClick={() => { setAdding(true); setError(""); setAddSongId(songId); setAddContactId(contactId || launchContactId || ""); }} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-sm font-bold text-black transition hover:bg-[#ff7fbe]">+ Add Target</button>
    </header>

    <div className="mb-3 flex flex-wrap gap-2">
      <input value={query} onChange={event => setQuery(event.target.value)} aria-label="Search outreach targets" placeholder="Search playlist, curator, song…" className={`${input} min-w-52 flex-1`}/>
      {!songId && <select value={songFilter} onChange={event => setSongFilter(event.target.value)} aria-label="Filter by song" className={`${input} sm:max-w-56`}><option value="">All songs</option>{data.songs.map(song => <option key={song.id} value={song.id}>{song.title}</option>)}</select>}
      <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} aria-label="Filter by status" className={`${input} sm:max-w-48`}><option>All statuses</option>{statuses.map(status => <option key={status}>{status}</option>)}</select>
    </div>

    {error && <p role="alert" className="mb-3 rounded-lg border border-red-400/25 bg-red-400/[.08] px-3 py-2 text-sm text-red-200">{error}</p>}
    {notice && <p role="status" className="mb-3 rounded-lg border border-emerald-400/20 bg-emerald-400/[.06] px-3 py-2 text-sm text-emerald-100">{notice}</p>}

    <div className="overflow-x-auto rounded-xl border border-white/10">
      <div className="grid min-w-[850px] items-center gap-3 bg-white/[.035] px-4 py-3 text-[.62rem] font-bold uppercase tracking-wider text-white/40" style={{ gridTemplateColumns: tableColumns }}>
        {!songId && <span>Song</span>}<span>{category === "Playlists" ? "Playlist / Contact" : "Target / Contact"}</span><span>Status</span><span>Activity</span><span>Follow-up</span><span>Action</span>
      </div>
      {busy ? <p className="p-8 text-center text-sm text-white/45">Loading outreach targets…</p> : visible.length ? <div className="divide-y divide-white/[.07]">
        {visible.map(row => {
          const contact = contactFor(row), playlist = playlistFor(row), status = statusOf(row), need = readiness(row), activity = engagementFor(row.id);
          const followUpDue = Boolean(row.follow_up_at && row.follow_up_at <= today() && status === "Sent");
          const url = playlist?.playlist_url || row.link;
          return <div key={row.id} role="button" tabIndex={0} onClick={event => { if ((event.target as HTMLElement).closest("a,button,input,select")) return; void openTarget(row); }} onKeyDown={event => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); void openTarget(row); } }} className="grid min-w-[850px] items-center gap-3 px-4 py-3.5 transition hover:bg-white/[.035] focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#FD52AF]" style={{ gridTemplateColumns: tableColumns }}>
            {!songId && <span className="truncate text-xs font-semibold text-white/65">{row.song_title || data.songs.find(song => song.id === row.song_id)?.title || "Song not linked"}</span>}
            <span className="min-w-0">{url ? <a href={url} target="_blank" rel="noreferrer" onClick={event => event.stopPropagation()} className="block truncate text-sm font-bold text-white hover:text-[#ff8bc4]">{displayTarget(row)} ↗</a> : <strong className="block truncate text-sm font-bold text-white">{displayTarget(row)}</strong>}<span className="mt-1 block truncate text-xs text-white/45">{nameOf(contact)}{contact?.email ? ` · ${contact.email}` : ""}</span>{need && <span className="mt-1 block text-[.62rem] font-semibold text-amber-200/80">Needs Info · {need}</span>}</span>
            <span className={`text-xs font-semibold ${statusTone[status] || "text-white/60"}`}>{status}</span>
            <span className="flex flex-wrap gap-x-2 text-xs text-white/55" aria-label={`${activity.viewed} views, ${activity.played} plays${activity.replied ? ", replied" : ""}`}>{activity.viewed > 0 && <span title={`${activity.viewed} private link view${activity.viewed === 1 ? "" : "s"}`}>◉ Viewed</span>}{activity.played > 0 && <span title={`${activity.played} song play event${activity.played === 1 ? "" : "s"}`}>▶ Played</span>}{activity.replied && <span title="Recipient response">↩ Replied</span>}{!activity.viewed && !activity.played && !activity.replied && <span>—</span>}</span>
            <span className={`text-xs ${followUpDue ? "font-semibold text-amber-200" : "text-white/55"}`}>{row.follow_up_at || "—"}{followUpDue ? " · Due" : ""}</span>
            <span>{row.sent_at ? <button type="button" onClick={() => void openTarget(row, followUpDue)} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white/80 hover:border-[#FD52AF]/45 hover:text-white">{followUpDue ? "Follow Up" : "View"}</button> : <button type="button" disabled={Boolean(need) || sendingId === row.id} title={need || "Send playlist pitch"} onClick={() => void sendTarget(row)} className="rounded-lg bg-[#FD52AF] px-4 py-2 text-xs font-bold text-black hover:bg-[#ff7fbe] disabled:cursor-not-allowed disabled:opacity-40">{sendingId === row.id ? "Sending…" : "Send"}</button>}</span>
          </div>;
        })}
      </div> : <p className="p-10 text-center text-sm text-white/45">{categoryRecords.length ? "No targets match these filters." : songId ? "No targets assigned to this song yet. Add a target or assign one through SQL." : "No outreach targets yet. Add a target to begin."}</p>}
    </div>

    {adding && <div className="fixed inset-0 z-[120] grid place-items-center bg-black/80 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAdding(false); }}><section role="dialog" aria-modal="true" aria-labelledby="add-target-title" className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0d0d12] p-5 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><p className="text-[.62rem] font-bold uppercase tracking-widest text-[#FD52AF]">{category} outreach</p><h3 id="add-target-title" className="mt-1 text-xl font-bold">Add target</h3></div><button type="button" onClick={() => setAdding(false)} className="text-sm text-white/55">Close</button></div>
      <div className="mt-5 grid gap-3">
        {!songId && <label className="text-xs text-white/55">Song<select value={addSongId} onChange={event => setAddSongId(event.target.value)} className={`${input} mt-1`}><option value="">Choose a song</option>{data.songs.map(song => <option key={song.id} value={song.id}>{song.title}</option>)}</select></label>}
        <label className="text-xs text-white/55">Search existing {category === "Playlists" ? "Playlist contacts" : "contacts"}<input value={addContactSearch} onChange={event => setAddContactSearch(event.target.value)} placeholder="Name, email, organization…" className={`${input} mt-1`}/></label>
        <label className="text-xs text-white/55">Contact<select value={addContactId} onChange={event => { setAddContactId(event.target.value); setAddPlaylistId(""); }} className={`${input} mt-1`}><option value="">Choose a contact</option>{filteredAddContacts.map(contact => <option key={contact.id} value={contact.id}>{nameOf(contact)}{contact.email ? ` · ${contact.email}` : " · no email"}{contact.venue ? ` · ${contact.venue}` : ""}</option>)}</select></label>
        {category === "Playlists" ? <label className="text-xs text-white/55">Target playlist<select value={addPlaylistId} onChange={event => setAddPlaylistId(event.target.value)} disabled={!addContactId} className={`${input} mt-1 disabled:opacity-45`}><option value="">General curator / submission target</option>{addContactPlaylists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.playlist_name}{playlist.platform ? ` · ${playlist.platform}` : ""}</option>)}</select><span className="mt-1 block text-[.68rem] text-white/35">Only playlists already linked to this contact are selectable.</span></label> : <><label className="text-xs text-white/55">Sync target / project<input value={addTargetName} onChange={event => setAddTargetName(event.target.value)} placeholder="Film, series, brand, game, or agency" className={`${input} mt-1`}/></label><label className="text-xs text-white/55">Opportunity URL (optional)<input value={addTargetUrl} onChange={event => setAddTargetUrl(event.target.value)} placeholder="https://…" className={`${input} mt-1`}/></label></>}
      </div>
      <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setAdding(false)} className="rounded-lg border border-white/15 px-4 py-2.5 text-sm">Cancel</button><button type="button" onClick={() => void createTarget()} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-sm font-bold text-black">Add Target</button></div>
    </section></div>}

    {selected && <div className="fixed inset-0 z-[130] flex justify-end bg-black/75 backdrop-blur-sm" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null); }}><aside role="dialog" aria-modal="true" aria-labelledby="outreach-detail-title" className="flex h-full w-full max-w-2xl flex-col border-l border-white/10 bg-[#0d0d12] shadow-2xl">
      <header className="flex items-start justify-between gap-4 border-b border-white/10 p-5"><div className="min-w-0"><p className="text-[.62rem] font-bold uppercase tracking-[.15em] text-[#FD52AF]">{category} target · {statusOf(draft)}</p><h3 id="outreach-detail-title" className="mt-1 truncate text-xl font-bold">{displayTarget({ ...selected, ...draft })}</h3><p className="mt-1 text-xs text-white/45">{data.songs.find(song => song.id === draft.song_id)?.title || selected.song_title || "Song not linked"}</p></div><button type="button" aria-label="Close details" onClick={() => setSelected(null)} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-white/65">Close</button></header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        {error && <p role="alert" className="rounded-lg border border-red-400/25 bg-red-400/[.08] p-3 text-sm text-red-200">{error}</p>}{notice && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/[.06] p-3 text-sm text-emerald-100">{notice}</p>}
        <section className="grid gap-3 sm:grid-cols-2">
          {!songId && <label className="text-xs text-white/55">Song<select value={draft.song_id || ""} onChange={event => setDraft((current: Row) => ({ ...current, song_id: event.target.value }))} className={`${input} mt-1`}>{data.songs.map(song => <option key={song.id} value={song.id}>{song.title}</option>)}</select></label>}
          <label className="text-xs text-white/55">Contact<select value={draft.contact_id || ""} onChange={event => setDraft((current: Row) => ({ ...current, contact_id: event.target.value, playlist_id: playlistsForContact(event.target.value).some(item => item.id === current.playlist_id) ? current.playlist_id : "" }))} className={`${input} mt-1`}>{data.contacts.filter(contact => category !== "Playlists" || isPlaylistContact(contact)).map(contact => <option key={contact.id} value={contact.id}>{nameOf(contact)}{contact.email ? ` · ${contact.email}` : " · no email"}</option>)}</select></label>
          {category === "Playlists" ? <label className="text-xs text-white/55 sm:col-span-2">Target playlist<select value={draft.playlist_id || ""} onChange={event => setDraft((current: Row) => ({ ...current, playlist_id: event.target.value }))} className={`${input} mt-1`}><option value="">General curator / submission target</option>{selectedPlaylists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.playlist_name}</option>)}</select></label> : <><label className="text-xs text-white/55">Sync target / project<input value={draft.target_name || ""} onChange={event => setDraft((current: Row) => ({ ...current, target_name: event.target.value }))} className={`${input} mt-1`}/></label><label className="text-xs text-white/55">Opportunity URL<input value={draft.opportunity_url || ""} onChange={event => setDraft((current: Row) => ({ ...current, opportunity_url: event.target.value }))} className={`${input} mt-1`}/></label><label className="text-xs text-white/55">Sync idea<select value={draft.sync_idea_id || ""} onChange={event => setDraft((current: Row) => ({ ...current, sync_idea_id: event.target.value }))} className={`${input} mt-1`}><option value="">No linked idea</option>{data.ideas.filter(idea => !idea.song_id || idea.song_id === draft.song_id).map(idea => <option key={idea.id} value={idea.id}>{idea.song_title} · {idea.reference_title || idea.movies || idea.big_category || "Idea"}</option>)}</select></label></>}
          <label className="text-xs text-white/55">Status<select value={draft.status || "Suggested"} onChange={event => setDraft((current: Row) => ({ ...current, status: event.target.value }))} className={`${input} mt-1`}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label>
          <label className="text-xs text-white/55">Follow-up date<input type="date" value={draft.follow_up_at || ""} onChange={event => setDraft((current: Row) => ({ ...current, follow_up_at: event.target.value }))} className={`${input} mt-1`}/></label>
        </section>
        <section className="space-y-3 border-t border-white/10 pt-4"><h4 className="text-xs font-bold uppercase tracking-wide text-white/65">Personalized pitch</h4><label className="block text-xs text-white/55">Email subject<input value={draft.email_subject || ""} onChange={event => setDraft((current: Row) => ({ ...current, email_subject: event.target.value }))} placeholder={category === "Playlists" ? "Uses the saved personalized playlist template if blank" : "A song for this sync target"} className={`${input} mt-1`}/></label><label className="block text-xs text-white/55">Personalized email message<textarea rows={7} value={draft.pitch || ""} onChange={event => setDraft((current: Row) => ({ ...current, pitch: event.target.value }))} placeholder={category === "Playlists" ? "Leave blank to use the existing personalized playlist pitch template." : "Add a personalized sync pitch before sending."} className={`${input} mt-1 leading-6`}/></label><div className="flex flex-wrap gap-2"><button type="button" onClick={() => void previewEmail()} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Email preview</button><button type="button" onClick={() => void makeInvitation()} className="rounded-lg border border-white/15 px-3 py-2 text-xs">{invite ? "Refresh private link" : "Create private link"}</button>{invite && <button type="button" onClick={() => window.open(`${invite}${invite.includes("?") ? "&" : "?"}preview=admin`, "_blank", "noopener,noreferrer")} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Preview listening page ↗</button>}</div>{invite && <p className="break-all text-[.68rem] text-emerald-200/75">Private listening link ready · {invite}</p>}</section>
        <section className="space-y-3 border-t border-white/10 pt-4"><h4 className="text-xs font-bold uppercase tracking-wide text-white/65">Notes &amp; placement</h4><label className="block text-xs text-white/55">Placement information<input value={draft.placement_type || ""} onChange={event => setDraft((current: Row) => ({ ...current, placement_type: event.target.value }))} placeholder="Playlist placement, scene, use, fee…" className={`${input} mt-1`}/></label><label className="block text-xs text-white/55">Internal notes<textarea rows={3} value={draft.notes || ""} onChange={event => setDraft((current: Row) => ({ ...current, notes: event.target.value }))} className={`${input} mt-1`}/></label></section>
        {selected.sent_at && <section className="space-y-3 border-t border-white/10 pt-4"><h4 className="text-xs font-bold uppercase tracking-wide text-white/65">Sent &amp; engagement</h4><p className="text-sm text-white/65">Sent {selected.sent_at}{selected.sent_recipient_email ? ` to ${selected.sent_recipient_email}` : ""}</p><div className="flex flex-wrap gap-4 text-xs text-white/60">{engagementFor(selected.id).viewed > 0 && <span>◉ {engagementFor(selected.id).viewed} views</span>}{engagementFor(selected.id).played > 0 && <span>▶ {engagementFor(selected.id).played} plays</span>}{engagementFor(selected.id).replied && <span>↩ Replied</span>}{!engagementFor(selected.id).viewed && !engagementFor(selected.id).played && !engagementFor(selected.id).replied && <span>No tracked activity yet</span>}</div><div className="max-h-56 divide-y divide-white/[.07] overflow-y-auto">{history.map(item => <article key={item.id} className="py-2.5"><p className="text-xs font-semibold text-white/70">{item.summary || item.event_type || item.channel}</p><p className="mt-1 text-[.65rem] text-white/35">{item.occurred_at ? new Date(item.occurred_at).toLocaleString() : ""}{item.subject ? ` · ${item.subject}` : ""}</p>{item.message && <p className="mt-1 whitespace-pre-wrap text-xs text-white/50">{item.message}</p>}</article>)}{!history.length && <p className="py-3 text-xs text-white/40">No activity history yet.</p>}</div></section>}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0d0d12] p-4"><button type="button" onClick={() => setSelected(null)} className="rounded-lg border border-white/15 px-4 py-2.5 text-sm">Close</button><div className="flex flex-wrap gap-2"><button type="button" disabled={saving || Boolean(sendingId)} onClick={() => void saveTarget()} className="rounded-lg border border-white/15 px-4 py-2.5 text-sm disabled:opacity-40">{saving ? "Saving…" : "Save"}</button>{selected.sent_at ? <button type="button" disabled={Boolean(sendingId)} onClick={() => void sendTarget({ ...selected, ...draft }, true)} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-sm font-bold text-black disabled:opacity-45">{sendingId === selected.id ? "Sending…" : "Send Follow-up"}</button> : <button type="button" disabled={Boolean(readiness({ ...selected, ...draft })) || Boolean(sendingId)} onClick={() => void sendTarget({ ...selected, ...draft })} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-sm font-bold text-black disabled:opacity-45">{sendingId === selected.id ? "Sending…" : "Send"}</button>}</div></footer>
    </aside></div>}

    {preview && <div className="fixed inset-0 z-[150] grid place-items-center bg-black/80 p-4" onMouseDown={event => event.target === event.currentTarget && setPreview("")}><section className="h-[90dvh] w-full max-w-3xl overflow-hidden rounded-xl bg-white"><header className="flex justify-between bg-[#0d0d12] p-3 text-sm text-white"><span>Recipient email preview</span><button type="button" onClick={() => setPreview("")}>Close</button></header><iframe title="Personalized playlist pitch email preview" srcDoc={preview} sandbox="" className="h-full w-full"/></section></div>}
  </section>;
}
