"use client";

import { useEffect, useMemo, useState, type ComponentType, type CSSProperties } from "react";
import { getCardImageUrl } from "@/lib/supabaseCardUrl";
import { AudioLines, CheckCircle2, Circle, Cloud, FileText, Image, Mic2, Music2, Rocket, Send, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { inferSongTaskSubcategory, type TaskSubcategory } from "@/lib/taskSubcategories";
import { compareCoverArtSteps, compareSongWorkflowTasks, isCoverArtSection, songTaskDueDate, splitSongTaskRows } from "@/lib/songTaskSchedule";

type Song = { id: string; title: string; release_date: string | null; production_stages: Record<string, boolean> | null; sky_video_url: string | null; youtube_music_video_url: string | null; spotify_url: string | null };
type Task = { id: string; content_item_id?: string | null; song_id: string | null; parent_task_id: string | null; title: string; description: string; status: string; priority: string; due_at: string | null; due_at_is_manual?: boolean; task_category?: string; task_subcategory?: TaskSubcategory | null; workflow_order?: number | null; song_workflow_key?: string | null; content?: { id: string; song_id: string; title: string } | null };
type OtherReleaseStatus = { contentReleased: boolean; playlistPitched: boolean; syncPlacement: boolean };
export type MilestoneSong = Partial<Pick<Song, "production_stages" | "sky_video_url" | "youtube_music_video_url">>;
type Milestone = { key: string; label: string; Icon: LucideIcon | ComponentType<{ size?: number; strokeWidth?: number }>; color?: string; patterns: RegExp[]; preferred: RegExp; fallback?: (song: MilestoneSong) => boolean; openTab?: "Content" | "Music Video" };

export type SongWorkspaceMilestone = Milestone;

/** The back of a CHXNDLER card, sized like the line icons beside it. */
function CardBackIcon({ size = 24 }: { size?: number }) {
  return <img src={getCardImageUrl("BACK")} alt="" aria-hidden="true" className="w-auto object-contain" style={{ height: `${size / 16}rem` }}/>;
}

export const productionMilestones: Milestone[] = [
  { key: "instrumental", label: "Instrumental", Icon: AudioLines, color: "#38BDF8", patterns: [/^(?:finish|complete) instrumental(?:\s|$)/i, /instrumental/i], preferred: /^(?:finish|complete) instrumental/i, fallback: song => song.production_stages?.instrumental === true },
  { key: "lyrics", label: "Lyrics", Icon: FileText, color: "#FACC15", patterns: [/^(?:finish|complete|write) lyrics(?:\s|$)/i], preferred: /^(?:finish|complete) lyrics/i, fallback: song => song.production_stages?.lyrics === true || song.production_stages?.write === true },
  { key: "vocals", label: "Vocals", Icon: Mic2, color: "#FF4FA3", patterns: [/^(?:complete|finish|record) vocals(?:\s|$)/i, /^record lyrics(?:\s|$)/i], preferred: /^(?:complete|finish|record) vocals/i, fallback: song => song.production_stages?.recorded === true || song.production_stages?.record === true },
  { key: "mix", label: "Mix", Icon: SlidersHorizontal, color: "#4ADE80", patterns: [/^(?:complete|finish) mix(?:\s|$)/i, /^mix song(?:\s|$)/i, /^mix and master(?:\s|$)/i, /^mix(?:\s|$)/i], preferred: /^(?:complete|finish) mix|^mix song/i, fallback: song => song.production_stages?.mixed === true || song.production_stages?.mix === true },
];
export const releaseAssetMilestones: Milestone[] = [
  { key: "cover", label: "Cover Art", Icon: Image, color: "#F472B6", patterns: [/^(create|make) cover art(?:\s|$)/i], preferred: /^make cover art/i, fallback: song => song.production_stages?.cover_art === true, openTab: "Content" },
  { key: "canvas", label: "Canvas", Icon: Music2, color: "#FB923C", patterns: [/^animate vertical cover art/i, /spotify canvas/i], preferred: /^(create )?spotify canvas/i, fallback: song => song.production_stages?.spotify_canvas === true, openTab: "Content" },
  { key: "sky", label: "Sky", Icon: Cloud, color: "#22D3EE", patterns: [/^animate horizontal cover art.*sky/i, /^(create )?sky\b/i], preferred: /^(create )?sky\b/i, fallback: song => song.production_stages?.sky === true || Boolean(song.sky_video_url), openTab: "Content" },
  { key: "card", label: "Card", Icon: CardBackIcon, color: "#A78BFA", patterns: [/^create chxndler card(?:\s|$)/i], preferred: /^create chxndler card/i, fallback: song => song.production_stages?.chxndler_card === true, openTab: "Content" },
  { key: "video", label: "Music Video", Icon: Rocket, color: "#FACC15", patterns: [/^edit full music video(?:\s|$)/i, /^create music video(?:\s|$)/i], preferred: /^edit full music video/i, fallback: song => song.production_stages?.music_video_released === true || song.production_stages?.music_video === true || Boolean(song.youtube_music_video_url), openTab: "Music Video" },
  { key: "distribution", label: "Distribution", Icon: Send, color: "#34D399", patterns: [/^submit to distrokid(?:\s|$)/i], preferred: /^submit to distrokid/i, fallback: song => song.production_stages?.distribution === true || song.production_stages?.distrokid === true, openTab: "Content" },
];
// Spotify Canvas and Sky are made from the cover art, so they sit in that section.
const completedSections: Array<{ label: string; color: string; subcategories: TaskSubcategory[] }> = [
  { label: "Production", color: "#38BDF8", subcategories: ["production"] },
  { label: "Cover Art", color: "#F472B6", subcategories: ["cover_art", "canvas", "sky"] },
  { label: "CHXNDLER Card", color: "#A78BFA", subcategories: ["card"] },
  { label: "Music Video", color: "#FACC15", subcategories: ["music_video"] },
  { label: "Distribution", color: "#34D399", subcategories: ["distribution"] },
  { label: "Other", color: "#A1A1AA", subcategories: ["other"] },
];
const stageFor: Record<string, string> = { instrumental: "instrumental", lyrics: "lyrics", vocals: "recorded", mix: "mix", cover: "cover_art", canvas: "spotify_canvas", sky: "sky", card: "chxndler_card", video: "music_video_released", distribution: "distribution" };
const rank: Record<string, number> = { instrumental: 0, lyrics: 1, vocals: 2, mix: 3, cover: 4, canvas: 5, sky: 6, card: 7, video: 8, distribution: 9 };

function matchTask(task: { title: string; song_workflow_key?: string | null }, milestone: Milestone) {
  if (task.song_workflow_key) {
    const aliases: Record<string, string[]> = { vocals: ["vocals", "recorded"], mix: ["mix", "mixed"] };
    if ((aliases[milestone.key] || [milestone.key]).includes(task.song_workflow_key)) return true;
  }
  return milestone.patterns.some(pattern => pattern.test(task.title.replace(/\s*[-–—]\s*.+$/, "")) || pattern.test(task.title));
}

export function isMilestoneComplete(song: MilestoneSong, tasks: Array<Pick<Task, "title" | "status" | "song_workflow_key">>, milestone: Milestone) {
  const task = tasks.find(item => matchTask(item, milestone));
  return task ? task.status === "done" : Boolean(milestone.fallback?.(song));
}

function findTask(tasks: Task[], milestone: Milestone) {
  return [...tasks].filter(task => matchTask(task, milestone)).sort((a, b) => Number(milestone.preferred.test(b.title)) - Number(milestone.preferred.test(a.title)))[0];
}

export function findSongMilestoneTask<T extends { id: string; title: string; status: string; song_workflow_key?: string | null }>(tasks: T[], milestone: SongWorkspaceMilestone): T | undefined {
  return [...tasks].filter(task => matchTask(task, milestone)).sort((a, b) => Number(milestone.preferred.test(b.title)) - Number(milestone.preferred.test(a.title)))[0];
}

function cleanTitle(title: string, songTitle: string) {
  const escaped = songTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return title.replace(new RegExp(escaped, "ig"), "").replace(/\s{2,}/g, " ").replace(/\s+([()])/g, " $1").trim();
}

/** Glow a milestone box in the color of the first unfinished step. It stops once every step is done. */
export function currentStepGlow(items: SongWorkspaceMilestone[], complete: boolean[]): CSSProperties | undefined {
  const color = items[complete.indexOf(false)]?.color;
  return color ? { borderColor: `${color}99`, boxShadow: `0 0 1.25rem ${color}55, inset 0 0 1.25rem ${color}1f` } : undefined;
}

function Tracker({ title, items, song, tasks, busyTask, onToggle, onMissingToggle, onOpen }: { title: string; items: Milestone[]; song: Song; tasks: Task[]; busyTask: string | null; onToggle: (task: Task) => void; onMissingToggle: (item: Milestone, complete: boolean) => void; onOpen: (tab: "Content" | "Music Video") => void }) {
  const states = items.map(item => {
    const task = findTask(tasks, item);
    const complete = task ? task.status === "done" : Boolean(item.fallback?.(song));
    return { item, task, complete };
  });
  const completedCount = states.filter(state => state.complete).length;
  return <section className="rounded-xl border border-white/[.09] bg-[#111116]/70 px-3.5 py-3.5 transition-[border-color,box-shadow] duration-300 sm:px-5" style={currentStepGlow(items, states.map(state => state.complete))} data-song-section={title === "Release Assets" ? "release-assets" : undefined} aria-label={title}>
    <div className="mb-3 flex items-center gap-3"><h2 className="mr-auto text-xs font-bold uppercase tracking-[.13em] text-white/80">{title}</h2></div>
    <div className="grid h-1 gap-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }} role="progressbar" aria-label={`${title} progress`} aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={completedCount}>{states.map(({ item, complete }) => { const color = item.color || "#FD52AF"; return <span key={item.key} className="rounded-full transition-colors duration-300" style={{ backgroundColor: complete ? color : "rgba(255,255,255,.08)", boxShadow: complete ? `0 0 7px ${color}55` : "none" }} />; })}</div>
    <div className="mt-3 grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {states.map(({ item, task, complete }) => <button key={item.key} type="button" disabled={Boolean(task && busyTask === task.id)} onClick={() => task ? onToggle(task) : item.fallback ? onMissingToggle(item, !complete) : item.openTab && onOpen(item.openTab)} aria-pressed={complete} aria-label={`${item.label}, ${complete ? "complete" : "incomplete"}${task ? ". Click to toggle task." : item.fallback ? ". Click to update this milestone." : item.openTab ? ". Open workspace." : ""}`} title={task ? `${item.label} · ${complete ? "Complete" : "Incomplete"} · Click to update task` : `${item.label} · ${complete ? "Complete" : "Incomplete"}`} className="group flex min-w-0 flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-center transition hover:bg-white/[.045] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] disabled:cursor-wait disabled:opacity-50">
        <span className={`grid h-10 w-10 place-items-center rounded-lg transition-colors ${complete ? "" : "[&>img]:opacity-50"}`} style={{ color: item.color ? `${item.color}${complete ? "" : "88"}` : complete ? "#FD52AF" : "rgba(255,255,255,.35)" }}><item.Icon size={24} strokeWidth={1.8}/></span>
        <span className="max-w-full text-xs font-bold uppercase leading-tight sm:text-sm" style={{ color: item.color ? `${item.color}${complete ? "" : "99"}` : complete ? "rgba(255,255,255,.85)" : "rgba(255,255,255,.5)" }}>{item.label}</span>
      </button>)}
    </div>
  </section>;
}

