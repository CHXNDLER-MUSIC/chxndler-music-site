"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { AudioLines, BookOpen, ChevronDown, Clapperboard, ClipboardList, Cloud, FileText, Gauge, Images, Lock, LockOpen, Mic2, Music2, PencilLine, RectangleHorizontal, RectangleVertical, SlidersHorizontal, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { songCoverPath } from "@/lib/songCover";
import { getCardImageUrl } from "@/lib/supabaseCardUrl";
import { parseYouTubeId } from "@/lib/youtube";
import { songProductionLabel, trackedProductionMilestones } from "@/lib/songWorkflow";
import SkyVideoBackground from "@/components/brand-pitch/SkyVideoBackground";
import GuitarTuner from "@/components/admin/GuitarTuner";
import PracticeTimeline from "@/components/admin/PracticeTimeline";
import PracticeTab, { PRACTICE_STORAGE_KEY } from "@/components/admin/PracticeTab";
import { findSongMilestoneTask, isMilestoneComplete, productionMilestones, releaseAssetMilestones, type SongWorkspaceMilestone } from "@/components/admin/SongWorkspaceOverview";
import { sfx } from "@/lib/sfx";
import { getNYDateString } from "@/lib/time";
import { taskHref } from "@/lib/songTaskLink";
import type { TaskSubcategory } from "@/lib/taskSubcategories";
import { musicVideoSortKey } from "@/lib/musicVideoSteps";
import { isCoverArtSection, isLinkedSongTask, withCoverArtStatus } from "@/lib/songTaskSchedule";

type Song = {
  id: string; title: string; slug: string; is_released: boolean; release_date?: string | null; workflow_stage?: string | null;
  sky_video_url?: string | null; youtube_music_video_url?: string | null;
  audio_status?: string | null; production_tracking_started?: boolean;
  production_stages?: Record<string, boolean> | null; production_progress_verified?: boolean; next_action?: string | null; next_action_manual?: boolean;
  postRelease?: { playlistPitched: boolean; syncPlacement: boolean; spotifyCanvas: boolean; sky: boolean; chxndlerCard: boolean; musicVideo: boolean; contentReleased: boolean };
  linkedTask?: Task | null;
};
type Task = { id: string; content_item_id?: string | null; title: string; description?: string | null; status: string; priority: string; due_at: string | null; task_category?: "music" | "editing" | "admin"; business_area?: string; song_id?: string | null; song_workflow_key?: string | null; task_subcategory?: TaskSubcategory | null; song?: { id: string; title: string } | null; content?: { id: string; song_id: string; title?: string | null } | null };
type OutreachRecord = { id: string; status?: string | null };
type SyncRecord = { id: string; status?: string | null };
type CollaborationRequest = { id: string; song_id?: string | null; artist_name: string; contribution_type: string; status: string; submitted_at: string; songs?: { title?: string } | null };

const generatedProfileTask = (title: string) => title.trim().toLowerCase() === "complete song profile";
const activePitchStatuses = new Set(["Planned", "Sent", "Follow-up"]);
const terminalSyncStatuses = new Set(["Licensed", "Passed", "Declined", "Closed"]);
const songColors = ["#FF8BC4", "#76D8FF", "#B99AFF", "#FFC66D", "#7EE0B5", "#FF9A7A"];
function playSectionClick() { try { sfx.play("click", 0.5); } catch {} }
function songColor(name: string) {
  let hash = 0;
  for (const char of name.toUpperCase()) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return songColors[Math.abs(hash) % songColors.length];
}

function openCollaborationRequest(requestId: string) {
  const params = new URLSearchParams(window.location.search);
  params.set("view", "outreach");
  params.set("section", "collabs");
  params.set("request", requestId);
  window.history.pushState(null, "", `${window.location.pathname}?${params.toString()}`);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** Layered glow, sized in em so it scales with the number it surrounds. */
function neonText(rgb: string) {
  return { color: `rgb(${rgb})`, textShadow: `0 0 .03em rgba(255,255,255,.9), 0 0 .12em rgba(${rgb},.95), 0 0 .35em rgba(${rgb},.7), 0 0 .8em rgba(${rgb},.45)` };
}

/** Run a row's action unless the click landed on one of its own links or controls. */
function onRowClick(event: MouseEvent<HTMLElement>, open: (newTab: boolean) => void) {
  if ((event.target as HTMLElement).closest("a,button,input") || window.getSelection()?.toString()) return;
  open(event.metaKey || event.ctrlKey);
}

function TaskCategoryIcon({ category = "admin", title = "" }: { category?: Task["task_category"]; title?: string }) {
  const name = title.toLowerCase();
  if (name.includes("spotify canvas")) return <span title="Spotify Canvas" aria-label="Spotify Canvas" className="grid h-10 w-10 shrink-0 place-items-center"><img src="/elements/spotify.webp" alt="" className="h-8 w-8 object-contain [filter:drop-shadow(0_0_5px_rgba(29,185,84,.8))]" /></span>;
  if (name.includes("chxndler card")) return <span title="CHXNDLER Card" aria-label="CHXNDLER Card" className="grid h-10 w-10 shrink-0 place-items-center overflow-visible"><img src={getCardImageUrl("BACK")} alt="" className="h-7 w-6 rounded-[2px] object-cover [filter:drop-shadow(0_0_5px_rgba(167,139,250,.75))]" /></span>;
  const themed = name.includes("sky") ? { Icon: Cloud, color: "#42B8E8" }
    : name.includes("horizontal cover art") ? { Icon: RectangleHorizontal, color: "#B99AFF" }
    : name.includes("vertical cover art") ? { Icon: RectangleVertical, color: "#C084FC" }
    : /cover art image/.test(name) ? { Icon: Images, color: "#B99AFF" }
    : /animate|animation|canvas/.test(name) ? { Icon: Sparkles, color: "#FB923C" }
    : /music video|video/.test(name) ? { Icon: Clapperboard, color: "#FB7185" }
    : /lyrics|profile|card/.test(name) ? { Icon: FileText, color: "#A78BFA" }
    : /vocal|record/.test(name) ? { Icon: Mic2, color: "#FD52AF" }
    : /mix|master/.test(name) ? { Icon: SlidersHorizontal, color: "#55D6A4" }
    : /instrumental|layback|song/.test(name) ? { Icon: AudioLines, color: "#38B6FF" }
    : category === "music" ? { Icon: Music2, color: "#38B6FF" }
    : category === "editing" ? { Icon: PencilLine, color: "#B99AFF" }
    : { Icon: ClipboardList, color: "#F2B84B" };
  const { Icon } = themed;
  return <span title={`${category || "admin"} task`} aria-label={`${category || "admin"} task`} className="grid h-10 w-10 shrink-0 place-items-center overflow-visible" style={{ color: themed.color }}>
    <Icon aria-hidden="true" className="h-7 w-7" strokeWidth={1.8} style={{ filter: `drop-shadow(0 0 3px ${themed.color}) drop-shadow(0 0 6px ${themed.color}99)` }} />
  </span>;
}

function displayTaskTitle(title: string) {
  return title.replace(/^Make cover art\b/i, "Create cover art");
}

/** The task's song, when its title doesn't already name it ("Horizontal cover art" does not, "Make song layback PARIS" does). */
function missingSongName(task: Task) {
  const song = task.song?.title?.trim();
  const plain = (value: string) => value.toLowerCase().replace(/[’‘]/g, "'");
  return song && !plain(task.title).includes(plain(song)) ? song : "";
}

function taskTitleColor(category: Task["task_category"], title: string) {
  const name = title.toLowerCase();
  if (name.includes("spotify canvas")) return "#1DB954";
  if (name.includes("chxndler card")) return "#A78BFA";
  return name.includes("sky") ? "#42B8E8"
    : name.includes("horizontal cover art") ? "#B99AFF"
    : name.includes("vertical cover art") ? "#C084FC"
    : /cover art image/.test(name) ? "#B99AFF"
    : /animate|animation|canvas/.test(name) ? "#FB923C"
    : /music video|video/.test(name) ? "#FB7185"
    : /lyrics|profile|card/.test(name) ? "#A78BFA"
    : /vocal|record/.test(name) ? "#FD52AF"
    : /mix|master/.test(name) ? "#55D6A4"
    : /instrumental|layback|song/.test(name) ? "#38B6FF"
    : category === "music" ? "#38B6FF"
    : category === "editing" ? "#B99AFF"
    : "#F2B84B";
}

function MilestoneRibbon({ title, items, song, tasks, busyTask, onToggle }: { title: string; items: SongWorkspaceMilestone[]; song: Song; tasks: Task[]; busyTask: string | null; onToggle: (task: Task) => void }) {
  const complete = items.map(item => isMilestoneComplete(song, tasks, item));
  const completedCount = complete.filter(Boolean).length;
  return <section aria-label={title} className="w-full px-3 py-2.5 sm:px-4">
    <h4 className="mb-2 text-[.58rem] font-bold uppercase tracking-[.16em] text-white/55">{title}</h4>
    <div role="progressbar" aria-label={`${title} progress`} aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={completedCount} className="grid h-1 gap-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item, index) => <span key={item.key} className="rounded-full transition-colors" style={{ backgroundColor: complete[index] ? item.color || "#FD52AF" : "rgba(255,255,255,.08)", boxShadow: complete[index] ? `0 0 7px ${item.color || "#FD52AF"}55` : "none" }} />)}
    </div>
    <div className="mt-1.5 grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item, index) => { const task = findSongMilestoneTask(tasks, item); return <button key={item.key} type="button" disabled={!task || busyTask === task.id} onClick={() => task && onToggle(task)} aria-pressed={complete[index]} aria-label={`${item.label}, ${complete[index] ? "complete" : "incomplete"}${task ? ". Click to toggle task." : ""}`} title={`${item.label} · ${complete[index] ? "Complete" : "Incomplete"}${task ? " · Click to toggle task" : ""}`} className="flex min-w-0 flex-col items-center gap-1 rounded-md px-0.5 py-1 text-center transition hover:bg-white/[.045] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] disabled:cursor-default">
        <span className={`grid h-7 w-7 place-items-center ${complete[index] ? "" : "[&>img]:opacity-60"}`} style={{ color: item.color ? `${item.color}${complete[index] ? "" : "99"}` : complete[index] ? "#FD52AF" : "rgba(255,255,255,.5)" }}><item.Icon size={19} strokeWidth={1.8}/></span>
        <span className="max-w-full break-words text-[.5rem] font-bold uppercase leading-tight sm:text-[.62rem]" style={{ color: item.color ? `${item.color}${complete[index] ? "" : "99"}` : complete[index] ? "rgba(255,255,255,.85)" : "rgba(255,255,255,.5)" }}>{item.label}</span>
      </button>; })}
    </div>
  </section>;
}

