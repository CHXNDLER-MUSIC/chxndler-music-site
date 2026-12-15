"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CalendarClock, CheckCircle2, Clapperboard, Lightbulb, Scissors, Send, Video, type LucideIcon } from "lucide-react";
import ContentDetailPanel, { type CatalogSong, type ContentItem } from "@/components/admin/ContentDetailPanel";
import { songCoverPath } from "@/lib/songCover";
import { sfx } from "@/lib/sfx";

type Metrics = { total: number | null; recorded?: number | null; edited?: number | null; toRecord: number | null; toEdit: number | null; ready: number | null; scheduled: number | null; posted: number | null };
type Payload = { items: ContentItem[]; total: number; page: number; pageSize: number; metrics: Metrics; songs: CatalogSong[]; categories: string[]; types: string[] };
const blankMetrics: Metrics = { total: 0, toRecord: 0, toEdit: 0, ready: 0, scheduled: 0, posted: 0 };
const statusStyles: Record<string, string> = { Idea: "text-white/75 bg-white/[.08]", "To Record": "text-sky-200 bg-sky-300/10", "To Edit": "text-amber-200 bg-amber-300/10", Ready: "text-amber-200 bg-amber-300/10", Scheduled: "text-white/75 bg-white/[.08]", Posted: "text-emerald-200 bg-emerald-300/10" };
const statusIcons: Record<string, { Icon: LucideIcon; color: string }> = {
  Idea: { Icon: Lightbulb, color: "#B99AFF" },
  "To Record": { Icon: Clapperboard, color: "#38BDF8" },
  "To Edit": { Icon: Scissors, color: "#FBBF24" },
  Ready: { Icon: CheckCircle2, color: "#A3E635" },
  Scheduled: { Icon: CalendarClock, color: "#F472B6" },
  Posted: { Icon: Send, color: "#34D399" },
};
const count = (n: number | null | undefined) => n == null ? "—" : n.toLocaleString();

function planned(item: ContentItem) {
  if (item.published && item.published_at) return item.published_at.slice(0, 10);
  if (item.planned_date && !item.is_placeholder_date) return `${item.planned_date}${item.planned_time ? ` · ${item.planned_time}` : ""}`;
  return item.legacy_date_time?.trim() || null;
}

const categoryColors: Record<string, string> = { SHORT: "#67D9FF", LONG: "#B99AFF", ALBUM: "#FF83C8", MUSIC: "#7EE0B5" };
const songColors = ["#FF8BC4", "#76D8FF", "#B99AFF", "#FFC66D", "#7EE0B5", "#FF9A7A"];
function songColor(name: string) {
  let hash = 0;
  for (const char of name.toUpperCase()) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return songColors[Math.abs(hash) % songColors.length];
}