export default function SongWorkspaceOverview({ song, otherReleaseStatus, onToggleOtherRelease, onOpen, onProgress }: { song: Song; otherReleaseStatus: OtherReleaseStatus; onToggleOtherRelease: (key: keyof OtherReleaseStatus, value: boolean) => void; onOpen: (tab: "Content" | "Music Video") => void; onProgress: (progress: { production: number; productionTotal: number; assets: number; assetsTotal: number; nextAsset: string | null }) => void }) {
  const [currentSong, setCurrentSong] = useState(song);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [showAllTasks, setShowAllTasks] = useState(false);

  async function loadTasks() {
    const response = await fetch("/api/admin/tasks", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load song tasks.");
    setAllTasks(data.tasks || []);
  }
  useEffect(() => {
    let active = true;
    fetch("/api/admin/tasks", { cache: "no-store" }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load song tasks.");
      if (active) setAllTasks(data.tasks || []);
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load song tasks."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [song.id]);
  useEffect(() => setCurrentSong(song), [song]);

  const songTasks = useMemo(() => {
    const related = new Set(allTasks.filter(task => task.song_id === song.id || task.content?.song_id === song.id).map(task => task.id));
    let changed = true;
    while (changed) { changed = false; for (const task of allTasks) if (task.parent_task_id && related.has(task.parent_task_id) && !related.has(task.id)) { related.add(task.id); changed = true; } }
    return allTasks.filter(task => related.has(task.id) && task.title.trim().toLowerCase() !== "complete song profile");
  }, [allTasks, song.id]);
  const visibleTasks = useMemo(() => songTasks.filter(task => !isCoverArtSection(task)).sort((a, b) => {
    const aDone = a.status === "done", bDone = b.status === "done";
    if (aDone !== bDone) return Number(aDone) - Number(bDone);
    const workflowOrder = compareSongWorkflowTasks(a, b);
    if (workflowOrder) return workflowOrder;
    const dateOrder = (songTaskDueDate(a, currentSong.release_date) || "9999-12-31").localeCompare(songTaskDueDate(b, currentSong.release_date) || "9999-12-31");
    if (dateOrder) return dateOrder;
    const aKey = [...productionMilestones, ...releaseAssetMilestones].find(item => matchTask(a, item))?.key;
    const bKey = [...productionMilestones, ...releaseAssetMilestones].find(item => matchTask(b, item))?.key;
    return (rank[aKey || ""] ?? 99) - (rank[bKey || ""] ?? 99) || a.title.localeCompare(b.title);
  }), [songTasks, currentSong.release_date]);
  const openCount = visibleTasks.filter(task => task.status !== "done").length;
  const { open: openTasks, completed: completedTasks } = splitSongTaskRows(visibleTasks);
  const subcategoryOf = (task: Task): TaskSubcategory => {
    const own = task.task_subcategory || inferSongTaskSubcategory(task);
    if (own) return own;
    const parent = task.parent_task_id ? songTasks.find(item => item.id === task.parent_task_id) : undefined;
    return (parent && (parent.task_subcategory || inferSongTaskSubcategory(parent))) || "other";
  };
  const completedGroups = completedSections.map(section => {
    const tasks = completedTasks.filter(task => section.subcategories.includes(subcategoryOf(task)));
    return { ...section, tasks: section.label === "Cover Art" ? tasks.sort(compareCoverArtSteps) : tasks };
  }).filter(section => section.tasks.length > 0);
  const shownOpenTasks = showAllTasks ? openTasks : openTasks.slice(0, 5);
  const autoScheduledCount = visibleTasks.filter(task => songTaskDueDate(task, currentSong.release_date) && !task.due_at_is_manual).length;
  const prodTasks = songTasks.filter(task => productionMilestones.some(item => matchTask(task, item)));
  const assetTasks = songTasks.filter(task => releaseAssetMilestones.some(item => matchTask(task, item)));
  useEffect(() => {
    const completedCount = (items: Milestone[], tasks: Task[]) => items.filter(item => {
      const task = findTask(tasks, item);
      return task ? task.status === "done" : Boolean(item.fallback?.(currentSong));
    }).length;
    const nextAsset = loading ? null : releaseAssetMilestones.find(item => {
      const task = findTask(assetTasks, item);
      return task ? task.status !== "done" : !Boolean(item.fallback?.(currentSong));
    })?.label || null;
    onProgress({ production: completedCount(productionMilestones, prodTasks), productionTotal: productionMilestones.length, assets: completedCount(releaseAssetMilestones, assetTasks), assetsTotal: releaseAssetMilestones.length, nextAsset });
  }, [currentSong, prodTasks, assetTasks, loading, onProgress]);

  async function changeStatus(task: Task) {
    if (busyTask) return;
    const status = task.status === "done" ? "todo" : "done";
    setBusyTask(task.id); setError("");
    const before = allTasks;
    setAllTasks(current => current.map(item => item.id === task.id ? { ...item, status } : item));
    try {
      const response = await fetch("/api/admin/tasks", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: task.id, status }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update task status.");
      await loadTasks();
    } catch (reason) { setAllTasks(before); setError(reason instanceof Error ? reason.message : "Unable to update task status."); }
    finally { setBusyTask(null); }
  }

  async function changeMissingMilestone(item: Milestone, complete: boolean) {
    const stage = stageFor[item.key];
    if (!stage) return;
    setError("");
    const response = await fetch("/api/admin/song-tracker", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: song.id, stage, complete }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to update this milestone."); return; }
    setCurrentSong(value => ({ ...value, production_stages: data.song?.production_stages || { ...(value.production_stages || {}), [stage]: complete } }));
    try { await loadTasks(); } catch { /* the saved song state remains visible if task refresh is delayed */ }
  }

  const date = (value: string | null) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "No date";
  const categoryIcon = (task: Task) => /sky/i.test(task.title) ? Cloud : task.task_category === "music" ? Music2 : task.task_category === "editing" ? Image : FileText;
  const categoryColor = (task: Task) => /instrumental|layback|mix/i.test(task.title) ? "#38BDF8" : /lyric|profile|card/i.test(task.title) ? "#C084FC" : /vocal|record/i.test(task.title) ? "#FF4FA3" : /sky/i.test(task.title) ? "#22D3EE" : /canvas|cover|image/i.test(task.title) ? "#F472B6" : /video|edit/i.test(task.title) ? "#A78BFA" : task.task_category === "music" ? "#38BDF8" : task.task_category === "editing" ? "#A78BFA" : "#FACC15";
  const taskRows = (rows: Task[]) => rows.map(task => { const complete = task.status === "done", Icon = categoryIcon(task), title = cleanTitle(task.title, song.title), dueDate = songTaskDueDate(task, currentSong.release_date), today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()), overdue = !complete && Boolean(dueDate && dueDate < today); return <tr key={task.id} className={`border-b border-white/[.06] last:border-0 ${overdue ? "bg-red-500/[.12]" : "hover:bg-white/[.018]"}`}><td className="py-3 pl-2"><div className="flex items-center gap-2.5"><Icon size={20} className="shrink-0" style={{ color: categoryColor(task) }}/><span className={`text-base font-medium ${complete ? "text-white/35 line-through" : overdue ? "text-red-200" : "text-white/80"}`}>{task.content?.title || title}</span></div></td><td className={`w-28 whitespace-nowrap py-3 pl-2 text-right text-sm tabular-nums ${overdue ? "font-bold text-red-400" : "text-white/50"}`}>{date(dueDate)}</td><td className="w-12 py-3 pr-2 text-right"><button type="button" disabled={busyTask === task.id} aria-label={complete ? `Reopen ${title}` : `Complete ${title}`} onClick={() => void changeStatus(task)} className={`align-middle ${complete ? "text-emerald-400" : "text-white/40 hover:text-white/80"}`}>{complete ? <CheckCircle2 size={22}/> : <Circle size={22}/>}</button></td></tr>; });
  return <div className="space-y-3.5">
    <Tracker title="Music Production" items={productionMilestones} song={currentSong} tasks={prodTasks} busyTask={busyTask} onToggle={task => void changeStatus(task)} onMissingToggle={(item, complete) => void changeMissingMilestone(item, complete)} onOpen={onOpen}/>
    <Tracker title="Release Assets" items={releaseAssetMilestones} song={currentSong} tasks={assetTasks} busyTask={busyTask} onToggle={task => void changeStatus(task)} onMissingToggle={(item, complete) => void changeMissingMilestone(item, complete)} onOpen={onOpen}/>
    <details className="rounded-xl border border-white/[.08] bg-[#111116]/70">
      <summary className="cursor-pointer list-none px-4 py-2.5 text-xs font-semibold text-white/55 hover:text-white/80">Other release tracking · promotion and content</summary>
      <div className="grid grid-cols-3 gap-2 border-t border-white/[.07] p-3">
        {([ ["contentReleased", "Content released"], ["playlistPitched", "Playlist pitched"], ["syncPlacement", "Sync placement"] ] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={otherReleaseStatus[key]} onClick={() => onToggleOtherRelease(key, !otherReleaseStatus[key])} className={`min-h-10 rounded-lg border px-2 py-2 text-center text-[.62rem] font-semibold transition hover:border-[#FD52AF]/40 sm:text-xs ${otherReleaseStatus[key] ? "border-[#FD52AF]/40 text-[#FD52AF]" : "border-white/[.08] text-white/45"}`}><span className="block">{label}</span><span className="mt-0.5 block text-[.58rem] opacity-70">{otherReleaseStatus[key] ? "Complete" : "Incomplete"}</span></button>)}
      </div>
    </details>
    <details open data-song-section="tasks" className="rounded-xl border border-white/[.09] bg-[#111116]/70" aria-labelledby="song-tasks-heading">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 marker:hidden sm:px-5"><span className="mr-auto"><span id="song-tasks-heading" className="block text-sm font-bold uppercase tracking-[.13em] text-white/80">Tasks</span></span><span className="flex items-center gap-2">{loading ? <span className="text-base text-white/55">Loading…</span> : <span className="text-base font-black uppercase tabular-nums text-[#FF80B8]">{openCount} OPEN</span>}</span><span className="text-white/40">⌄</span></summary>
      <div className="border-t border-white/[.07] px-3 pb-2 sm:px-5">{error && <p role="alert" className="py-2 text-xs text-rose-200">{error}</p>}{loading ? <p className="py-4 text-sm text-white/45">Loading tasks…</p> : songTasks.length ? <><div className="overflow-x-auto"><table className="w-full border-collapse text-left"><thead><tr className="border-b border-white/[.08] text-[.6rem] font-bold uppercase tracking-[.14em] text-white/40"><th className="py-2 pl-2">Task</th><th className="w-28 py-2 pl-2 text-right">Due date</th><th className="w-12 py-2"><span className="sr-only">Complete</span></th></tr></thead><tbody>{taskRows(shownOpenTasks)}</tbody></table></div>{openTasks.length > 5 && <button type="button" onClick={() => setShowAllTasks(value => !value)} className="mt-2 text-xs font-semibold text-[#FD52AF] hover:text-white">{showAllTasks ? "Show fewer tasks" : `Show all ${openTasks.length} open tasks`}</button>}{completedTasks.length > 0 && <details className="mt-2 border-t border-white/[.06] pt-2"><summary className="cursor-pointer list-none py-1.5 text-xs font-semibold text-white/45 hover:text-white/70">Completed · {completedTasks.length}</summary><div className="space-y-4 pb-2 pt-1">{completedGroups.map(section => <section key={section.label} aria-label={`Completed ${section.label} tasks`}><h3 className="flex items-center gap-2 border-b border-white/[.08] px-2 py-2 text-xs font-bold uppercase tracking-[.13em]" style={{ color: section.color }}>{section.label}<span className="font-semibold tabular-nums text-white/40">{section.tasks.length}</span></h3><table className="w-full border-collapse text-left"><tbody>{taskRows(section.tasks)}</tbody></table></section>)}</div></details>}</> : <p className="py-4 text-sm text-white/45">No tasks are linked to this song yet.</p>}</div>
    </details>
  </div>;
}