function localToday() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function displayDate(value?: string | null) {
  if (!value) return "—";
  const dateOnly = value.slice(0, 10);
  const [year, month, day] = dateOnly.split("-").map(Number);
  if (!year || !month || !day) return dateOnly;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function parseLocalDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year || new Date().getFullYear(), (month || 1) - 1, day || 1);
}

function dateValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function taskOrder() {
  return (a: Task, b: Task) => {
    const aDate = a.due_at?.slice(0, 10) || "9999-12-31";
    const bDate = b.due_at?.slice(0, 10) || "9999-12-31";
    return aDate.localeCompare(bDate) || musicVideoSortKey(a.title).localeCompare(musicVideoSortKey(b.title));
  };
}

export default function OverviewTab() {
  const router = useRouter();
  const [songs, setSongs] = useState<Song[]>([]);
  const [taskRows, setTasks] = useState<Task[]>([]);
  const tasks = useMemo(() => withCoverArtStatus(taskRows), [taskRows]);
  const [collaborationRequests, setCollaborationRequests] = useState<CollaborationRequest[]>([]);
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingSong, setSavingSong] = useState(false);
  const [showLocked, setShowLocked] = useState(false);
  const [taskSaving, setTaskSaving] = useState<string | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskModalSaving, setTaskModalSaving] = useState(false);
  const [taskModalError, setTaskModalError] = useState("");
  const [taskDraft, setTaskDraft] = useState({ title: "", description: "", due_at: "", priority: "normal", task_category: "music" as "music" | "editing" | "admin" });
  const [activeOutreach, setActiveOutreach] = useState(0);
  const [error, setError] = useState("");
  const [taskError, setTaskError] = useState("");
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [tunerOpen, setTunerOpen] = useState(false);
  const [practiceDate, setPracticeDate] = useState(localToday);
  const [practiceFinishConfirm, setPracticeFinishConfirm] = useState(false);
  const [practiceFinishSaving, setPracticeFinishSaving] = useState(false);
  const [practiceFinishError, setPracticeFinishError] = useState("");
  const [practiceCalendarOpen, setPracticeCalendarOpen] = useState(false);
  const [practiceCalendarMonth, setPracticeCalendarMonth] = useState(() => { const date = parseLocalDate(localToday()); return new Date(date.getFullYear(), date.getMonth(), 1); });
  const [practiceCalendarPosition, setPracticeCalendarPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const [practiceHistoryOpen, setPracticeHistoryOpen] = useState(false);
  const [practiceHistoryEntries, setPracticeHistoryEntries] = useState<Array<{ date: string; title: string }>>([]);
  const [practiceLocalDays, setPracticeHistoryDays] = useState<string[]>([]);
  const [practiceHistoryPeriod, setPracticeHistoryPeriod] = useState<"all" | "week" | "month">("week");
  const [practiceHistoryDay, setPracticeHistoryDay] = useState<string | null>(null);
  const [practiceHistoryView, setPracticeHistoryView] = useState<"days" | "songs">("days");
  const [focusCollapsed, setFocusCollapsed] = useState(false);
  const [taskListCollapsed, setTaskListCollapsed] = useState(false);
  const [taskWeekExpanded, setTaskWeekExpanded] = useState(false);
  // Song whose open tasks fill the list, whatever their due date. Ignored once another song is featured.
  const [songTasksFor, setSongTasksFor] = useState<string | null>(null);
  const [pendingTaskScrollId, setPendingTaskScrollId] = useState<string | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);
  const [recentlyCompletedTaskIds, setRecentlyCompletedTaskIds] = useState<Set<string>>(() => new Set());
  const [songMenuOpen, setSongMenuOpen] = useState(false);
  const songChooserRef = useRef<HTMLDivElement>(null);
  const songTitleButtonRef = useRef<HTMLButtonElement>(null);
  const practiceDateButtonRef = useRef<HTMLButtonElement>(null);
  const practiceCalendarRef = useRef<HTMLDivElement>(null);

  function openPracticeHistory() {
    try {
      const all = JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY) || "{}");
      const historyEntries: Array<{ date: string; title: string }> = [];
      const days: string[] = [];
      Object.entries(all).forEach(([date, entries]) => {
        if (!Array.isArray(entries)) return;
        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
        if (entries.length && validDate) days.push(date);
        entries.forEach((entry: { title?: unknown }) => {
          if (typeof entry?.title !== "string" || !entry.title.trim()) return;
          historyEntries.push({ date: validDate ? date : "", title: entry.title });
        });
      });
      setPracticeHistoryEntries(historyEntries);
      setPracticeHistoryDays([...new Set(days)].sort());
      setPracticeHistoryPeriod("week");
      setPracticeHistoryView("days");
      setPracticeHistoryDay(null);
    } catch { setPracticeHistoryEntries([]); setPracticeHistoryDays([]); }
    setPracticeHistoryOpen(true);
  }

  async function finishPracticeSession() {
    if (practiceFinishSaving) return;
    setPracticeFinishSaving(true);
    setPracticeFinishError("");
    try {
      let practicedTitles: string[] = [];
      try { const saved = JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY) || "{}")[practiceDate]; if (Array.isArray(saved)) practicedTitles = [...new Set(saved.map((entry: { title?: unknown }) => typeof entry?.title === "string" ? entry.title.trim() : "").filter(Boolean))] as string[]; } catch {}
      const response = await fetch("/api/admin/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          business_area: "chxndler_studio",
          title: "Practice music",
          description: practicedTitles.length ? `Completed practice session.\nSongs: ${practicedTitles.join(" | ")}` : "Completed practice session.",
          task_category: "music",
          priority: "normal",
          due_at: practiceDate,
          status: "done",
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save the practice task.");
      setTasks(rows => [...rows, result.task]);
      window.dispatchEvent(new CustomEvent("admin-task-updated", { detail: { id: result.task.id, status: "done" } }));
      playSectionClick();
      setPracticeOpen(false);
      setPracticeFinishConfirm(false);
    } catch (cause) {
      setPracticeFinishError(cause instanceof Error ? cause.message : "Unable to save the practice task.");
    } finally {
      setPracticeFinishSaving(false);
    }
  }

  useEffect(() => {
    if (!practiceCalendarOpen) { setPracticeCalendarPosition(null); return; }
    const updatePosition = () => {
      const rect = practiceDateButtonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(368, window.innerWidth - 32);
      const height = 414;
      const top = rect.bottom + height + 12 <= window.innerHeight ? rect.bottom + 8 : Math.max(16, rect.top - height - 8);
      const left = Math.min(Math.max(16, rect.left), window.innerWidth - width - 16);
      setPracticeCalendarPosition({ top, left, width });
    };
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!practiceDateButtonRef.current?.contains(target) && !practiceCalendarRef.current?.contains(target)) setPracticeCalendarOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setPracticeCalendarOpen(false); };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [practiceCalendarOpen]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/song-tracker", { cache: "no-store" }).then(async response => response.ok ? response.json() : Promise.reject(new Error("Songs unavailable"))),
      fetch("/api/admin/tasks", { cache: "no-store" }).then(async response => response.ok ? response.json() : Promise.reject(new Error("Tasks unavailable"))),
      fetch("/api/admin/collaboration-requests", { cache: "no-store" }).then(async response => response.ok ? response.json() : { requests: [] }),
      fetch("/api/admin/outreach-workspace", { cache: "no-store" }).then(async response => response.ok ? response.json() : { records: [] }),
      fetch("/api/admin/sync-workspace", { cache: "no-store" }).then(async response => response.ok ? response.json() : { opportunities: [] }),
      fetch("/api/admin/featured-song", { cache: "no-store" }).then(async response => response.ok ? response.json() : Promise.reject(new Error("Featured song preference unavailable"))),
    ]).then(([songData, taskData, collabData, outreachData, syncData, featuredData]) => {
      if (!active) return;
      setSongs(songData.songs || []);
      setTasks(taskData.tasks || []);
      setCollaborationRequests((collabData.requests || []).filter((request: CollaborationRequest) => request.status === "new"));
      const pitchCount = (outreachData.records || []).filter((row: OutreachRecord) => activePitchStatuses.has(row.status || "")).length;
      const syncCount = (syncData.opportunities || []).filter((row: SyncRecord) => !!row.status && !terminalSyncStatuses.has(row.status)).length;
      setActiveOutreach(pitchCount + syncCount);
      setSelectedSongId(typeof featuredData.songId === "string" ? featuredData.songId : null);
      setError("");
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load the music workspace."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!practiceOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") { playSectionClick(); setPracticeOpen(false); } };
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("keydown", closeOnEscape); setTunerOpen(false); };
  }, [practiceOpen]);

  useEffect(() => {
    if (!songMenuOpen) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !songChooserRef.current?.contains(event.target) && !songTitleButtonRef.current?.contains(event.target)) setSongMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setSongMenuOpen(false); };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOnOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [songMenuOpen]);

  useEffect(() => {
    const handleProgressUpdate = (event: Event) => {
      const updated = (event as CustomEvent<Partial<Song> & { id?: string }>).detail;
      if (!updated?.id) return;
      setSongs(rows => rows.map(song => song.id === updated.id ? { ...song, ...updated } : song));
    };
    window.addEventListener("song-production-updated", handleProgressUpdate);
    return () => window.removeEventListener("song-production-updated", handleProgressUpdate);
  }, []);

  useEffect(() => {
    const handleTaskUpdate = (event: Event) => {
      const updated = (event as CustomEvent<{ id?: string; status?: string }>).detail;
      if (!updated?.id || !updated.status) return;
      setTasks(rows => rows.map(task => task.id === updated.id ? { ...task, status: updated.status! } : task));
    };
    window.addEventListener("admin-task-updated", handleTaskUpdate);
    return () => window.removeEventListener("admin-task-updated", handleTaskUpdate);
  }, []);

  const today = localToday();
  // A locked task is put aside: it stays open on its song but leaves every list on this tab.
  const isLocked = (task: Task) => task.status === "blocked";
  const actionableTasks = useMemo(() => tasks
    .filter(task => task.status !== "done" && task.status !== "blocked" && !generatedProfileTask(task.title) && !isCoverArtSection(task))
    .sort(taskOrder()), [tasks]);
  const featuredSong = songs.find(song => song.id === selectedSongId) || null;
  const taskBelongsToSong = (task: Task, songId: string) => task.song_id === songId || task.song?.id === songId || task.content?.song_id === songId;
  const focusSongTasks = featuredSong ? tasks.filter(task => taskBelongsToSong(task, featuredSong.id)) : [];
  const openFocusTaskCount = focusSongTasks.filter(task => task.status !== "done" && !isLocked(task) && !generatedProfileTask(task.title) && !isCoverArtSection(task)).length;
  const belongsInFocus = (task: Task) => featuredSong ? taskBelongsToSong(task, featuredSong.id) : !task.song_id;
  const weekEnd = (() => { const date = parseLocalDate(today); date.setDate(date.getDate() + 7); return dateValue(date); })();
  const visibleTask = (task: Task) => !isLocked(task) && !generatedProfileTask(task.title) && !isCoverArtSection(task) && (task.status !== "done" || recentlyCompletedTaskIds.has(task.id));
  const dueBy = (task: Task, limit: string) => !!task.due_at && task.due_at.slice(0, 10) <= limit;
  const todayTasks = tasks.filter(task => visibleTask(task) && dueBy(task, today)).sort(taskOrder());
  const upcomingWeekTasks = tasks.filter(task => visibleTask(task) && dueBy(task, weekEnd) && !dueBy(task, today)).sort(taskOrder());
  const showingSongTasks = !!featuredSong && songTasksFor === featuredSong.id;
  const unlockedFocusTasks = showingSongTasks ? focusSongTasks.filter(visibleTask).sort(taskOrder())
    : taskWeekExpanded ? [...todayTasks, ...upcomingWeekTasks] : todayTasks;
  const lockedTasks = (showingSongTasks ? focusSongTasks : tasks).filter(isLocked).sort(taskOrder());
  const viewingLocked = showLocked && lockedTasks.length > 0;
  const focusTasks = viewingLocked ? lockedTasks : unlockedFocusTasks;
  const showFocusSongTasks = () => {
    if (!featuredSong) return;
    playSectionClick();
    setSongTasksFor(featuredSong.id);
    setShowLocked(false);
    setTaskListCollapsed(false);
    window.requestAnimationFrame(() => document.getElementById("up-next-section")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
  };
  const nextFocusTask = actionableTasks.find(belongsInFocus) || null;

  useEffect(() => {
    if (!pendingTaskScrollId || taskListCollapsed) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`focus-task-${pendingTaskScrollId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedTaskId(pendingTaskScrollId);
      setPendingTaskScrollId(null);
      window.setTimeout(() => setHighlightedTaskId(current => current === pendingTaskScrollId ? null : current), 1800);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pendingTaskScrollId, taskListCollapsed]);
  const openCollaborationRequests = showingSongTasks ? [] : collaborationRequests;
  const focusCollaborationRequests = viewingLocked ? [] : openCollaborationRequests;
  // Counts the rows below that still need doing, so the number always matches the list.
  const openListCount = unlockedFocusTasks.filter(task => task.status !== "done").length + openCollaborationRequests.length;
  const milestoneCount = featuredSong ? trackedProductionMilestones(featuredSong) : null;
  const [todayNY, setTodayNY] = useState(() => getNYDateString());
  useEffect(() => {
    const timer = window.setInterval(() => setTodayNY(getNYDateString()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const daysUntilRelease = useMemo(() => {
    const releaseDate = featuredSong?.release_date?.slice(0, 10);
    if (!releaseDate) return null;
    const [releaseYear, releaseMonth, releaseDay] = releaseDate.split("-").map(Number);
    const [todayYear, todayMonth, todayDay] = todayNY.split("-").map(Number);
    if (![releaseYear, releaseMonth, releaseDay, todayYear, todayMonth, todayDay].every(Number.isFinite)) return null;
    const releaseUtc = Date.UTC(releaseYear, releaseMonth - 1, releaseDay);
    const todayUtc = Date.UTC(todayYear, todayMonth - 1, todayDay);
    return Math.max(0, Math.ceil((releaseUtc - todayUtc) / 86_400_000));
  }, [featuredSong?.release_date, todayNY]);

  async function chooseSong(songId: string) {
    setSavingSong(true); setError("");
    const response = await fetch("/api/admin/featured-song", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: songId || null }) });
    const data = await response.json(); setSavingSong(false);
    if (!response.ok) { setError(data.error || "Unable to save the featured song."); return; }
    setSelectedSongId(data.songId);
  }

  async function updateTaskStatus(task: Task, status: "done" | "todo" | "blocked") {
    setTaskSaving(task.id); setTaskError("");
    const response = await fetch("/api/admin/tasks", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: task.id, status }) });
    const data = await response.json(); setTaskSaving(null);
    if (!response.ok) { setTaskError(data.error || "Unable to update this task."); return; }
    setTasks(rows => rows.map(row => row.id === task.id ? { ...row, status } : row));
    setRecentlyCompletedTaskIds(ids => {
      const next = new Set(ids);
      if (status === "done") next.add(task.id);
      else next.delete(task.id);
      return next;
    });
    if (status === "done" && task.status !== "done") { try { sfx.play("coin-ding", 0.8); } catch {} }
    window.dispatchEvent(new CustomEvent("admin-task-updated", { detail: { id: task.id, status } }));
    for (const linked of data.linkedTasks || []) window.dispatchEvent(new CustomEvent("admin-task-updated", { detail: linked }));
  }

  async function completeTask(task: Task) { await updateTaskStatus(task, "done"); }

  async function reviewCollaborationRequest(request: CollaborationRequest) {
    const savingId = `collab-${request.id}`;
    setTaskSaving(savingId); setTaskError("");
    try {
      const response = await fetch("/api/admin/collaboration-requests", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: request.id, status: "reviewing" }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update the collaboration request.");
      setCollaborationRequests(rows => rows.filter(row => row.id !== request.id));
    } catch (cause) {
      setTaskError(cause instanceof Error ? cause.message : "Unable to update the collaboration request.");
    } finally { setTaskSaving(null); }
  }

  async function updateTaskDate(task: Task, dueAt: string) {
    setTaskSaving(task.id); setTaskError("");
    const response = await fetch("/api/admin/tasks", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: task.id, due_at: dueAt || null }) });
    const data = await response.json(); setTaskSaving(null);
    if (!response.ok) { setTaskError(data.error || "Unable to update this task date."); return; }
    const linkedDueDates: Record<string, string | null> = data.linkedDueDates || {};
    setTasks(rows => rows.map(row => {
      if (row.id in linkedDueDates) return { ...row, due_at: linkedDueDates[row.id] };
      return row.id === task.id ? { ...row, due_at: dueAt || null } : row;
    }));
    window.dispatchEvent(new CustomEvent("admin-task-updated", { detail: { id: task.id, due_at: dueAt || null } }));
  }

  async function createFocusTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTaskModalSaving(true); setTaskModalError("");
    try {
      const response = await fetch("/api/admin/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ business_area: featuredSong ? (featuredSong.is_released ? "chxndler" : "unreleased_song") : "chxndler_studio", song_id: featuredSong?.id ?? null, ...taskDraft }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to create task.");
      setTasks(rows => [...rows, { ...result.task, song: featuredSong || null }]);
      window.dispatchEvent(new CustomEvent("admin-task-updated", { detail: { id: result.task.id, status: result.task.status || "todo" } }));
      setTaskDraft({ title: "", description: "", due_at: "", priority: "normal", task_category: "music" });
      setTaskModalOpen(false);
    } catch (cause) {
      setTaskModalError(cause instanceof Error ? cause.message : "Unable to create task.");
    } finally { setTaskModalSaving(false); }
  }

  const calendarYear = practiceCalendarMonth.getFullYear();
  const calendarMonthIndex = practiceCalendarMonth.getMonth();
  const calendarMonthStart = new Date(calendarYear, calendarMonthIndex, 1);
  const calendarGridStart = new Date(calendarYear, calendarMonthIndex, 1 - calendarMonthStart.getDay());
  const calendarDays = Array.from({ length: 42 }, (_, index) => new Date(calendarGridStart.getFullYear(), calendarGridStart.getMonth(), calendarGridStart.getDate() + index));
  const calendarMonthLabel = practiceCalendarMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const practiceDateLabel = (() => { const date = parseLocalDate(practiceDate); return `${date.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase()}, ${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`; })();
  const historyToday = parseLocalDate(localToday());
  const historyWeekStart = new Date(historyToday.getFullYear(), historyToday.getMonth(), historyToday.getDate() - ((historyToday.getDay() + 6) % 7));
  const historyMonthStart = new Date(historyToday.getFullYear(), historyToday.getMonth(), 1);
  const practiceTasks = taskRows.filter(task => task.status === "done" && task.title.trim().toLowerCase() === "practice music" && task.due_at && /^\d{4}-\d{2}-\d{2}/.test(task.due_at));
  const practiceTaskDays = practiceTasks.map(task => task.due_at!.slice(0, 10));
  const localEntryDays = new Set(practiceHistoryEntries.map(entry => entry.date).filter(Boolean));
  const practiceTaskEntries = [...new Map(practiceTasks.flatMap(task => { const date = task.due_at!.slice(0, 10); if (localEntryDays.has(date)) return []; const line = (task.description || "").split("\n").find(text => text.startsWith("Songs: ")); return (line ? line.slice(7).split(" | ").map(title => title.trim()).filter(Boolean) : []).map(title => [`${date}|${title}`, { date, title }] as const); })).values()];
  const allHistoryEntries = [...practiceHistoryEntries, ...practiceTaskEntries];
  const practiceHistoryDays = [...new Set([...practiceLocalDays, ...practiceTaskDays])].sort();
  const historyWeekDates = practiceHistoryDays.filter(value => { const date = parseLocalDate(value); return date >= historyWeekStart && date <= historyToday; });
  const historyMonthDates = practiceHistoryDays.filter(value => { const date = parseLocalDate(value); return date >= historyMonthStart && date <= historyToday; });
  const historyPeriodColor = practiceHistoryPeriod === "all" ? "#FD52AF" : practiceHistoryPeriod === "week" ? "#38B6FF" : "#F2B84B";
  const historyPeriodLabel = practiceHistoryPeriod === "all" ? "All time" : practiceHistoryPeriod === "week" ? "This week" : "This month";
  const historyPeriodStart = practiceHistoryPeriod === "week" ? historyWeekStart : practiceHistoryPeriod === "month" ? historyMonthStart : null;
  const historyPeriodDates = [...(practiceHistoryPeriod === "all" ? practiceHistoryDays : practiceHistoryPeriod === "week" ? historyWeekDates : historyMonthDates)].sort().reverse();
  const historySongsByDate = allHistoryEntries.reduce<Record<string, string[]>>((byDate, entry) => { if (entry.date) (byDate[entry.date] ||= []).push(entry.title); return byDate; }, {});
  // Different songs practiced since a date, or ever. A song practiced on three days counts once.
  const songsPracticedSince = (start: Date | null) => new Set(allHistoryEntries.filter(entry => { if (!start) return true; if (!entry.date) return false; const date = parseLocalDate(entry.date); return date >= start && date <= historyToday; }).map(entry => entry.title)).size;
  const historyShowsSongs = practiceHistoryView === "songs";
  const practiceHistory = (() => {
    const counts = new Map<string, number>();
    allHistoryEntries.forEach(entry => {
      if (practiceHistoryDay) { if (entry.date !== practiceHistoryDay) return; }
      else if (historyPeriodStart) { if (!entry.date) return; const date = parseLocalDate(entry.date); if (date < historyPeriodStart || date > historyToday) return; }
      counts.set(entry.title, (counts.get(entry.title) || 0) + 1);
    });
    return [...counts].map(([title, count]) => ({ title, count })).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
  })();

  const chooser = <div ref={songChooserRef} className="relative">
    <button type="button" aria-label={focusCollapsed ? "Expand focus" : "Collapse focus"} title={focusCollapsed ? "Expand" : "Collapse"} aria-expanded={!focusCollapsed} aria-controls="focus-section-content" onClick={() => { playSectionClick(); setSongMenuOpen(false); setFocusCollapsed(value => !value); }} className="inline-flex h-10 w-10 items-center justify-center text-[#38B6FF] transition hover:text-white">
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={`h-4 w-4 transition-transform ${focusCollapsed ? "-rotate-90" : ""}`}><path strokeLinecap="round" strokeLinejoin="round" d="m5 7 5 5 5-5"/></svg>
    </button>
    {songMenuOpen && <div role="listbox" aria-label="Choose a featured song" className="absolute right-0 top-full z-50 mt-2 max-h-[min(70vh,30rem)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-[#FD52AF]/25 bg-[#111116] p-1.5 shadow-[0_18px_60px_rgba(0,0,0,.7)] ring-1 ring-black/50">
      <p className="px-3 pb-1.5 pt-2 text-[.6rem] font-bold uppercase tracking-[.16em] text-white/35">Featured song</p>
      {selectedSongId && <button type="button" role="option" aria-selected={false} onClick={() => { setSongMenuOpen(false); void chooseSong(""); }} className="mb-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-white/55 transition hover:bg-[#FD52AF]/10 hover:text-[#ff8bc4]"><span className="grid h-5 w-5 place-items-center rounded-full border border-white/15 text-[.65rem]">×</span>Clear featured song</button>}
      {songs.map(song => { const color = songColor(song.title); const selected = song.id === selectedSongId; return <button key={song.id} type="button" role="option" aria-selected={selected} onClick={() => { setSongMenuOpen(false); if (!selected) void chooseSong(song.id); }} className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition ${selected ? "border-white/10 bg-white/[.07]" : "border-transparent hover:bg-white/[.055]"}`}><span className="h-2.5 w-2.5 shrink-0 rounded-full shadow-[0_0_12px_currentColor]" style={{ color, backgroundColor: color }}/><span className="min-w-0 flex-1 truncate text-xs font-bold" style={{ color }}>{song.title}</span>{selected && <span className="text-[.6rem] font-semibold uppercase tracking-wider text-white/35">Selected</span>}</button>; })}
    </div>}
  </div>;

  return <div className="space-y-4 sm:space-y-5">
    {practiceOpen && typeof document !== "undefined" && createPortal(<div className="fixed inset-0 z-[900] flex items-start justify-center overflow-y-auto bg-black/80 px-3 pb-4 pt-20 backdrop-blur-sm sm:px-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) { playSectionClick(); setPracticeOpen(false); } }}>
      <section role="dialog" aria-modal="true" aria-label="Practice session" className="flex h-[calc(100dvh-7rem)] max-h-[calc(100dvh-7rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d11] shadow-2xl">
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-1 border-b border-white/10 px-4 py-3 sm:gap-3 sm:px-6">
          <button type="button" onClick={() => { playSectionClick(); setPracticeOpen(false); setPracticeFinishConfirm(false); setPracticeCalendarOpen(false); }} aria-label="Back" className="justify-self-start whitespace-nowrap rounded-lg border border-white/10 px-3 py-2 text-sm font-bold text-white/70 transition hover:border-[#FD52AF]/50 hover:text-white">←<span className="hidden sm:inline"> Back</span></button>
          <div className="flex items-center gap-1 sm:gap-2">
            <button ref={practiceDateButtonRef} type="button" aria-label={`Choose practice date, ${practiceDateLabel}`} aria-expanded={practiceCalendarOpen} onClick={() => { const date = parseLocalDate(practiceDate); setPracticeCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1)); setPracticeCalendarOpen(open => !open); }} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-1 py-2 text-sm font-black text-[#ff66b4] sm:px-3 sm:text-base transition hover:bg-[#FD52AF]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF]">{practiceDateLabel}<ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform ${practiceCalendarOpen ? "rotate-180" : ""}`}/></button>
            <button type="button" aria-label="View previous practice sessions" title="Previous sessions" onClick={openPracticeHistory} className={`${practiceFinishConfirm ? "hidden sm:grid" : "grid"} h-10 w-10 place-items-center rounded-lg border border-white/10 text-[#ff9dcd] transition hover:border-[#FD52AF]/45 hover:bg-[#FD52AF]/10`}><BookOpen size={19}/></button>
          </div>
          {practiceFinishConfirm ? <div className="flex items-center gap-2 justify-self-end"><span className="hidden text-sm font-semibold text-white/75 sm:inline">Are you sure?</span><button type="button" disabled={practiceFinishSaving} onClick={() => { setPracticeFinishConfirm(false); setPracticeFinishError(""); }} className="rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-white/65 disabled:opacity-50">Cancel</button><button type="button" disabled={practiceFinishSaving} onClick={finishPracticeSession} aria-label={practiceFinishSaving ? "Saving practice session" : "Confirm finish"} title={practiceFinishSaving ? "Saving…" : "Finish"} className="grid h-10 w-10 place-items-center rounded-full border border-[#4ADE80]/60 text-[#4ADE80] shadow-[0_0_12px_rgba(74,222,128,.25)] transition hover:bg-[#4ADE80]/10 disabled:opacity-50"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6"/></svg></button></div> : <div className="flex items-center gap-1 justify-self-end sm:gap-2"><button type="button" aria-label={tunerOpen ? "Close tuner" : "Open tuner"} title="Tuner" aria-expanded={tunerOpen} onClick={() => { playSectionClick(); setTunerOpen(open => !open); }} className={`grid h-10 w-10 place-items-center rounded-full border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] ${tunerOpen ? "border-[#ff66b4] bg-[#ff66b4]/20 text-white shadow-[0_0_12px_rgba(255,102,180,.35)]" : "border-[#ff66b4]/50 text-[#ff9dcd] hover:bg-[#ff66b4]/10"}`}><Gauge aria-hidden="true" size={20}/></button><button type="button" onClick={() => { setPracticeFinishError(""); setPracticeFinishConfirm(true); }} aria-label="Finish practice session" title="Finish" className="grid h-10 w-10 place-items-center rounded-full border border-[#4ADE80]/60 text-[#4ADE80] shadow-[0_0_12px_rgba(74,222,128,.25)] transition hover:bg-[#4ADE80]/10"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6"/></svg></button></div>}
        </header>
        {practiceFinishError && <p role="alert" className="shrink-0 border-b border-red-400/20 bg-red-400/[.07] px-4 py-2 text-sm text-red-200 sm:px-6">{practiceFinishError}</p>}
        {practiceCalendarOpen && practiceCalendarPosition && createPortal(<div ref={practiceCalendarRef} role="dialog" aria-label="Choose practice date" style={{ position: "fixed", top: practiceCalendarPosition.top, left: practiceCalendarPosition.left, width: practiceCalendarPosition.width }} className="z-[1300] rounded-2xl border border-[#FD52AF]/35 bg-[#111116] p-4 shadow-[0_20px_70px_rgba(0,0,0,.8)]">
          <div className="mb-3 flex items-center justify-between"><button type="button" aria-label="Previous month" onClick={() => setPracticeCalendarMonth(new Date(calendarYear, calendarMonthIndex - 1, 1))} className="grid h-10 w-10 place-items-center rounded-lg border border-white/10 text-xl text-[#ff9dcd] hover:bg-white/[.06]">‹</button><h2 className="text-lg font-black text-white">{calendarMonthLabel}</h2><button type="button" aria-label="Next month" onClick={() => setPracticeCalendarMonth(new Date(calendarYear, calendarMonthIndex + 1, 1))} className="grid h-10 w-10 place-items-center rounded-lg border border-white/10 text-xl text-[#ff9dcd] hover:bg-white/[.06]">›</button></div>
          <div className="mb-1 grid grid-cols-7 text-center text-xs font-bold uppercase tracking-wide text-white/40">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(day => <span key={day} className="py-2">{day}</span>)}</div>
          <div className="grid grid-cols-7 gap-1">{calendarDays.map(day => {
            const value = dateValue(day), isSelected = value === practiceDate, isToday = value === localToday(), inMonth = day.getMonth() === calendarMonthIndex;
            return <button key={value} type="button" aria-pressed={isSelected} onClick={() => { setPracticeDate(value); setPracticeCalendarOpen(false); }} className={`h-10 rounded-lg text-sm font-semibold transition ${isSelected ? "bg-[#FD52AF] text-black shadow-[0_0_12px_rgba(253,82,175,.35)]" : isToday ? "border border-[#38B6FF]/60 bg-[#38B6FF]/10 text-[#76d8ff]" : inMonth ? "text-white/85 hover:bg-white/[.08]" : "text-white/25 hover:bg-white/[.05]"}`}>{day.getDate()}</button>;
          })}</div>
        </div>, document.body)}
        {tunerOpen && <div className="max-h-[60%] shrink-0 overflow-y-auto border-b border-white/10"><GuitarTuner/></div>}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"><PracticeTab date={practiceDate}/></div>
        {practiceHistoryOpen && <div className="fixed inset-0 z-[1250] grid place-items-center bg-black/65 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setPracticeHistoryOpen(false); }}><section role="dialog" aria-modal="true" aria-label="Practice history" className="max-h-[85dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#FD52AF]/30 bg-[#111116] p-5 shadow-2xl sm:p-6">
          <div className="mb-5 flex items-center gap-2"><button type="button" onClick={() => setPracticeHistoryOpen(false)} aria-label="Close history" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xl text-white/55 hover:bg-white/10">×</button><h2 className="flex min-w-0 flex-1 items-center justify-center gap-2 text-center text-lg font-bold uppercase tracking-wide text-white"><BookOpen size={20} className="shrink-0 text-[#ff9dcd]"/>Practice history</h2><span aria-hidden="true" className="h-8 w-8 shrink-0" /></div>
          <div role="group" aria-label="Show days or songs" className="mx-auto mb-4 flex w-full max-w-xs rounded-xl bg-white/[.05] p-1">{(["days", "songs"] as const).map(view => <button key={view} type="button" aria-pressed={practiceHistoryView === view} onClick={() => { setPracticeHistoryView(view); setPracticeHistoryDay(null); }} className={`min-h-10 flex-1 rounded-lg text-sm font-bold capitalize transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] ${practiceHistoryView === view ? "bg-[#FD52AF] text-black" : "text-white/55 hover:text-white"}`}>{view}</button>)}</div>
          <div className="mx-auto mb-5 grid w-full max-w-xl grid-cols-3 gap-2 sm:gap-3" role="group" aria-label="Practice progress period">
            {[{ id: "all" as const, label: historyShowsSongs ? "Total songs" : "Total days", count: historyShowsSongs ? songsPracticedSince(null) : practiceHistoryDays.length, goal: null, color: "#FD52AF" }, { id: "week" as const, label: "This week", count: historyShowsSongs ? songsPracticedSince(historyWeekStart) : historyWeekDates.length, goal: historyShowsSongs ? null : 7, color: "#38B6FF" }, { id: "month" as const, label: "This month", count: historyShowsSongs ? songsPracticedSince(historyMonthStart) : historyMonthDates.length, goal: historyShowsSongs ? null : 30, color: "#F2B84B" }].map(period => { const selected = practiceHistoryPeriod === period.id; return <button key={period.id} type="button" aria-pressed={selected} onClick={() => { setPracticeHistoryPeriod(period.id); setPracticeHistoryDay(null); }} className={`flex min-w-0 flex-col items-center justify-center rounded-2xl border px-2 py-3 text-center transition sm:p-4 ${selected ? "" : "opacity-70 hover:opacity-100"}`} style={{ borderColor: selected ? `${period.color}b3` : `${period.color}33`, backgroundColor: `${period.color}12`, boxShadow: selected ? `0 0 18px ${period.color}33` : undefined }}><span className="block text-[.6rem] font-bold uppercase tracking-[.14em] sm:text-[.65rem]" style={{ color: period.color }}>{period.label}</span><span className="mt-1.5 block text-2xl font-black tabular-nums text-white sm:text-3xl">{period.count}{period.goal !== null && <span className="text-sm text-white/40">/{period.goal}</span>}</span></button>; })}
          </div>
          <PracticeTimeline key={`${practiceHistoryView}-${practiceHistoryPeriod}`} view={practiceHistoryView} period={practiceHistoryPeriod} days={practiceHistoryDays} entries={allHistoryEntries} today={localToday()} color={historyPeriodColor} selectedDay={practiceHistoryDay} onSelectDay={setPracticeHistoryDay}/>
          {!historyShowsSongs && <><h3 className="mb-3 text-xs font-bold uppercase tracking-[.16em] text-white/45">Days practiced</h3>
          {historyPeriodDates.length ? <ul className="mb-6 space-y-2">{historyPeriodDates.map(day => { const date = parseLocalDate(day); const songs = historySongsByDate[day] || []; const daySelected = practiceHistoryDay === day; return <li key={day}><button type="button" aria-pressed={daySelected} onClick={() => setPracticeHistoryDay(current => current === day ? null : day)} className="w-full rounded-xl border px-4 py-3 text-left transition hover:bg-white/[.06]" style={{ borderColor: daySelected ? `${historyPeriodColor}b3` : `${historyPeriodColor}40`, backgroundColor: daySelected ? `${historyPeriodColor}14` : "rgba(255,255,255,.03)", boxShadow: daySelected ? `0 0 16px ${historyPeriodColor}33` : undefined }}><span className="flex items-baseline justify-between gap-3"><span className="text-sm font-black" style={{ color: historyPeriodColor }}>{date.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase()}, {date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: date.getFullYear() === historyToday.getFullYear() ? undefined : "numeric" })}</span><span className="shrink-0 text-xs font-semibold text-white/40">{songs.length ? `${songs.length} ${songs.length === 1 ? "song" : "songs"}` : "Session finished"}</span></span></button></li>; })}</ul> : <p className="mb-6 rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-white/45">No practice days {historyPeriodLabel.toLowerCase()} yet.</p>}</>}
          {/* In the Days view, songs appear once a day is picked. */}
          {(historyShowsSongs || practiceHistoryDay) && <><h3 className="mb-3 flex items-center justify-between gap-3 text-xs font-bold uppercase tracking-[.16em] text-white/45"><span>Songs practiced{practiceHistoryDay ? ` · ${parseLocalDate(practiceHistoryDay).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}` : ` · ${historyPeriodLabel}`}</span>{practiceHistoryDay && <button type="button" onClick={() => setPracticeHistoryDay(null)} className="rounded-md px-2 py-1 text-[.6rem] tracking-[.12em] text-white/55 hover:bg-white/10 hover:text-white">Clear</button>}</h3>
          {practiceHistory.length ? <div role="img" aria-label={`Bar chart of practice totals for ${practiceHistory.length} songs`} className="space-y-3">{practiceHistory.map((song, index) => { const colors = ["#ff52ad", "#38bdf8", "#facc15", "#a78bfa", "#4ade80", "#fb923c", "#2dd4bf", "#f472b6", "#818cf8", "#f87171"]; const color = colors[index % colors.length]; const maxCount = practiceHistory[0]?.count || 1; const width = Math.max(34, song.count / maxCount * 100); return <div key={song.title} className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-3"><div className="h-11 overflow-hidden rounded-lg bg-white/[.05]"><div className="flex h-full min-w-0 items-center overflow-hidden rounded-lg px-3 text-sm font-bold text-white transition-[width]" title={song.title} style={{ width: `${width}%`, backgroundColor: color, boxShadow: `0 0 14px ${color}55` }}><span className="truncate">{song.title}</span></div></div><span className="text-right text-base font-black tabular-nums" style={{ color }}>{song.count}</span></div>; })}</div> : <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-white/45">{practiceHistoryDay ? "No songs were logged for this day on this device." : allHistoryEntries.length ? `No songs practiced ${historyPeriodLabel.toLowerCase()} yet.` : "No practice sessions recorded yet."}</p>}</>}
        </section></div>}
      </section>
    </div>, document.body)}

    <section aria-labelledby="currently-working-title" className="relative z-30 overflow-visible rounded-2xl border border-[#38B6FF]/35 bg-[#101014]/70 shadow-[0_0_24px_rgba(56,182,255,.09),0_20px_65px_rgba(0,0,0,.25)]">
      <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-[#38B6FF]/[.07] blur-3xl" />
      {featuredSong?.sky_video_url?.trim() && <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl">
        {parseYouTubeId(featuredSong.sky_video_url) ? <SkyVideoBackground url={featuredSong.sky_video_url} still /> : <video src={`${featuredSong.sky_video_url.trim().split("#")[0]}#t=0.001`} preload="metadata" muted playsInline className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-black/30" />
      </div>}
      <div className="relative flex items-center justify-between gap-3 border-b border-white/[.06] px-4 py-3.5 sm:px-6" onClick={event => { if ((event.target as HTMLElement).closest("button")) return; playSectionClick(); setFocusCollapsed(value => !value); }}><span aria-hidden="true" className="h-10 w-10 shrink-0" /><div className="flex min-w-0 flex-1 justify-center text-[#38B6FF]"><button ref={songTitleButtonRef} type="button" id="currently-working-title" title="Change featured song" aria-haspopup="listbox" aria-expanded={songMenuOpen} disabled={savingSong || loading || !songs.length} onClick={() => setSongMenuOpen(open => !open)} className="min-w-0 whitespace-normal break-words text-center text-2xl font-black leading-tight transition hover:text-white disabled:cursor-default sm:text-3xl lg:text-4xl">{featuredSong?.title || "YOUR FOCUS"}</button></div><div className="shrink-0">{chooser}</div></div>
      {!focusCollapsed && <div id="focus-section-content">{loading ? <div className="relative grid min-h-48 place-items-center p-8 text-sm text-white/40">Loading your workspace…</div> : featuredSong ? <div className="relative grid gap-5 p-4 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-start sm:gap-7 sm:p-6 lg:grid-cols-[180px_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-3">
        <Link href={`/admin/songs/${featuredSong.id}`} aria-label={`Open ${featuredSong.title} artwork and workspace`} className="group relative mx-auto block h-40 w-40 sm:h-40 sm:w-40 lg:h-44 lg:w-44">
          <span className="absolute -inset-5 rounded-full bg-[#FD52AF]/20 blur-2xl transition duration-500 group-hover:bg-[#FD52AF]/30" />
          <span className="relative block h-full w-full overflow-hidden rounded-2xl border border-white/[.11] bg-gradient-to-br from-[#291321] to-[#101014] shadow-[0_16px_45px_rgba(0,0,0,.4)]"><span className="absolute inset-0 grid place-items-center text-[.62rem] font-black tracking-[.16em] text-[#FD52AF]/60">CHXNDLER</span><img src={songCoverPath(featuredSong.slug, featuredSong.title)} alt={`${featuredSong.title} cover art`} onError={event => { event.currentTarget.style.display = "none"; }} className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.035]" /></span>
        </Link>
        {featuredSong.release_date && <div className="flex flex-col items-center text-center"><strong className="text-base font-black leading-none tabular-nums text-[#7DD3FF] [text-shadow:0_0_3px_rgba(56,182,255,1),0_0_12px_rgba(56,182,255,.95),0_0_28px_rgba(56,182,255,.75),0_2px_6px_rgba(0,0,0,.9)] sm:text-lg">{(() => { const [year, month, day] = featuredSong.release_date!.slice(0, 10).split("-"); return `${month}/${day}/${year}`; })()}</strong><span className="mt-1 text-[.65rem] font-black uppercase tracking-[.12em] text-[#7DD3FF] [text-shadow:0_0_3px_rgba(56,182,255,1),0_0_12px_rgba(56,182,255,.95),0_0_28px_rgba(56,182,255,.75),0_2px_6px_rgba(0,0,0,.9)]">Release day</span></div>}
        </div>
        <div className="min-w-0 text-center sm:text-left">
          <div className="mt-2 grid grid-cols-2 items-start gap-x-3 sm:gap-x-8">
            <div className="flex min-w-0 flex-col items-center text-center">
              <strong className="text-5xl font-black leading-none tabular-nums text-[#FBF96B] [text-shadow:0_0_3px_rgba(242,239,29,1),0_0_12px_rgba(242,239,29,.95),0_0_28px_rgba(242,239,29,.75),0_2px_6px_rgba(0,0,0,.9)] sm:text-6xl lg:text-7xl">{daysUntilRelease ?? "—"}</strong>
              <span className="mt-2 text-sm font-black uppercase leading-tight tracking-[.08em] text-[#FBF96B] [text-shadow:0_0_3px_rgba(242,239,29,1),0_0_12px_rgba(242,239,29,.95),0_0_28px_rgba(242,239,29,.75),0_2px_6px_rgba(0,0,0,.9)] sm:text-lg">Days until release</span>
            </div>
            <button type="button" onClick={showFocusSongTasks} aria-label={`Show ${openFocusTaskCount} open tasks for ${featuredSong.title}`} className="flex min-w-0 flex-col items-center rounded-xl text-center transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FD52AF]">
              <strong className="text-5xl font-black leading-none tabular-nums text-[#FF8CCB] [text-shadow:0_0_3px_rgba(253,82,175,1),0_0_12px_rgba(253,82,175,.95),0_0_28px_rgba(253,82,175,.75),0_2px_6px_rgba(0,0,0,.9)] sm:text-6xl lg:text-7xl">{openFocusTaskCount.toLocaleString()}</strong>
              <span className="mt-2 text-sm font-black uppercase leading-tight tracking-[.08em] text-[#FF8CCB] [text-shadow:0_0_3px_rgba(253,82,175,1),0_0_12px_rgba(253,82,175,.95),0_0_28px_rgba(253,82,175,.75),0_2px_6px_rgba(0,0,0,.9)] sm:text-lg">Open tasks</span>
            </button>
          </div>
          {nextFocusTask && <div className="mt-4 py-3 text-left"><p className="text-lg font-black uppercase tracking-[.14em] sm:text-xl text-[#38B6FF]">Next task</p><div className="mt-2 flex min-w-0 items-center gap-2.5"><TaskCategoryIcon category={nextFocusTask.task_category} title={nextFocusTask.title}/><button type="button" onClick={() => { playSectionClick(); setPendingTaskScrollId(nextFocusTask.id); setTaskListCollapsed(false); if (!todayTasks.some(task => task.id === nextFocusTask.id)) setTaskWeekExpanded(true); }} style={{ color: taskTitleColor(nextFocusTask.task_category, nextFocusTask.title) }} className="min-w-0 whitespace-normal break-words text-left text-lg font-bold leading-snug sm:text-2xl transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38B6FF]">{displayTaskTitle(nextFocusTask.title)}</button></div></div>}
        </div>
        {milestoneCount !== null && <div className="col-span-full grid w-full gap-2.5"><MilestoneRibbon title="Music Production" items={productionMilestones} song={featuredSong} tasks={focusSongTasks} busyTask={taskSaving} onToggle={task => void updateTaskStatus(task, task.status === "done" ? "todo" : "done")}/><MilestoneRibbon title="Release Assets" items={releaseAssetMilestones} song={featuredSong} tasks={focusSongTasks} busyTask={taskSaving} onToggle={task => void updateTaskStatus(task, task.status === "done" ? "todo" : "done")}/></div>}
      </div> : <div className="relative flex flex-col items-center px-5 py-9 text-center sm:py-11"><div className="grid h-12 w-12 place-items-center rounded-2xl border border-[#FD52AF]/20 bg-[#FD52AF]/[.06] text-xl text-[#FD52AF]" aria-hidden="true">♪</div><h3 className="mt-3 text-lg font-bold text-white">Choose your focus song</h3><p className="mt-1 max-w-sm text-sm leading-5 text-white/45">Your selected song will stay here between visits. Nothing is picked for you.</p><label className="mt-4"><span className="sr-only">Choose a song to feature</span><select value="" disabled={savingSong || !songs.length} onChange={event => { if (event.target.value) void chooseSong(event.target.value); }} className="min-w-48 rounded-xl border border-white/[.12] bg-[#17171c] px-4 py-3 text-sm font-semibold text-white outline-none focus:border-[#FD52AF]/50"><option value="" disabled>{songs.length ? "Choose a song…" : "No songs available"}</option>{songs.map(song => <option key={song.id} value={song.id}>{song.title}</option>)}</select></label></div>}
      {error && <p role="alert" className="relative border-t border-red-300/10 bg-red-300/[.035] px-4 py-2.5 text-sm text-red-200 sm:px-6">{error}</p>}</div>}
    </section>


    <section id="up-next-section" aria-labelledby="up-next-title" className="scroll-mt-20 rounded-2xl border border-[#FD52AF]/45 bg-[#101014]/70 p-4 shadow-[0_0_28px_rgba(253,82,175,.12)] sm:p-5">
      <header className="relative mb-3 flex min-h-12 items-center gap-3"><button type="button" id="up-next-title" aria-label={`${taskListCollapsed ? "Expand" : "Collapse"} task list, ${openListCount} open`} aria-expanded={!taskListCollapsed} aria-controls="up-next-content" onClick={() => { playSectionClick(); setTaskListCollapsed(collapsed => !collapsed); }} className="absolute inset-0 z-0 flex items-center justify-center gap-2 rounded-lg whitespace-nowrap text-2xl font-black text-[#FD52AF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] sm:text-3xl"><span className="underline decoration-[#FD52AF] decoration-2 underline-offset-4">{new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "America/New_York" }).format(new Date()).toUpperCase()}</span>{!loading && <span title={`${openListCount} open`} className="tabular-nums text-[#FF8CCB] [text-shadow:0_0_3px_rgba(253,82,175,1),0_0_12px_rgba(253,82,175,.8)]">{openListCount.toLocaleString()}</span>}</button><button type="button" aria-label="Add task" title="Add task" onClick={() => { setTaskModalError(""); setTaskDraft({ title: "", description: "", due_at: "", priority: "normal", task_category: "music" }); setTaskModalOpen(true); }} className="relative z-10 mr-auto grid h-8 w-8 shrink-0 place-items-center rounded-full text-2xl font-bold leading-none text-[#FD52AF] [text-shadow:0_0_8px_rgba(253,82,175,.7)] transition hover:text-[#ff8bc4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FD52AF]">+</button><button type="button" aria-label={`${taskListCollapsed ? "Expand" : "Collapse"} task list`} aria-expanded={!taskListCollapsed} aria-controls="up-next-content" onClick={() => { playSectionClick(); setTaskListCollapsed(collapsed => !collapsed); }} className="relative z-10 ml-auto grid h-10 w-10 shrink-0 place-items-center text-[#FD52AF] transition hover:text-white"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`h-4 w-4 transition-transform ${taskListCollapsed ? "-rotate-90" : ""}`}><path d="m5 7 5 5 5-5"/></svg></button></header>
      {!taskListCollapsed && <div id="up-next-content">
      {featuredSong && <div className="mb-3 flex flex-col items-center gap-1.5">
        <div role="group" aria-label="Tasks to show" className="grid grid-cols-2 rounded-full border border-[#FD52AF]/40 p-0.5">
          {([["Focus", true], ["All", false]] as const).map(([label, focus]) => <button key={label} type="button" aria-pressed={showingSongTasks === focus} title={focus ? `Open tasks for ${featuredSong.title}` : "Tasks due for every song"} onClick={() => { if (showingSongTasks === focus && !viewingLocked) return; playSectionClick(); setShowLocked(false); setSongTasksFor(focus ? featuredSong.id : null); }} className={`min-h-9 min-w-20 rounded-full px-4 text-xs font-bold uppercase tracking-[.12em] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] ${showingSongTasks === focus ? "bg-[#FD52AF] text-[#170d14]" : "text-[#FF8CCB] hover:text-white"}`}>{label}</button>)}
        </div>
        {showingSongTasks && <p className="max-w-full break-words text-center text-xs font-bold uppercase tracking-[.1em]" style={{ color: songColor(featuredSong.title) }}>{featuredSong.title}</p>}
      </div>}
      {taskError && <p role="alert" className="mb-3 rounded-lg border border-red-300/10 bg-red-300/[.04] px-3 py-2 text-xs text-red-200">{taskError}</p>}
      {loading ? <p className="py-5 text-center text-sm text-white/40">Loading tasks…</p> : focusTasks.length || focusCollaborationRequests.length ? <>
        <div className="hidden grid-cols-[minmax(0,1fr)_4rem_7rem_3.75rem] gap-3 border-b border-white/[.06] pb-2 text-sm font-bold uppercase tracking-[.14em] text-white/45 sm:grid"><span>Task</span><span className="text-center">Due</span><span>Song</span><span/></div>
        <ul className="divide-y divide-white/[.06]">
        {focusCollaborationRequests.map(request => { const isOverdue = request.submitted_at.slice(0, 10) < today; return <li key={`collab-${request.id}`} onClick={event => onRowClick(event, newTab => { if (newTab) window.open(`/admin?view=outreach&section=collabs&request=${encodeURIComponent(request.id)}`, "_blank", "noopener"); else openCollaborationRequest(request.id); })} className={`-mx-4 grid cursor-pointer grid-cols-[minmax(0,1fr)_3.75rem_3.75rem] items-center gap-x-2 sm:gap-x-3 border-b px-4 py-1.5 sm:-mx-5 sm:grid-cols-[minmax(0,1fr)_4rem_7rem_3.75rem] sm:px-5 ${isOverdue ? "bg-red-500/25 shadow-[inset_0_0_0_1px_rgba(248,113,113,.75),0_0_24px_rgba(248,113,113,.48),inset_0_0_22px_rgba(248,113,113,.16)]" : "border-[#FD52AF]/15 hover:bg-white/[.04]"}`}>
          <div className="order-1 flex min-w-0 items-center gap-2"><span aria-label="Collaboration request" title="Collaboration request" className="grid h-8 w-8 shrink-0 place-items-center"><img src="/elements/alien.webp" alt="" className="h-8 w-8 object-contain" /></span><a href={`/admin?view=outreach&section=collabs&request=${encodeURIComponent(request.id)}`} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); openCollaborationRequest(request.id); }} className={`min-w-0 whitespace-normal break-words text-base font-semibold leading-snug transition ${isOverdue ? "text-red-300 hover:text-red-200" : "text-white/90 hover:text-[#ff9dcd]"}`}>New collaboration request · <span className="text-[#FD52AF]">{request.artist_name}</span> <span className="font-normal text-white/55">· {request.contribution_type}</span></a></div>
          <span className={`order-2 whitespace-nowrap text-center text-sm sm:order-3 ${isOverdue ? "font-bold text-red-400" : "text-white/55"}`} title={request.submitted_at}>{displayDate(request.submitted_at)}</span>
          <a href={`/admin?view=outreach&section=collabs&request=${encodeURIComponent(request.id)}`} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); openCollaborationRequest(request.id); }} className="order-4 hidden min-w-0 whitespace-normal break-words text-sm font-semibold sm:block" style={{ color: request.songs?.title ? songColor(request.songs.title) : "rgba(255,255,255,.45)" }} title={request.songs?.title || "No song selected"}>{request.songs?.title || "—"}</a>
          <button type="button" disabled={taskSaving === `collab-${request.id}`} onClick={() => void reviewCollaborationRequest(request)} aria-label={`Mark collaboration request from ${request.artist_name} as reviewing`} title="Mark as reviewing" className="order-3 grid h-6 w-6 shrink-0 self-center justify-self-end place-items-center rounded-full border border-white/20 text-sm text-transparent transition hover:border-[#FD52AF] hover:bg-[#FD52AF]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] disabled:opacity-50 sm:order-5"><span aria-hidden="true">✓</span></button>
        </li>; })}
        {focusTasks.map(task => {
        const isOverdue = !!task.due_at && task.due_at.slice(0, 10) < today;
        const href = taskHref(task);
        const isCompleted = task.status === "done";
        return <li key={task.id} id={`focus-task-${task.id}`} onClick={event => onRowClick(event, newTab => { if (newTab) window.open(href, "_blank", "noopener"); else router.push(href); })} className={`-mx-4 grid cursor-pointer grid-cols-[minmax(0,1fr)_3.75rem_3.75rem] items-center gap-x-2 sm:gap-x-3 px-4 py-1.5 transition-all duration-300 sm:-mx-5 sm:grid-cols-[minmax(0,1fr)_4rem_7rem_3.75rem] sm:px-5 ${isCompleted ? "bg-emerald-500/20 shadow-[inset_0_0_0_1px_rgba(110,231,183,.72),0_0_24px_rgba(52,211,153,.38),inset_0_0_22px_rgba(52,211,153,.14)]" : isOverdue ? "bg-red-500/25 shadow-[inset_0_0_0_1px_rgba(248,113,113,.75),0_0_24px_rgba(248,113,113,.48),inset_0_0_22px_rgba(248,113,113,.16)]" : highlightedTaskId === task.id ? "bg-[#38B6FF]/[.12] ring-1 ring-inset ring-[#38B6FF]/45" : "hover:bg-white/[.04]"}`}>
          <div className="order-1 flex min-w-0 items-center gap-2"><span className="relative -left-1 -my-1 shrink-0"><TaskCategoryIcon category={task.task_category} title={task.title}/></span><div className="min-w-0 flex-1"><Link href={href} style={{ color: taskTitleColor(task.task_category, task.title) }} className="block whitespace-normal break-words text-lg font-semibold leading-snug transition hover:brightness-125">{displayTaskTitle(task.title)}{!showingSongTasks && missingSongName(task) ? ` ${missingSongName(task)}` : ""}</Link>{task.priority === "high" && <span className="mt-0.5 inline-block rounded-full bg-amber-200/[.08] px-1.5 text-xs font-semibold leading-5 text-amber-100">High priority</span>}</div></div>
          <div className="relative order-2 min-w-0 whitespace-nowrap py-1 text-center sm:order-3">
            <span className={`text-base tabular-nums ${isOverdue ? "font-bold text-red-400" : "text-white/60"}`}>{displayDate(task.due_at)}</span>
            <input type="date" aria-label={`Set date for ${task.title}`} value={task.due_at || ""} disabled={taskSaving === task.id || isLinkedSongTask(task)} onChange={event => void updateTaskDate(task, event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" />
          </div>
          <span className="order-4 hidden min-w-0 whitespace-normal break-words text-base font-semibold sm:block" style={{ color: songColor(task.song?.title || "") }} title={task.song?.title || "No song"}>{task.song?.title || "—"}</span>
          <div className="order-3 flex shrink-0 items-center justify-end gap-1 self-center sm:order-5">
            {!isCompleted && <button type="button" disabled={taskSaving === task.id} onClick={() => void updateTaskStatus(task, isLocked(task) ? "todo" : "blocked")} aria-label={isLocked(task) ? `Unlock ${task.title}` : `Lock ${task.title} and remove it from this list`} title={isLocked(task) ? "Unlock: put back in your tasks" : "Lock: remove from your tasks"} className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition hover:text-[#F2B84B] hover:drop-shadow-[0_0_6px_rgba(242,184,75,.9)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F2B84B] disabled:opacity-50 ${isLocked(task) ? "text-[#F2B84B]" : "text-white/45"}`}>{isLocked(task) ? <Lock aria-hidden="true" className="h-[1.125rem] w-[1.125rem]" /> : <LockOpen aria-hidden="true" className="h-[1.125rem] w-[1.125rem]" />}</button>}
            <button type="button" disabled={taskSaving === task.id || isCompleted} onClick={() => void completeTask(task)} aria-label={isCompleted ? `${task.title} completed` : `Mark ${task.title} complete`} className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] disabled:opacity-70 ${isCompleted || taskSaving === task.id ? "border-emerald-300 bg-emerald-400/20 text-emerald-200" : "border-white/20 text-transparent hover:border-[#FD52AF] hover:bg-[#FD52AF]/10"}`}><span aria-hidden="true">✓</span></button>
          </div>
        </li>;
      })}</ul></> : <div className="rounded-xl border border-dashed border-white/[.09] px-4 py-5 text-center"><p className="text-sm font-semibold text-white/65">{showingSongTasks ? "No open tasks for this song." : taskWeekExpanded ? "Nothing due this week." : "Nothing due today."}</p><p className="mt-1 text-xs text-white/35">{showingSongTasks ? "Everything for it is done." : taskWeekExpanded ? "Tasks due in the next 7 days will appear here." : "Tap the arrow below to see the rest of the week."}</p></div>}
      {!loading && lockedTasks.length > 0 && <button type="button" aria-pressed={viewingLocked} onClick={() => { playSectionClick(); setShowLocked(!viewingLocked); }} className="mx-auto mt-3 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-[.14em] text-[#F2B84B]/85 transition hover:bg-[#F2B84B]/10 hover:text-[#F2B84B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F2B84B]"><Lock aria-hidden="true" className="h-3.5 w-3.5" /><span>{viewingLocked ? "Back to tasks" : `Locked · ${lockedTasks.length}`}</span></button>}
      {!loading && !showingSongTasks && !viewingLocked && <button type="button" aria-expanded={taskWeekExpanded} aria-label={taskWeekExpanded ? "Show only tasks due today" : `Show tasks due in the next 7 days${upcomingWeekTasks.length ? ` (${upcomingWeekTasks.length} more)` : ""}`} onClick={() => { playSectionClick(); setTaskWeekExpanded(value => !value); }} className="mx-auto mt-3 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-[.14em] text-[#38B6FF]/80 transition hover:bg-[#38B6FF]/10 hover:text-[#38B6FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#38B6FF]"><span>{taskWeekExpanded ? "Today only" : `Next 7 days${upcomingWeekTasks.length ? ` · ${upcomingWeekTasks.length}` : ""}`}</span><ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform ${taskWeekExpanded ? "rotate-180" : ""}`}/></button>}
      </div>}
    </section>

    <button type="button" onClick={() => { playSectionClick(); setPracticeOpen(true); }} aria-haspopup="dialog" className="group flex w-full items-center gap-4 rounded-2xl border border-[#F2B84B]/55 bg-gradient-to-r from-[#2a2110] to-[#111116] p-4 text-left shadow-none transition hover:-translate-y-px hover:border-[#F2B84B]/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F2B84B] sm:p-5">
      <span className="min-w-0 flex-1 text-center text-2xl font-black uppercase tracking-wider text-[#F2B84B] sm:text-3xl">Practice</span>
    </button>
    {taskModalOpen && <div className="fixed inset-0 z-[120] grid place-items-center bg-black/75 p-4 backdrop-blur-sm" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !taskModalSaving) setTaskModalOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="add-focus-task-title" className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#FD52AF]/25 bg-[#111116] shadow-[0_24px_90px_rgba(0,0,0,.75)]">
        <header className="flex items-start justify-between gap-4 border-b border-white/[.08] px-5 py-4 sm:px-6">
          <div><h2 id="add-focus-task-title" className="text-xl font-bold text-white">Add a task</h2></div>
          <button type="button" aria-label="Close" disabled={taskModalSaving} onClick={() => setTaskModalOpen(false)} className="rounded-lg px-2 py-1 text-xl leading-none text-white/45 transition hover:bg-white/[.06] hover:text-white disabled:opacity-40">×</button>
        </header>
        <form onSubmit={createFocusTask} className="space-y-4 p-5 sm:p-6">
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-white/75">Task</span><input autoFocus required maxLength={180} value={taskDraft.title} onChange={event => setTaskDraft(draft => ({ ...draft, title: event.target.value }))} placeholder="What needs to get done?" className="w-full rounded-xl border border-white/[.12] bg-black/25 px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-[#FD52AF]/60" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-white/75">Notes <span className="font-normal text-white/35">(optional)</span></span><textarea rows={3} maxLength={5000} value={taskDraft.description} onChange={event => setTaskDraft(draft => ({ ...draft, description: event.target.value }))} placeholder="Add details" className="w-full resize-y rounded-xl border border-white/[.12] bg-black/25 px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-[#FD52AF]/60" /></label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-white/75">Due date</span><input type="date" value={taskDraft.due_at} onChange={event => setTaskDraft(draft => ({ ...draft, due_at: event.target.value }))} className="w-full rounded-xl border border-white/[.12] bg-[#17171c] px-3 py-3 text-sm text-white outline-none focus:border-[#FD52AF]/60" /></label>
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-white/75">Category</span><select value={taskDraft.task_category} onChange={event => setTaskDraft(draft => ({ ...draft, task_category: event.target.value as "music" | "editing" | "admin" }))} className="w-full rounded-xl border border-white/[.12] bg-[#17171c] px-3 py-3 text-sm text-white outline-none focus:border-[#FD52AF]/60"><option value="music">Music</option><option value="editing">Editing</option><option value="admin">Admin</option></select></label>
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-white/75">Priority</span><select value={taskDraft.priority} onChange={event => setTaskDraft(draft => ({ ...draft, priority: event.target.value }))} className="w-full rounded-xl border border-white/[.12] bg-[#17171c] px-3 py-3 text-sm text-white outline-none focus:border-[#FD52AF]/60"><option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option></select></label>
          </div>
          {taskModalError && <p role="alert" className="rounded-lg border border-red-300/15 bg-red-300/[.05] px-3 py-2 text-sm text-red-200">{taskModalError}</p>}
          <footer className="flex justify-end gap-2 border-t border-white/[.08] pt-4">
            <button type="button" disabled={taskModalSaving} onClick={() => setTaskModalOpen(false)} className="rounded-xl border border-white/[.12] px-4 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/[.05] disabled:opacity-40">Cancel</button>
            <button type="submit" disabled={taskModalSaving || !taskDraft.title.trim()} className="rounded-xl bg-[#FD52AF] px-5 py-2.5 text-sm font-bold text-black transition hover:bg-[#ff78bd] disabled:cursor-wait disabled:opacity-60">{taskModalSaving ? "Adding…" : "Add task"}</button>
          </footer>
        </form>
      </section>
    </div>}
    <style jsx>{`@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition-duration:.01ms!important;animation-duration:.01ms!important}}`}</style>
  </div>;
}
