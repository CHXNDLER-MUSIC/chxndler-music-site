"use client";

import { useCallback, useEffect, useState } from "react";
import ContentStageChart, { type ContentStage, type StageSummary } from "@/components/admin/ContentStageChart";
import ContentDetailPanel, { type CatalogSong, type ContentItem } from "@/components/admin/ContentDetailPanel";
import ContentRow, { contentColumns } from "@/components/admin/ContentRow";
import { songCoverPath } from "@/lib/songCover";
import { sfx } from "@/lib/sfx";

type Metrics = { total: number | null; recorded?: number | null; edited?: number | null; toRecord: number | null; toEdit: number | null; ready: number | null; scheduled: number | null; posted: number | null };
type Payload = { items: ContentItem[]; total: number; page: number; pageSize: number; metrics: Metrics; focusSongId?: string | null; songs: CatalogSong[]; categories: string[]; types: string[] };
const blankMetrics: Metrics = { total: 0, toRecord: 0, toEdit: 0, ready: 0, scheduled: 0, posted: 0 };
const count = (n: number | null | undefined) => n == null ? "—" : n.toLocaleString();

export default function ContentLibrary({ songId: scopedSongId }: { songId?: string }) {
  const [items, setItems] = useState<ContentItem[]>([]), [songs, setSongs] = useState<CatalogSong[]>([]), [metrics, setMetrics] = useState<Metrics>(blankMetrics);
  const [total, setTotal] = useState(0), [page, setPage] = useState(1), [pageSize] = useState(50), [category, setCategory] = useState(""), [query, setQuery] = useState("");
  const [stage, setStage] = useState<ContentStage | null>(null), [type, setType] = useState<string | null>(null);
  const [summary, setSummary] = useState<StageSummary | null>(null), [focusSongId, setFocusSongId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true), [busyId, setBusyId] = useState<string | null>(null), [error, setError] = useState(""), [panelItem, setPanelItem] = useState<ContentItem | null | undefined>(undefined);
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => { if (!scopedSongId) { const params = new URLSearchParams(window.location.search); setQuery(params.get("q") || ""); } }, [scopedSongId]);
  useEffect(() => { setPage(1); }, [scopedSongId, category, query, stage, type]);
  const load = useCallback(async (requestedPage = page) => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ page: String(requestedPage), pageSize: String(pageSize), sort: scopedSongId ? "workflow_priority" : "canonical_song_title", direction: "asc" });
    if (scopedSongId) params.set("songId", scopedSongId);
    if (category) params.set("category", category);
    if (query.trim()) params.set("q", query.trim());
    if (stage) params.set("stage", stage);
    if (type) params.set("typeGroup", type);
    if (!scopedSongId) params.set("focusFirst", "1");
    const response = await fetch(`/api/admin/content-items?${params}`, { cache: "no-store" }), body = await response.json();
    if (!response.ok) { setError(body.error || "Unable to load content."); setLoading(false); return; }
    const result = body as Payload; setItems(result.items || []); setTotal(result.total || 0); setMetrics(result.metrics || blankMetrics); setFocusSongId(result.focusSongId || null); setSongs(result.songs || []); setCategories(result.categories || []); setLoading(false);
  }, [page, pageSize, scopedSongId, category, query, stage, type]);
  const loadSummary = useCallback(async (signal?: AbortSignal) => {
    if (scopedSongId) return;
    const params = new URLSearchParams({ summary: "stages", q: query.trim(), category });
    try {
      const response = await fetch(`/api/admin/content-items?${params}`, { cache: "no-store", signal }), body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setSummary(body.stages);
    } catch { if (!signal?.aborted) setError("Unable to load the content chart."); }
  }, [scopedSongId, query, category]);
  useEffect(() => { const controller = new AbortController(); void loadSummary(controller.signal); return () => controller.abort(); }, [loadSummary]);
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
    void loadSummary();
  }

  // A changed item leaves the list as soon as it no longer matches the chosen stage.
  const filterItems = stage ? items.filter(item => stage === (item.published ? "posted" : item.edited ? "edited" : item.recorded ? "recorded" : "planned")) : items;
  const maxPage = Math.max(1, Math.ceil(total / pageSize));
  const coverFor = (item: ContentItem) => {
    const song = (item.canonical_song_title || item.song_name || "").toLowerCase();
    const linkedSong = songs.find(candidate => candidate.id === item.song_id) || songs.find(candidate => candidate.title.toLowerCase() === song);
    return linkedSong ? songCoverPath(linkedSong.slug, linkedSong.title) : item.media_url && /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(item.media_url) ? item.media_url : null;
  };

  return <section className="space-y-4">
    <header><div className="flex items-center gap-1"><h1 className="text-2xl font-black tracking-tight sm:text-3xl">CONTENT</h1><button type="button" aria-label="Add content" title="Add content" onClick={() => setPanelItem(null)} className="grid h-11 w-11 place-items-center rounded-xl text-3xl font-extrabold leading-none text-[#FD52AF] transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">+</button></div>{scopedSongId && <p className="mt-1 text-xs text-white/45">Content linked to this song</p>}</header>
    {!scopedSongId && <ContentStageChart summary={summary} stage={stage} type={type} onStage={next => { setStage(next); setType(null); }} onType={setType}/>}
    {error && <p role="alert" className="rounded-lg border border-red-300/20 bg-red-300/[.06] p-3 text-sm text-red-200">{error}</p>}
    <div className="flex flex-wrap items-center gap-2"><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search content or song" aria-label="Search content" className="min-w-[150px] flex-1 rounded-lg border border-white/10 bg-[#111116] px-3 py-2 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#FD52AF]/40"/></div>
    {loading ? <p className="py-12 text-center text-sm text-white/40">Loading content…</p> : <div className="overflow-x-auto rounded-xl border border-white/[.08] bg-[#111116]/70"><div className={!scopedSongId ? "sm:min-w-[68rem]" : "min-w-full"}>{!scopedSongId && <div className={`hidden gap-4 border-b border-l-[3px] border-l-transparent ${contentColumns} border-white/[.08] px-4 py-3 text-[.65rem] font-bold uppercase tracking-[.12em] text-white/35 sm:grid`}><span>Content</span><span>Song</span><select aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)} className="w-full cursor-pointer appearance-none bg-transparent font-bold uppercase tracking-[.12em] text-white/45 outline-none"><option value="">Category · All</option>{categories.map(value => <option key={value} value={value} className="bg-[#111116]">Category · {value}</option>)}</select><span className="text-right">Schedule</span><span>Status</span><span>Progress</span></div>}{filterItems.length ? filterItems.map(item => <ContentRow key={item.id} item={item} cover={coverFor(item)} inSong={Boolean(scopedSongId)} focus={Boolean(focusSongId) && item.song_id === focusSongId} busy={busyId === item.id} onOpen={() => setPanelItem(item)} onToggle={key => void toggleStatus(item, key)}/>) : <p className="p-10 text-center text-sm text-white/40">No content in this view.</p>}</div></div>}
    <footer className="flex items-center justify-between text-xs text-white/40"><span>{total.toLocaleString()} items · page {page} of {maxPage}</span><div className="flex gap-2"><button disabled={page <= 1 || loading} onClick={() => setPage(n => n - 1)} className="rounded-md border border-white/10 px-3 py-2 disabled:opacity-30">Previous</button><button disabled={page >= maxPage || loading} onClick={() => setPage(n => n + 1)} className="rounded-md border border-white/10 px-3 py-2 disabled:opacity-30">Next</button></div></footer>
    {panelItem !== undefined && <ContentDetailPanel item={panelItem} songs={songs} initialSongId={scopedSongId || null} onClose={() => setPanelItem(undefined)} onSaved={() => { setPanelItem(undefined); void load(page); void loadSummary(); }}/ >}
  </section>;
}