export default function ContentLibrary({ songId: scopedSongId }: { songId?: string }) {
  const [items, setItems] = useState<ContentItem[]>([]), [songs, setSongs] = useState<CatalogSong[]>([]), [metrics, setMetrics] = useState<Metrics>(blankMetrics);
  const [total, setTotal] = useState(0), [page, setPage] = useState(1), [pageSize] = useState(50), [type, setType] = useState(""), [category, setCategory] = useState(""), [query, setQuery] = useState("");
  const [metricFilter, setMetricFilter] = useState<"" | "planned" | "recorded" | "edited" | "posted">("");
  const [selectedMetric, setSelectedMetric] = useState<"planned" | "recorded" | "edited" | "posted" | null>(null);
  const [loading, setLoading] = useState(true), [busyId, setBusyId] = useState<string | null>(null), [error, setError] = useState(""), [panelItem, setPanelItem] = useState<ContentItem | null | undefined>(undefined);
  const [types, setTypes] = useState<string[]>([]), [categories, setCategories] = useState<string[]>([]);

  useEffect(() => { if (!scopedSongId) { const params = new URLSearchParams(window.location.search); setQuery(params.get("q") || ""); } }, [scopedSongId]);
  useEffect(() => { setPage(1); }, [scopedSongId, type, category, query, metricFilter]);
  const load = useCallback(async (requestedPage = page) => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ page: String(requestedPage), pageSize: String(pageSize), sort: scopedSongId ? "workflow_priority" : "canonical_song_title", direction: "asc" });
    if (scopedSongId) params.set("songId", scopedSongId);
    if (type) params.set("type", type);
    if (category) params.set("category", category);
    if (query.trim()) params.set("q", query.trim());
    if (metricFilter === "planned") {
      params.set("recorded", "false");
      params.set("edited", "false");
      params.set("published", "false");
    } else if (metricFilter === "recorded") {
      params.set("recorded", "true");
      params.set("edited", "false");
      params.set("published", "false");
    } else if (metricFilter === "edited") {
      params.set("edited", "true");
      params.set("published", "false");
    }
    if (metricFilter === "posted") params.set("published", "true");
    const response = await fetch(`/api/admin/content-items?${params}`, { cache: "no-store" }), body = await response.json();
    if (!response.ok) { setError(body.error || "Unable to load content."); setLoading(false); return; }
    const result = body as Payload; setItems(result.items || []); setTotal(result.total || 0); setMetrics(result.metrics || blankMetrics); setSongs(result.songs || []); setTypes(result.types || []); setCategories(result.categories || []); setLoading(false);
  }, [page, pageSize, scopedSongId, type, category, query, metricFilter]);
  useEffect(() => { void load(page); }, [load, page]);

  async function toggleStatus(item: ContentItem, key: "recorded" | "edited" | "post_ready" | "published") {
    if (busyId === item.id) return;
    const updatedValue = !item[key];
    sfx.play(updatedValue ? "select" : "click", 0.35);
    setBusyId(item.id); setError("");
    setItems(current => current.map(row => row.id === item.id ? { ...row, [key]: updatedValue } : row));
    const response = await fetch("/api/admin/content-items", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: item.id, [key]: updatedValue }) });
    const body = await response.json(); setBusyId(null);
    if (!response.ok) { setItems(current => current.map(row => row.id === item.id ? { ...row, [key]: item[key] } : row)); setError(body.error || "Unable to update content status."); return; }
    setItems(current => current.map(row => row.id === item.id ? body.item : row));
    void fetch(`/api/admin/content-items?page=${page}&pageSize=${pageSize}${scopedSongId ? `&songId=${scopedSongId}` : ""}`, { cache: "no-store" }).then(r => r.json()).then(data => { if (data.metrics) setMetrics(data.metrics); });
  }

  const filterItems = metricFilter === "planned"
    ? items.filter(item => item.recorded === false && item.edited === false && item.published === false)
    : metricFilter === "recorded"
    ? items.filter(item => item.recorded === true && item.edited === false && item.published === false)
    : metricFilter === "edited"
      ? items.filter(item => item.edited === true && item.published === false)
      : metricFilter === "posted"
        ? items.filter(item => item.published === true)
        : items;
  const maxPage = Math.max(1, Math.ceil(total / pageSize));
  const statusActions = [
    { key: "recorded" as const, label: "Record", color: "text-sky-300", bg: "bg-sky-300/10", icon: <><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></> },
    { key: "edited" as const, label: "Edit", color: "text-amber-300", bg: "bg-amber-300/10", icon: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></> },
    { key: "published" as const, label: "Posted", color: "text-emerald-300", bg: "bg-emerald-300/10", icon: <><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4Z"/></> },
  ];
  const row = (item: ContentItem, compact = false) => {
    const song = item.canonical_song_title || item.song_name || "";
    const linkedSong = songs.find(candidate => candidate.id === item.song_id) || songs.find(candidate => candidate.title.toLowerCase() === song.toLowerCase());
    const cover = linkedSong ? songCoverPath(linkedSong.slug, linkedSong.title) : item.media_url && /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(item.media_url) ? item.media_url : null;
    const category = item.category || "";
    const workflowRowStyle = item.published === true || item.workflow_status === "Posted" ? "border-l-emerald-300 bg-emerald-400/[.18] hover:bg-emerald-400/[.24]"
      : item.edited === true || item.workflow_status === "Ready" ? "border-l-amber-400 bg-amber-400/[.15] hover:bg-amber-400/[.22]"
        : item.recorded === true ? "border-l-sky-300 bg-sky-400/[.21] hover:bg-sky-400/[.28]"
          : "border-l-white/70 bg-white/[.09] hover:bg-white/[.14]";
    return <article key={item.id} className={`group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-l-[3px] px-3 py-2.5 last:border-0 transition-colors ${workflowRowStyle} sm:px-4 ${!scopedSongId && !compact ? "sm:min-w-[1020px] sm:grid-cols-[minmax(15rem,2fr)_minmax(10rem,1.2fr)_minmax(9rem,.9fr)_6rem_7rem_8rem] sm:gap-4" : "lg:flex"}`}>
    <button type="button" onClick={() => item.music_video_project_id ? window.location.assign(`/admin/music-videos/${item.music_video_project_id}`) : setPanelItem(item)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
      {cover ? <img src={cover} alt="" className="h-10 w-10 shrink-0 rounded-md border border-white/10 object-cover"/> : <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-md border border-white/[.08] bg-white/[.025]"/>}
      <span className="min-w-0"><span className="block truncate text-sm font-semibold text-white group-hover:text-[#ff9dcd]">{item.title}</span><span className="mt-1 block truncate text-xs text-white/40">{[item.media_type, item.sub_category].filter(Boolean).join(" · ") || "Uncategorized"}</span>{!scopedSongId && <span className="mt-1 block truncate text-xs lg:hidden" style={{ color: song ? songColor(song) : "rgba(255,255,255,.45)" }}>{song || "Unassigned"}{category ? ` · ${category}` : ""}</span>}</span>
    </button>
    {!scopedSongId && <span className="hidden min-w-0 truncate text-sm font-semibold sm:block" style={{ color: song ? songColor(song) : "rgba(255,255,255,.4)" }} title={song || "Unassigned"}>{song || "—"}</span>}
    {!scopedSongId && <button type="button" onClick={() => setPanelItem(item)} aria-label={`Edit category for ${item.title}`} className="hidden min-w-0 truncate text-left text-xs font-bold uppercase tracking-wide hover:underline sm:flex sm:items-center sm:gap-1" style={{ color: categoryColors[category.toUpperCase()] || "#86B9FF" }} title="Click to edit category">{category && <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">{category.toLowerCase().includes("live") ? <><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></> : category.toLowerCase().includes("video") ? <><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></> : <><circle cx="12" cy="12" r="9"/><path d="M12 8v8m-4-4h8"/></>}</svg>}{category || "—"}</button>}
    <span className="hidden min-w-0 whitespace-nowrap text-right text-xs text-white/40 sm:block">{planned(item) || (item.is_placeholder_date ? "Unscheduled" : "")}</span>
    <span className={`hidden w-fit max-w-full items-center gap-1.5 justify-self-start rounded-full px-2.5 py-1 text-[.65rem] font-semibold sm:inline-flex ${statusStyles[item.workflow_status] || "text-violet-200 bg-violet-300/10"}`}>{(() => { const statusIcon = statusIcons[item.workflow_status]; if (!statusIcon) return null; const Icon = statusIcon.Icon; return <Icon aria-hidden="true" size={13} strokeWidth={2.2} style={{ color: statusIcon.color }} />; })()}{item.workflow_status === "Ready" ? "Ready to Post" : item.workflow_status}</span>
    <div role="group" className="flex shrink-0 items-center gap-1" aria-label={`Content status for ${item.title}`} onClick={event => event.stopPropagation()}>{statusActions.map(action => { const active = Boolean(item[action.key]); return <button key={action.key} type="button" aria-label={`${action.label}: ${active ? "complete" : "incomplete"} for ${item.title}`} aria-pressed={active} disabled={busyId === item.id} onClick={() => void toggleStatus(item, action.key)} className={`grid h-9 w-9 place-items-center rounded-md transition hover:bg-white/[.07] disabled:cursor-wait disabled:opacity-60 ${active ? `${action.color} ${action.bg}` : `${action.color} opacity-50 hover:opacity-100`}`}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">{action.icon}</svg></button>; })}</div>
    </article>;
  };

  return <section className="space-y-4">
    <header className="flex flex-wrap items-center gap-3"><div className="mr-auto"><h1 className="text-2xl font-black">Content</h1>{scopedSongId && <p className="mt-1 text-xs text-white/45">Content linked to this song</p>}</div><button type="button" aria-label="Add content" title="Add content" onClick={() => setPanelItem(null)} className="grid h-12 w-12 place-items-center rounded-full bg-[#FD52AF] text-3xl font-bold leading-none text-black transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FD52AF]">+</button></header>
    {!scopedSongId && <div className="grid grid-cols-4 gap-2 sm:gap-3">{[
      { label: "Planned", value: metrics.total, color: "#FFFFFF", key: "planned" as const, filter: "planned" as const, Icon: CalendarDays },
      { label: "Recorded", value: metrics.recorded, color: "#38BDF8", key: "recorded" as const, filter: "recorded" as const, Icon: Video },
      { label: "Edited", value: metrics.edited, color: "#FBBF24", key: "edited" as const, filter: "edited" as const, Icon: Scissors },
      { label: "Posted", value: metrics.posted, color: "#34D399", key: "posted" as const, filter: "posted" as const, Icon: Send },
    ].map(({ label, value, color, key, filter, Icon }) => <button key={label} type="button" aria-pressed={selectedMetric === key} onClick={() => { const next = selectedMetric === key ? null : key; setSelectedMetric(next); setMetricFilter(next ? filter : ""); }} className="flex min-w-0 flex-col items-start gap-1 rounded-xl border px-2 py-2.5 text-left text-sm shadow-sm transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:gap-1.5 sm:px-5 sm:py-3.5" style={{ borderColor: selectedMetric === key ? color : `${color}44`, backgroundColor: selectedMetric === key ? `${color}24` : `${color}0D`, color, boxShadow: selectedMetric === key ? `0 0 0 2px ${color}99, 0 0 24px ${color}44` : undefined }}><Icon aria-hidden="true" className="h-5 w-5 shrink-0 sm:h-9 sm:w-9" strokeWidth={2} style={{ color }} /><b className="text-lg font-black leading-none sm:text-3xl">{count(value)}</b><span className="text-[.55rem] font-bold uppercase tracking-[.06em] sm:text-sm sm:tracking-[.12em]">{label}</span></button>)}</div>}
    {error && <p role="alert" className="rounded-lg border border-red-300/20 bg-red-300/[.06] p-3 text-sm text-red-200">{error}</p>}
    <div className="flex flex-wrap items-center gap-2"><select value={type} onChange={event => setType(event.target.value)} aria-label="Filter content type" className="rounded-lg border border-white/10 bg-[#111116] px-3 py-2 text-xs text-white/65"><option value="">All types</option>{types.map(value => <option key={value} value={value}>{value}</option>)}</select><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search content or song" aria-label="Search content" className="min-w-[150px] flex-1 rounded-lg border border-white/10 bg-[#111116] px-3 py-2 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#FD52AF]/40"/></div>
    {loading ? <p className="py-12 text-center text-sm text-white/40">Loading content…</p> : <div className="overflow-x-auto rounded-xl border border-white/[.08] bg-[#111116]"><div className={!scopedSongId ? "sm:min-w-[1020px]" : "min-w-full"}>{!scopedSongId && <div className="hidden grid-cols-[minmax(15rem,2fr)_minmax(10rem,1.2fr)_minmax(9rem,.9fr)_6rem_7rem_8rem] gap-4 border-b border-white/[.08] px-4 py-3 text-[.65rem] font-bold uppercase tracking-[.12em] text-white/35 sm:grid"><span>Content</span><span>Song</span><select aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)} className="w-full cursor-pointer appearance-none bg-transparent font-bold uppercase tracking-[.12em] text-white/45 outline-none"><option value="">Category · All</option>{categories.map(value => <option key={value} value={value} className="bg-[#111116]">Category · {value}</option>)}</select><span className="text-right">Schedule</span><span>Status</span><span>Progress</span></div>}{filterItems.length ? filterItems.map(item => row(item)) : <p className="p-10 text-center text-sm text-white/40">No content in this view.</p>}</div></div>}
    <footer className="flex items-center justify-between text-xs text-white/40"><span>{total.toLocaleString()} items · page {page} of {maxPage}</span><div className="flex gap-2"><button disabled={page <= 1 || loading} onClick={() => setPage(n => n - 1)} className="rounded-md border border-white/10 px-3 py-2 disabled:opacity-30">Previous</button><button disabled={page >= maxPage || loading} onClick={() => setPage(n => n + 1)} className="rounded-md border border-white/10 px-3 py-2 disabled:opacity-30">Next</button></div></footer>
    {panelItem !== undefined && <ContentDetailPanel item={panelItem} songs={songs} initialSongId={scopedSongId || null} onClose={() => setPanelItem(undefined)} onSaved={() => { setPanelItem(undefined); void load(page); }}/ >}
  </section>;
}
