"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Scissors, Send, Video } from "lucide-react";
import ContentDetailPanel, { type CatalogSong, type ContentItem } from "@/components/admin/ContentDetailPanel";
import ContentRow, { contentColumns } from "@/components/admin/ContentRow";
import { songCoverPath } from "@/lib/songCover";
import { sfx } from "@/lib/sfx";

type Metrics = { total: number | null; recorded?: number | null; edited?: number | null; toRecord: number | null; toEdit: number | null; ready: number | null; scheduled: number | null; posted: number | null };
type Payload = { items: ContentItem[]; total: number; page: number; pageSize: number; metrics: Metrics; songs: CatalogSong[]; categories: string[]; types: string[] };
const blankMetrics: Metrics = { total: 0, toRecord: 0, toEdit: 0, ready: 0, scheduled: 0, posted: 0 };
const count = (n: number | null | undefined) => n == null ? "—" : n.toLocaleString();

export default function ContentLibrary({ songId: scopedSongId }: { songId?: string }) {
  const [items, setItems] = useState<ContentItem[]>([]), [songs, setSongs] = useState<CatalogSong[]>([]), [metrics, setMetrics] = useState<Metrics>(blankMetrics);
  const [total, setTotal] = useState(0), [page, setPage] = useState(1), [pageSize] = useState(50), [category, setCategory] = useState(""), [query, setQuery] = useState("");
  const [metricFilter, setMetricFilter] = useState<"" | "planned" | "recorded" | "edited" | "posted">("");
  const [selectedMetric, setSelectedMetric] = useState<"planned" | "recorded" | "edited" | "posted" | null>(null);
  const [loading, setLoading] = useState(true), [busyId, setBusyId] = useState<string | null>(null), [error, setError] = useState(""), [panelItem, setPanelItem] = useState<ContentItem | null | undefined>(undefined);
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => { if (!scopedSongId) { const params = new URLSearchParams(window.location.search); setQuery(params.get("q") || ""); } }, [scopedSongId]);
  useEffect(() => { setPage(1); }, [scopedSongId, category, query, metricFilter]);
  const load = useCallback(async (requestedPage = page) => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ page: String(requestedPage), pageSize: String(pageSize), sort: scopedSongId ? "workflow_priority" : "canonical_song_title", direction: "asc" });
    if (scopedSongId) params.set("songId", scopedSongId);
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
    const result = body as Payload; setItems(result.items || []); setTotal(result.total || 0); setMetrics(result.metrics || blankMetrics); setSongs(result.songs || []); setCategories(result.categories || []); setLoading(false);
  }, [page, pageSize, scopedSongId, category, query, metricFilter]);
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
  const coverFor = (item: ContentItem) => {
    const song = (item.canonical_song_title || item.song_name || "").toLowerCase();
    const linkedSong = songs.find(candidate => candidate.id === item.song_id) || songs.find(candidate => candidate.title.toLowerCase() === song);
    return linkedSong ? songCoverPath(linkedSong.slug, linkedSong.title) : item.media_url && /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(item.media_url) ? item.media_url : null;
  };

  return <section className="space-y-4">
    <header><div className="flex items-center gap-1"><h1 className="text-2xl font-black tracking-tight sm:text-3xl">CONTENT</h1><button type="button" aria-label="Add content" title="Add content" onClick={() => setPanelItem(null)} className="grid h-11 w-11 place-items-center rounded-xl text-3xl font-extrabold leading-none text-[#FD52AF] transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">+</button></div>{scopedSongId && <p className="mt-1 text-xs text-white/45">Content linked to this song</p>}</header>
    {!scopedSongId && <div className="grid grid-cols-4 gap-2 sm:gap-3">{[
      { label: "Planned", value: metrics.total, color: "#FFFFFF", key: "planned" as const, filter: "planned" as const, Icon: CalendarDays },
      { label: "Recorded", value: metrics.recorded, color: "#38BDF8", key: "recorded" as const, filter: "recorded" as const, Icon: Video },
      { label: "Edited", value: metrics.edited, color: "#FBBF24", key: "edited" as const, filter: "edited" as const, Icon: Scissors },
      { label: "Posted", value: metrics.posted, color: "#34D399", key: "posted" as const, filter: "posted" as const, Icon: Send },
    ].map(({ label, value, color, key, filter, Icon }) => <button key={label} type="button" aria-pressed={selectedMetric === key} onClick={() => { const next = selectedMetric === key ? null : key; setSelectedMetric(next); setMetricFilter(next ? filter : ""); }} className="flex min-w-0 flex-col items-start gap-1 rounded-xl border px-2 py-2.5 text-left text-sm shadow-sm transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:gap-1.5 sm:px-5 sm:py-3.5" style={{ borderColor: selectedMetric === key ? color : `${color}44`, backgroundColor: selectedMetric === key ? `${color}24` : `${color}0D`, color, boxShadow: selectedMetric === key ? `0 0 0 2px ${color}99, 0 0 24px ${color}44` : undefined }}><span className="flex min-w-0 items-center gap-1 sm:gap-2.5"><Icon aria-hidden="true" className="h-4 w-4 shrink-0 sm:h-9 sm:w-9" strokeWidth={2} style={{ color }} /><b className="text-sm font-black leading-none tabular-nums sm:text-3xl">{count(value)}</b></span><span className="text-[.55rem] font-bold uppercase tracking-[.06em] sm:text-sm sm:tracking-[.12em]">{label}</span></button>)}</div>}
    {error && <p role="alert" className="rounded-lg border border-red-300/20 bg-red-300/[.06] p-3 text-sm text-red-200">{error}</p>}
    <div className="flex flex-wrap items-center gap-2"><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search content or song" aria-label="Search content" className="min-w-[150px] flex-1 rounded-lg border border-white/10 bg-[#111116] px-3 py-2 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#FD52AF]/40"/></div>
    {loading ? <p className="py-12 text-center text-sm text-white/40">Loading content…</p> : <div className="overflow-x-auto rounded-xl border border-white/[.08] bg-[#111116]"><div className={!scopedSongId ? "sm:min-w-[68rem]" : "min-w-full"}>{!scopedSongId && <div className={`hidden gap-4 border-b border-l-[3px] border-l-transparent ${contentColumns} border-white/[.08] px-4 py-3 text-[.65rem] font-bold uppercase tracking-[.12em] text-white/35 sm:grid`}><span>Content</span><span>Song</span><select aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)} className="w-full cursor-pointer appearance-none bg-transparent font-bold uppercase tracking-[.12em] text-white/45 outline-none"><option value="">Category · All</option>{categories.map(value => <option key={value} value={value} className="bg-[#111116]">Category · {value}</option>)}</select><span className="text-right">Schedule</span><span>Status</span><span>Progress</span></div>}{filterItems.length ? filterItems.map(item => <ContentRow key={item.id} item={item} cover={coverFor(item)} inSong={Boolean(scopedSongId)} busy={busyId === item.id} onOpen={() => setPanelItem(item)} onToggle={key => void toggleStatus(item, key)}/>) : <p className="p-10 text-center text-sm text-white/40">No content in this view.</p>}</div></div>}
    <footer className="flex items-center justify-between text-xs text-white/40"><span>{total.toLocaleString()} items · page {page} of {maxPage}</span><div className="flex gap-2"><button disabled={page <= 1 || loading} onClick={() => setPage(n => n - 1)} className="rounded-md border border-white/10 px-3 py-2 disabled:opacity-30">Previous</button><button disabled={page >= maxPage || loading} onClick={() => setPage(n => n + 1)} className="rounded-md border border-white/10 px-3 py-2 disabled:opacity-30">Next</button></div></footer>
    {panelItem !== undefined && <ContentDetailPanel item={panelItem} songs={songs} initialSongId={scopedSongId || null} onClose={() => setPanelItem(undefined)} onSaved={() => { setPanelItem(undefined); void load(page); }}/ >}
  </section>;
}
