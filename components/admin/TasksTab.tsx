"use client";
import { useCallback, useEffect, useMemo, useState, type ChangeEventHandler, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { taskSubcategories, type TaskSubcategory } from "@/lib/taskSubcategories";
import { compareSongWorkflowTasks, artworkSource, coverArtProgress, isChxndlerCardTask, isCoverArtSection, isCoverArtStep, isLinkedSongTask, isProductionTask, placeSongArtworkTasks, songTaskParentId, splitSongTaskRows, splitSongTaskSections } from "@/lib/songTaskSchedule";
import { CalendarDays, Check, ChevronDown, ChartNoAxesGantt, Circle, CircleCheck, ClipboardList, List, ListFilter, Music2, PencilLine } from "lucide-react";
import TaskContentSection from "@/components/admin/TaskContentSection";
import ContentDetailPanel, { type CatalogSong, type ContentItem } from "@/components/admin/ContentDetailPanel";
import type { ContentFlag, ContentRowItem } from "@/components/admin/ContentRow";
import { songCoverPath } from "@/lib/songCover";
import { isExpenseTask } from "@/lib/songTaskLink";
import TaskCardDialog from "@/components/admin/TaskCardDialog";
import { taskSubcategoryIcon, taskTypeIcon } from "@/components/admin/TaskTypeIcon";

type Scope = "chxndler_studio" | "chxndler" | "unreleased_song";
type Song = { id: string; title: string; slug: string; is_released?: boolean; release_date?: string | null };
type Task = { id: string; content_item_id?: string | null; business_area: Scope; song_id: string | null; title: string; description: string; status: string; priority: string; due_at: string | null; task_category?: "music" | "editing" | "admin"; task_subcategory?: TaskSubcategory | null; workflow_order?: number | null; song_workflow_key?: string | null; parent_task_id?: string | null; song: Song | null; content?: { id: string; song_id: string; title: string } | null };
type PostedContent = { id: string; title: string; song_id: string | null; song_name: string | null; published_at: string | null; planned_date: string | null; workflow_status: string; published: boolean };
type FilterColumn = "song" | "task" | "subcategory" | "date" | "category" | "status";
// Everything after the task name has a fixed width, so nested rows only shorten the name and the columns stay in line.
const taskColumns = "md:grid-cols-[2rem_minmax(0,1fr)_5.75rem_9rem_5.75rem_4.25rem]";
// Columns end 3rem in from the right of the list. Each nested box uses up some of that, so its rows pad by what is left.
const rowPadding = "md:pr-[var(--task-row-pr)]";
const songRowInset = "[--task-row-pr:calc(3rem_-_14px)] [--task-section-row-pr:calc(3rem_-_23px)]";
const completedRowInset = "[--task-row-pr:calc(3rem_-_23px)] [--task-section-row-pr:calc(3rem_-_32px)]";

type TimelineScale = "all" | "year" | "quarter" | "month" | "week" | "day";
const scopes: Array<{ id: Scope; label: string; description: string }> = [
  { id: "chxndler_studio", label: "CHXNDLER STUDIO", description: "Studio, client, and business development work." },
  { id: "chxndler", label: "CHXNDLER", description: "Artist, release, creative, and career tasks." },
  { id: "unreleased_song", label: "UNRELEASED SONGS", description: "Each unreleased catalog song has a linked profile task." },
];
const categoryColors = { music: "#38B6FF", editing: "#B99AFF", admin: "#F2B84B" };
// One color per subcategory bar, following its icon where it has one.
const subcategoryBarColors: Record<string, string> = { production: "#38BDF8", cover_art: "#F472B6", card: "#A78BFA", sky: "#2DD4BF", canvas: "#1ED760", music_video: "#F87171", distribution: "#FACC15", other: "#FB923C", unassigned: "#94A3B8" };
const taskCategoryOptions = [
  { value: "music", label: "Music", Icon: Music2 },
  { value: "editing", label: "Editing", Icon: PencilLine },
  { value: "admin", label: "Admin", Icon: ClipboardList },
] as const;
const taskViews = [
  { value: "agenda", label: "List", Icon: List, color: "#FD52AF" },
  { value: "calendar", label: "Calendar", Icon: CalendarDays, color: "#38BDF8" },
  { value: "timeline", label: "Timeline", Icon: ChartNoAxesGantt, color: "#FBBF24" },
] as const;
const statusFilters = { open: { Icon: Circle, color: "#FBBF24" }, completed: { Icon: CircleCheck, color: "#34D399" } };
const iconFilters = { subcategory: "All subcategories", category: "All categories", status: "All statuses" };
/** Icon and label color for a choice in the category, subcategory and status filters. */
function filterChoice(key: keyof typeof iconFilters, value: string): { icon: ReactNode; color?: string } {
  if (!value) return { icon: <ListFilter aria-hidden="true" className="h-4 w-4 shrink-0 text-white/60"/> };
  if (key === "subcategory") return { icon: taskSubcategoryIcon(value) };
  const category = taskCategoryOptions.find(option => option.value === value);
  const choice = key === "status" ? statusFilters[value as keyof typeof statusFilters] : category && { Icon: category.Icon, color: categoryColors[category.value] };
  if (!choice) return { icon: null };
  return { icon: <choice.Icon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2} style={{ color: choice.color }}/>, color: choice.color };
}
function TaskCategoryControl({ category, taskTitle, onChange }: { category: "music" | "editing" | "admin"; taskTitle: string; onChange: (category: "music" | "editing" | "admin") => void }) {
  const [open, setOpen] = useState(false);
  const selected = taskCategoryOptions.find(option => option.value === category) || taskCategoryOptions[2];
  const SelectedIcon = selected.Icon;
  return <div className="relative flex justify-center md:justify-start">
    <button type="button" aria-label={`Change category for ${taskTitle}; currently ${selected.label}`} title={`${selected.label} task`} aria-expanded={open} onClick={() => setOpen(value => !value)} className="grid h-7 w-8 place-items-center rounded-md border border-white/10 bg-[#111116] transition hover:border-white/25 hover:bg-white/[.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60" style={{ color: categoryColors[selected.value] }}>
      <SelectedIcon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2}/>
    </button>
    {open && <div role="group" aria-label={`Choose category for ${taskTitle}`} className="absolute left-0 top-full z-40 mt-1 flex gap-1 rounded-lg border border-white/15 bg-[#111116] p-1.5 shadow-xl">
      {taskCategoryOptions.map(option => { const Icon = option.Icon; return <button key={option.value} type="button" aria-label={option.label} title={option.label} onClick={() => { onChange(option.value); setOpen(false); }} className="grid h-8 w-8 place-items-center rounded-md transition hover:bg-white/[.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60" style={{ color: categoryColors[option.value] }}><Icon aria-hidden="true" className="h-4 w-4" strokeWidth={2}/></button>; })}
    </div>}
  </div>;
}
function TaskRowIcon({ task, category }: { task: Task; category: keyof typeof categoryColors }) {
  const CategoryIcon = (taskCategoryOptions.find(option => option.value === category) || taskCategoryOptions[2]).Icon;
  return <span aria-hidden="true" className="grid h-7 w-7 place-items-center" style={{ color: categoryColors[category] }}>{taskTypeIcon(task) ?? <CategoryIcon className="h-5 w-5" strokeWidth={2}/>}</span>;
}
function TaskCheckbox(props: { checked: boolean; onChange: ChangeEventHandler<HTMLInputElement>; "aria-label": string }) {
  return <span className="grid h-5 w-5 place-items-center">
    <input {...props} type="checkbox" className="peer col-start-1 row-start-1 m-0 h-5 w-5 cursor-pointer appearance-none rounded border-2 border-red-500 bg-red-500/30 shadow-[0_0_0.5rem_rgba(239,68,68,.7)] transition hover:shadow-[0_0_0.75rem_rgba(239,68,68,1)] checked:border-emerald-400 checked:bg-emerald-400 checked:shadow-[0_0_0.5rem_rgba(52,211,153,.8)] checked:hover:shadow-[0_0_0.75rem_rgba(52,211,153,1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"/>
    <Check aria-hidden="true" strokeWidth={3.5} className="pointer-events-none invisible col-start-1 row-start-1 h-3.5 w-3.5 text-[#09090c] peer-checked:visible"/>
  </span>;
}

// Filler text the database adds to generated song tasks; not worth showing.
const generatedDescriptions = new Set(["Part of this song’s master schedule.", "Generated from this song’s workflow status.", "Prepare the square release artwork.", "Prepare the vertical artwork for Canvas and short-form use.", "Prepare the horizontal artwork for the song visual.", "Complete the instrumental arrangement before vocals."]);

function SubcategorySelect({ label, value, emptyLabel, onChange, className, iconOnlyOnPhones = false }: {
  label: string;
  value: string;
  emptyLabel: string;
  onChange: (value: string) => void | Promise<void>;
  className: string;
  iconOnlyOnPhones?: boolean;
}) {
  const [saving, setSaving] = useState(false);
  async function change(value: string) {
    setSaving(true);
    try {
      await onChange(value);
    } finally {
      setSaving(false);
    }
  }
  return <span title={taskSubcategories.find(option => option.value === value)?.label || emptyLabel} className={`grid w-full min-w-0 items-center ${iconOnlyOnPhones ? "max-w-[9rem]" : ""}`}>
    <select aria-label={label} value={value} disabled={saving} onChange={event => void change(event.target.value)} className={`${className} col-start-1 row-start-1 cursor-pointer appearance-none truncate !pl-9 !pr-7 disabled:opacity-60 [&>option]:bg-[#111116] [&>option]:text-white ${iconOnlyOnPhones ? "max-sm:!px-0 max-sm:!text-transparent" : ""}`}>
    <option value="">{emptyLabel}</option>
    {taskSubcategories.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    <span aria-hidden="true" className="pointer-events-none col-start-1 row-start-1 ml-2.5 justify-self-start">{taskSubcategoryIcon(value)}</span>
    <ChevronDown aria-hidden="true" className="pointer-events-none col-start-1 row-start-1 mr-2 h-3.5 w-3.5 justify-self-end text-white/45"/>
  </span>;
}

/** "Dec 28", with the year only when it isn't this year. */
function shortDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
}

/** A short date that opens the date picker. The real date input sits invisibly on top, so taps and the keyboard work as usual. */
function TaskDate({ title, value, overdue, disabled, onChange }: { title: string; value: string | null; overdue: boolean; disabled: boolean; onChange: (value: string | null) => void }) {
  return <span title={value ? value.slice(0, 10) : undefined} className="col-span-2 grid w-[5.75rem] min-w-0 max-w-full items-center md:col-span-1">
    <input type="date" aria-label={`Schedule ${title}`} disabled={disabled} value={value?.slice(0, 10) || ""} onChange={event => onChange(event.target.value || null)} onClick={event => { try { event.currentTarget.showPicker(); } catch { /* This browser opens its own picker. */ } }} className="peer z-10 col-start-1 row-start-1 h-full w-full min-w-0 cursor-pointer opacity-0 disabled:cursor-default"/>
    <span aria-hidden="true" className={`col-start-1 row-start-1 truncate rounded-md border px-1.5 py-1 text-center text-xs leading-[1.125rem] tabular-nums transition peer-hover:border-white/30 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#FD52AF] peer-disabled:border-white/10 peer-disabled:opacity-60 ${overdue ? "border-red-400/40 bg-red-950/40 font-bold text-red-400" : `border-white/10 bg-[#111116] ${value ? "text-white/75" : "text-white/40"}`}`}>{value ? shortDate(value) : "Set date"}</span>
  </span>;
}

const songColors = ["#FF8BC4", "#76D8FF", "#B99AFF", "#FFC66D", "#7EE0B5", "#FF9A7A"];
function songColor(name: string) {
  let hash = 0;
  for (const char of name.toUpperCase()) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return songColors[Math.abs(hash) % songColors.length];
}
const blank = { business_area: "chxndler" as Scope, song_id: "", title: "", description: "", priority: "normal", due_at: "", task_subcategory: "", task_category: "admin" as "music" | "editing" | "admin" };

const collapsedStorageKey = "chxndler-admin-tasks-collapsed-v1";
function readCollapsed(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const saved = JSON.parse(window.localStorage.getItem(collapsedStorageKey) || "[]");
    return new Set(Array.isArray(saved) ? saved.filter(id => typeof id === "string") : []);
  } catch { return new Set(); }
}

export default function TasksTab() {
  const [songContent, setSongContent] = useState<ContentRowItem[]>([]);
  const [savingContentIds, setSavingContentIds] = useState<ReadonlySet<string>>(new Set());
  const [contentPanel, setContentPanel] = useState<{ item: ContentItem; songs: CatalogSong[] } | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(readCollapsed);
  const [tasks, setTasks] = useState<Task[]>([]), [songs, setSongs] = useState<Song[]>([]), [releases, setReleases] = useState<Song[]>([]), [postedContent, setPostedContent] = useState<PostedContent[]>([]), [releaseDatesAvailable, setReleaseDatesAvailable] = useState(true), [scope, setScope] = useState<Scope | "all">("all"), [search, setSearch] = useState(""), [focusTaskId, setFocusTaskId] = useState(""), [draft, setDraft] = useState(blank), [adding, setAdding] = useState(false), [error, setError] = useState(""), [loading, setLoading] = useState(true), [view, setView] = useState<"calendar" | "agenda" | "timeline">("agenda"), [month, setMonth] = useState(() => new Date()), [timelineScale, setTimelineScale] = useState<TimelineScale>("week"), [timelineAnchor, setTimelineAnchor] = useState(() => new Date()), [activeColumn, setActiveColumn] = useState<FilterColumn | null>(null), [quickFilters, setQuickFilters] = useState<Partial<Record<FilterColumn, string>>>({});
  const [calendarScale, setCalendarScale] = useState<"week" | "month" | "quarter" | "year">("month");
  const [dateSort, setDateSort] = useState<"asc" | "desc" | null>(null);
  async function load() {
    setLoading(true); setError("");
    try {
      const taskResponse = await fetch("/api/admin/tasks", { cache: "no-store" });
      const taskData = await taskResponse.json();
      if (!taskResponse.ok) throw new Error(taskData.error || "Unable to load tasks.");
      setTasks((taskData.tasks || []).filter((task: Task) => !isCoverArtSection(task)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load tasks.");
    } finally {
      // The task list should not wait for calendar-only song and content data.
      setLoading(false);
    }

    void fetch("/api/admin/song-content-checklist", { cache: "no-store" })
      .then(async response => response.ok ? response.json() : Promise.reject(new Error()))
      .then(data => setSongContent(data.items || []))
      .catch(() => setError("Unable to load the Content sections. Refresh to try again."));

    void fetch("/api/admin/song-tracker", { cache: "no-store" })
      .then(async response => response.ok ? response.json() : null)
      .then(data => {
        if (!Array.isArray(data?.songs)) return;
        const allSongs: Song[] = data.songs;
        setSongs(allSongs.filter(song => !song.is_released));
        setReleases(allSongs.filter(song => song.is_released));
        setReleaseDatesAvailable(data.releaseDateAvailable !== false);
      })
      .catch(() => {});

    void (async () => {
      try {
        const contentResponse = await fetch("/api/admin/content-items?workflow=Posted&page=1&pageSize=100&sort=planned_date&direction=asc", { cache: "no-store" });
        if (!contentResponse.ok) return;
        const firstPage = await contentResponse.json();
        let content: PostedContent[] = firstPage.items || [];
        const pages = Math.ceil((firstPage.total || 0) / (firstPage.pageSize || 100));
        for (let page = 2; page <= pages; page++) {
          const response = await fetch(`/api/admin/content-items?workflow=Posted&page=${page}&pageSize=100&sort=planned_date&direction=asc`, { cache: "no-store" });
          if (!response.ok) break;
          const data = await response.json();
          content = content.concat(data.items || []);
        }
        setPostedContent(content);
      } catch {
        // Posted-content markers are optional calendar details.
      }
    })();
  }
  const [cardSong, setCardSong] = useState<{ id: string; title: string } | null>(null);
  const closeCard = useCallback(() => setCardSong(null), []);
  useEffect(() => { setFocusTaskId(new URLSearchParams(window.location.search).get("task") || ""); }, []);
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    const handleTaskUpdate = (event: Event) => {
      const updated = (event as CustomEvent<{ id?: string; status?: string }>).detail;
      if (!updated?.id || !updated.status) return;
      setTasks(current => current.map(task => task.id === updated.id ? { ...task, status: updated.status! } : task));
    };
    window.addEventListener("admin-task-updated", handleTaskUpdate);
    return () => window.removeEventListener("admin-task-updated", handleTaskUpdate);
  }, []);
  useEffect(() => {
    if (!activeColumn) return;
    const closeOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-task-filter]")) setActiveColumn(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setActiveColumn(null); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [activeColumn]);
  const setColumnFilter = (key: FilterColumn, value: string) => setQuickFilters(current => ({ ...current, [key]: value || undefined }));
  const activeFilterCount = Object.values(quickFilters).filter(Boolean).length;
  // Everything the filters match except status, category and subcategory, which the totals above the list handle themselves.
  const baseMatches = useMemo(() => tasks.filter(task => {
    if (task.title.trim().toLowerCase() === "complete song profile") return false;
    if ((focusTaskId && task.id !== focusTaskId) || (scope !== "all" && task.business_area !== scope) || !`${task.title} ${task.description} ${task.song?.title || ""}`.toLowerCase().includes(search.toLowerCase())) return false;
    // Every active column filter must match, so filters layer instead of replacing each other.
    const { song, task: title, date } = quickFilters;
    if (song && task.song_id !== song) return false;
    if (title && task.title !== title) return false;
    if (date && (task.due_at || "unscheduled") !== date) return false;
    return true;
  }), [tasks, scope, search, focusTaskId, quickFilters]);
  const visible = useMemo(() => baseMatches.filter(task => {
    const { subcategory, category, status } = quickFilters;
    if (subcategory && (task.task_subcategory || "unassigned") !== subcategory) return false;
    if (category && (task.task_category || "admin") !== category) return false;
    if (status && (task.status === "done" ? "completed" : "open") !== status) return false;
    return true;
  }), [baseMatches, quickFilters]);
  // The totals count what the list is filtered to. With no status chosen, they count open tasks.
  const countedStatus = quickFilters.status === "completed" ? "completed" : "open";
  const countedTasks = useMemo(() => baseMatches.filter(task => (task.status === "done" ? "completed" : "open") === countedStatus), [baseMatches, countedStatus]);
  const categoryBreakdown = useMemo(() => (["music", "editing", "admin"] as const).map(category => ({
    category,
    count: countedTasks.filter(task => (task.task_category || "admin") === category && (!quickFilters.subcategory || (task.task_subcategory || "unassigned") === quickFilters.subcategory)).length,
    color: categoryColors[category],
  })), [countedTasks, quickFilters.subcategory]);
  const selectedTaskCategory = quickFilters.category || "";
  const selectedTaskSubcategory = selectedTaskCategory ? quickFilters.subcategory || "" : "";
  // Counted tasks in the selected category, split by subcategory for the opened bar chart.
  const subcategoryBreakdown = useMemo(() => {
    if (!selectedTaskCategory) return [];
    const counts = new Map<string, number>();
    countedTasks.forEach(task => {
      if ((task.task_category || "admin") !== selectedTaskCategory) return;
      const key = task.task_subcategory || "unassigned";
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return [...taskSubcategories, { value: "unassigned", label: "No subcategory" }]
      .map(({ value, label }) => ({ value, label, count: counts.get(value) || 0 }))
      .filter(item => item.count > 0 || item.value === selectedTaskSubcategory);
  }, [countedTasks, selectedTaskCategory, selectedTaskSubcategory]);
  const selectedSubcategoryBar = subcategoryBreakdown.find(item => item.value === selectedTaskSubcategory);
  const openChartCategory = (category: string) => setQuickFilters(current => ({ ...current, category: category || undefined, subcategory: undefined }));
  const headlineCount = selectedTaskCategory
    ? selectedSubcategoryBar?.count ?? subcategoryBreakdown.reduce((sum, item) => sum + item.count, 0)
    : categoryBreakdown.reduce((sum, item) => sum + item.count, 0);
  const timelineEvents = useMemo(() => [
    ...visible.filter(task => task.due_at).map(task => ({ id: `task-${task.id}`, date: task.due_at!, title: task.title, detail: task.song?.title || "Task", songId: task.song_id, songName: task.song?.title || null, kind: "task" as const, done: task.status === "done", color: categoryColors[task.task_category || "admin"] })),
    ...releases.filter(song => song.release_date && (scope === "all" || scope !== "chxndler_studio") && `${song.title}`.toLowerCase().includes(search.toLowerCase())).map(song => ({ id: `release-${song.id}`, date: song.release_date!.slice(0, 10), title: `★ ${song.title}`, detail: "Song release", songId: song.id, songName: song.title, kind: "release" as const, done: true, color: "#FD52AF" })),
    ...postedContent.filter(item => (item.published_at?.slice(0, 10) || item.planned_date) && (scope === "all" || scope !== "chxndler_studio") && `${item.title} ${item.song_name || ""}`.toLowerCase().includes(search.toLowerCase())).map(item => ({ id: `posted-${item.id}`, date: (item.published_at?.slice(0, 10) || item.planned_date)!, title: item.title, detail: `Posted${item.song_name ? ` · ${item.song_name}` : ""}`, songId: item.song_id, songName: item.song_name, kind: "posted" as const, done: true, color: "#68D7B0" })),
  ].sort((a, b) => a.date.localeCompare(b.date)), [visible, releases, postedContent, scope, search]);
  const timelineRange = useMemo(() => {
    if (timelineScale === "all") return null;
    const year = timelineAnchor.getFullYear(), monthIndex = timelineAnchor.getMonth();
    let start: Date, end: Date;
    if (timelineScale === "year") { start = new Date(year, 0, 1); end = new Date(year + 1, 0, 1); }
    else if (timelineScale === "quarter") { const quarterMonth = Math.floor(monthIndex / 3) * 3; start = new Date(year, quarterMonth, 1); end = new Date(year, quarterMonth + 3, 1); }
    else if (timelineScale === "month") { start = new Date(year, monthIndex, 1); end = new Date(year, monthIndex + 1, 1); }
    else if (timelineScale === "week") { start = new Date(year, monthIndex, timelineAnchor.getDate() - timelineAnchor.getDay()); end = new Date(year, monthIndex, timelineAnchor.getDate() - timelineAnchor.getDay() + 7); }
    else { start = new Date(year, monthIndex, timelineAnchor.getDate()); end = new Date(year, monthIndex, timelineAnchor.getDate() + 1); }
    const toKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const periodEnd = new Date(end.getTime() - 86400000);
    const label = timelineScale === "year" ? String(year)
      : timelineScale === "quarter" ? `Q${Math.floor(monthIndex / 3) + 1} ${year}`
      : timelineScale === "month" ? start.toLocaleDateString(undefined, { month: "long", year: "numeric" })
      : timelineScale === "day" ? start.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })
      : `${start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${periodEnd.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
    return { start: toKey(start), end: toKey(end), label: label.toUpperCase() };
  }, [timelineScale, timelineAnchor]);
  const timelineVisibleEvents = useMemo(() => timelineRange ? timelineEvents.filter(event => event.date >= timelineRange.start && event.date < timelineRange.end) : timelineEvents, [timelineEvents, timelineRange]);
  const timelineDomain = useMemo(() => {
    if (timelineRange) return { start: new Date(`${timelineRange.start}T00:00:00`).getTime(), end: new Date(`${timelineRange.end}T00:00:00`).getTime() };
    if (!timelineVisibleEvents.length) return { start: Date.now(), end: Date.now() + 86400000 };
    const dates = timelineVisibleEvents.map(event => new Date(`${event.date}T00:00:00`).getTime());
    const start = Math.min(...dates), last = Math.max(...dates);
    return { start, end: last === start ? start + 86400000 : last + 86400000 };
  }, [timelineRange, timelineVisibleEvents]);
  const timelineRows = useMemo(() => {
    const catalog = [...new Map([...songs, ...releases].map(song => [song.id, song])).values()];
    const claimed = new Set<string>();
    const rows = catalog.map(song => {
      const events = timelineVisibleEvents.filter(event => event.songId === song.id || (!event.songId && event.songName?.trim().toLowerCase() === song.title.trim().toLowerCase()));
      events.forEach(event => claimed.add(event.id));
      return { id: song.id, title: song.title, events };
    }).filter(row => row.events.length).sort((a, b) => a.title.localeCompare(b.title));
    const unlinked = timelineVisibleEvents.filter(event => !claimed.has(event.id));
    if (unlinked.length) rows.push({ id: "__other__", title: "Other Tasks", events: unlinked });
    return rows;
  }, [songs, releases, timelineVisibleEvents]);
  const timelineEventColors = useMemo(() => {
    const colors = new Map<string, string>();
    timelineRows.forEach(row => {
      const hue = [...row.id].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) % 360, 0);
      row.events.forEach(event => colors.set(event.id, `hsl(${hue} 76% 62%)`));
    });
    return colors;
  }, [timelineRows]);
  const timelinePlot = useMemo(() => {
    const height = Math.max(400, timelineRows.length * 72 + 24);
    const rowGap = timelineRows.length ? (height - 24) / timelineRows.length : 0;
    const points = new Map<string, { x: number; y: number }>();
    timelineRows.forEach((row, rowIndex) => {
      const eventsByDate = new Map<string, typeof row.events>();
      row.events.forEach(event => eventsByDate.set(event.date, [...(eventsByDate.get(event.date) || []), event]));
      eventsByDate.forEach(events => events.forEach((event, index) => {
        const timestamp = new Date(`${event.date}T00:00:00`).getTime();
        const x = Math.max(0, Math.min(100, (timestamp - timelineDomain.start) / (timelineDomain.end - timelineDomain.start) * 100));
        const laneY = 12 + rowIndex * rowGap + rowGap / 2;
        const sameDateOffset = (index - (events.length - 1) / 2) * 12;
        points.set(event.id, { x: x * 10, y: laneY + sameDateOffset });
      }));
    });
    const connections = timelineRows.map(row => ({
      id: row.id,
      color: timelineEventColors.get(row.events[0]?.id) || "#ffffff",
      points: [...row.events].sort((a, b) => a.date.localeCompare(b.date)).map(event => points.get(event.id)).filter((point): point is { x: number; y: number } => Boolean(point)),
    })).filter(row => row.points.length > 1);
    return { height, points, connections };
  }, [timelineRows, timelineDomain, timelineEventColors]);
  function shiftTimeline(direction: -1 | 1) {
    setTimelineAnchor(current => {
      const next = new Date(current);
      if (timelineScale === "year") { next.setDate(1); next.setMonth(0); next.setFullYear(next.getFullYear() + direction); }
      else if (timelineScale === "quarter") { next.setDate(1); next.setMonth(Math.floor(next.getMonth() / 3) * 3 + direction * 3); }
      else if (timelineScale === "month") { next.setDate(1); next.setMonth(next.getMonth() + direction); }
      else if (timelineScale === "week") next.setDate(next.getDate() + direction * 7);
      else if (timelineScale === "day") next.setDate(next.getDate() + direction);
      return next;
    });
  }
  const filterOptions = activeColumn === "song" ? [...new Map(tasks.filter(task => task.song_id && task.song).map(task => [task.song_id!, task.song!.title])).entries()].map(([value, label]) => ({ value, label }))
    : activeColumn === "task" ? [...new Set(tasks.map(task => task.title))].sort().map(value => ({ value, label: value }))
    : activeColumn === "date" ? [...new Set(tasks.map(task => task.due_at).filter(Boolean) as string[])].sort().map(value => ({ value, label: value })).concat(tasks.some(task => !task.due_at) ? [{ value: "unscheduled", label: "Unscheduled" }] : [])
    : activeColumn === "category" ? ["music", "editing", "admin"].map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }))
    : activeColumn === "subcategory" ? [...taskSubcategories, { value: "unassigned", label: "No subcategory" }]
    : activeColumn === "status" ? [{ value: "open", label: "Open" }, { value: "completed", label: "Completed" }] : [];
  async function saveStatus(task: Task, status: string) {
    const response = await fetch("/api/admin/tasks", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: task.id, status }) });
    const result = await response.json();
    if (response.ok) {
      setTasks(current => current.map(row => row.id === task.id ? { ...row, status } : row));
      window.dispatchEvent(new CustomEvent("admin-task-updated", { detail: { id: task.id, status } }));
      for (const linked of result.linkedTasks || []) window.dispatchEvent(new CustomEvent("admin-task-updated", { detail: linked }));
    } else setError(result.error || "Unable to save task.");
  }
  async function updateTask(task: Task, values: Record<string, unknown>) {
    setError("");
    try {
      const response = await fetch("/api/admin/tasks", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: task.id, ...values }) });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Unable to update task.");
        return;
      }
      const linkedDueDates: Record<string, string | null> = result.linkedDueDates || {};
      setTasks(current => current.map(row => {
        const updated = row.id === task.id ? { ...row, ...values } : row;
        return row.id in linkedDueDates ? { ...updated, due_at: linkedDueDates[row.id] } : updated;
      }));
    } catch {
      setError("Unable to update task.");
    }
  }
  async function updateReleaseDate(song: Song, release_date: string) {
    const response = await fetch("/api/admin/song-tracker", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: song.id, release_date: release_date || null }) });
    const result = await response.json();
    if (!response.ok) { setError(result.error || "Unable to save the release date. Apply the release-date migration first."); return; }
    await load();
  }
  async function create(event: React.FormEvent) {
    event.preventDefault(); setError("");
    const response = await fetch("/api/admin/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...draft, task_subcategory: draft.task_subcategory || undefined, song_id: draft.business_area === "unreleased_song" ? draft.song_id : null }) });
    const result = await response.json();
    if (!response.ok) { setError(result.error || "Unable to create task."); return; }
    setDraft(blank); setAdding(false); await load();
  }
  const calendarMonths = useMemo(() => {
    if (calendarScale === "week") return [new Date(month)];
    const count = calendarScale === "year" ? 12 : calendarScale === "quarter" ? 3 : 1;
    const startMonth = calendarScale === "year" ? 0 : calendarScale === "quarter" ? Math.floor(month.getMonth() / 3) * 3 : month.getMonth();
    return Array.from({ length: count }, (_, index) => new Date(month.getFullYear(), startMonth + index, 1));
  }, [month, calendarScale]);
  function shiftCalendar(direction: -1 | 1) {
    if (calendarScale === "week") {
      setMonth(current => { const next = new Date(current); next.setDate(next.getDate() + direction * 7); return next; });
      return;
    }
    const monthsToShift = calendarScale === "year" ? 12 : calendarScale === "quarter" ? 3 : 1;
    setMonth(current => new Date(current.getFullYear(), current.getMonth() + direction * monthsToShift, 1));
  }
  function renderCalendarMonth(calendarMonth: Date) {
    const weekStart = new Date(calendarMonth);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    const daysInMonth = calendarScale === "week" ? 7 : new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
    const firstWeekday = calendarScale === "week" ? 0 : new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay();
    const compact = calendarScale === "quarter" || calendarScale === "year";
    return <div key={`${calendarMonth.getFullYear()}-${calendarMonth.getMonth()}`} className="min-w-0">
      {compact && <h4 className="mb-2 text-sm font-bold text-white/75">{calendarMonth.toLocaleDateString(undefined, { month: "long" })}</h4>}
      <div className="grid grid-cols-7">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => <div key={day} className="border-b border-white/[.06] p-1.5 text-center text-[.6rem] text-white/40">{day}</div>)}
        {Array.from({ length: firstWeekday }, (_, index) => <div key={`blank-${index}`} className={`border-b border-r border-white/[.05] bg-black/10 ${compact ? "min-h-10" : "min-h-24 sm:min-h-28"}`} />)}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = calendarScale === "week" ? new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + index) : new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), index + 1);
          const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
          const items = visible.filter(task => task.due_at === key);
          const dayReleases = releases.filter(song => song.release_date?.slice(0, 10) === key);
          const dayContent = postedContent.filter(item => (item.published_at?.slice(0, 10) || item.planned_date) === key && (scope === "all" || scope !== "chxndler_studio") && `${item.title} ${item.song_name || ""}`.toLowerCase().includes(search.toLowerCase()));
          const total = items.length + dayReleases.length + dayContent.length;
          const limit = compact ? 1 : 3;
          return <div key={key} className={`${compact ? "min-h-10 p-0.5" : "min-h-24 p-1.5 sm:min-h-28"} border-b border-r border-white/[.05]`}><span className="text-[.6rem] text-white/45">{calendarScale === "week" ? day.getDate() : index + 1}</span><div className="mt-0.5 space-y-0.5">
            {dayReleases.slice(0, limit).map(song => <Link key={`release-${song.id}`} href={`/admin/songs/${song.id}`} title={`Song released: ${song.title}`} aria-label={`Song released: ${song.title}`} className="block truncate rounded bg-[#F2EF1D]/10 px-1 py-0.5 text-[.58rem] leading-4 text-[#F2EF1D]">★ {song.title}</Link>)}
            {items.slice(0, Math.max(0, limit - dayReleases.length)).map(task => <button key={task.id} type="button" title={`Open task: ${task.title}${task.song ? ` · ${task.song.title}` : ""}`} aria-label={`Open task: ${task.title}${task.song ? ` · ${task.song.title}` : ""}`} onClick={() => { setFocusTaskId(task.id); setView("agenda"); }} className={`block w-full truncate rounded px-1 py-0.5 text-left text-[.55rem] hover:brightness-125 focus-visible:outline focus-visible:outline-1 focus-visible:outline-white ${task.status === "done" ? "opacity-55 line-through" : ""}`} style={{ background: `${categoryColors[task.task_category || "admin"]}20`, color: categoryColors[task.task_category || "admin"] }}>{task.status === "done" ? "✓ " : ""}{task.title}</button>)}
            {dayContent.slice(0, Math.max(0, limit - dayReleases.length - items.length)).map(item => <div key={`posted-${item.id}`} title={`Content posted${item.song_name ? ` · ${item.song_name}` : ""}`} className="truncate rounded bg-[#68D7B0]/15 px-1 py-0.5 text-[.55rem] text-[#68D7B0]">Posted · {item.title}</div>)}
            {total > limit && <small className="text-[.55rem] text-white/40">+{total - limit} more</small>}
          </div></div>;
        })}
      </div>
    </div>;
  }
  const calendarTitle = calendarScale === "week" ? (() => {
    const start = new Date(month);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return `${start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  })() : calendarScale === "year" ? String(month.getFullYear()) : calendarScale === "quarter" ? `Q${Math.floor(month.getMonth() / 3) + 1} ${month.getFullYear()}` : month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const groupTasksBySong = (rows: Task[]) => {
    const groups = new Map<string, { label: string; tasks: Task[] }>();
    for (const task of rows) {
      const key = task.song?.id || task.song_id || `work:${task.business_area}`;
      const label = task.song?.title || (task.business_area === "chxndler_studio" ? "CHXNDLER STUDIO" : task.business_area === "unreleased_song" ? "UNRELEASED SONGS" : "CHXNDLER TASKS");
      const group = groups.get(key) || { label, tasks: [] };
      group.tasks.push(task);
      groups.set(key, group);
    }
    const grouped = [...groups.values()];
    if (dateSort) {
      const compareDates = (a: Task, b: Task) => {
        if (!a.due_at && !b.due_at) return 0;
        if (!a.due_at) return 1;
        if (!b.due_at) return -1;
        return a.due_at.localeCompare(b.due_at) * (dateSort === "asc" ? 1 : -1);
      };
      grouped.forEach(group => group.tasks.sort(compareDates));
      grouped.sort((a, b) => compareDates(a.tasks[0], b.tasks[0]));
    } else {
      grouped.forEach(group => { if (group.tasks[0]?.song_id) group.tasks.sort(compareSongWorkflowTasks); });
      grouped.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
    }
    return grouped;
  };
  // The square cover and every CHXNDLER Card step open the same view, so the art, card and text stay together.
  const renderCardButton = (task: Task) => {
    const { song } = task;
    const isSquareCover = /\bsquare cover art\b/i.test(task.title);
    if (!song || task.content_item_id || (!isSquareCover && !isChxndlerCardTask(task))) return null;
    return <button type="button" aria-haspopup="dialog" aria-label={`View ${isSquareCover ? "cover art" : "card"} for ${song.title}`} onClick={() => setCardSong({ id: song.id, title: song.title })} className="min-h-6 shrink-0 rounded-md border border-[#A78BFA]/45 px-2.5 text-xs font-semibold text-[#C4B5FD] transition hover:bg-[#A78BFA]/15 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">{isSquareCover ? "View art" : "View card"}</button>;
  };
  const renderSubcategory = (task: Task) => <SubcategorySelect
    label={`Subcategory for ${task.title}`}
    value={task.task_subcategory || ""}
    emptyLabel="No subcategory"
    onChange={value => updateTask(task, { task_subcategory: value || null })}
    iconOnlyOnPhones
    className="w-full min-w-0 rounded-md border border-white/10 bg-[#111116] px-2 py-1 text-xs leading-[1.125rem] text-white/75"
  />;
  const renderTaskRows = (rows: Task[]) => {
    const parentIds = new Map(rows.map(task => [task.id, songTaskParentId(task, rows)]));
    const roots = rows.filter(task => !parentIds.get(task.id) || !parentIds.has(parentIds.get(task.id)!));
    const placed = placeSongArtworkTasks(roots);
    const renderRow = (task: Task) => {
      const children = placeSongArtworkTasks(rows.filter(child => parentIds.get(child.id) === task.id));
      if (isChxndlerCardTask(task)) children.sort(compareSongWorkflowTasks);
      const category = task.task_category || "admin";
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const overdue = task.status !== "done" && Boolean(task.due_at && task.due_at < today);
      const completed = task.status === "done";
      return <article key={task.id} className={`min-w-0 rounded-lg border px-3 py-[.1875rem] sm:px-4 ${rowPadding} ${completed ? "border-emerald-400/40 bg-emerald-500/[.12]" : overdue ? "border-red-400/40 bg-red-500/[.12]" : "border-white/10 bg-white/[.025]"}`} style={{ borderLeftColor: completed ? "#34D399" : overdue ? "#F87171" : categoryColors[category], borderLeftWidth: 3 }}>
        <div className={`grid min-w-0 grid-cols-[2.25rem_3.25rem_minmax(0,1fr)_2.5rem] sm:grid-cols-[2.25rem_9rem_minmax(0,1fr)_2.5rem] items-center gap-x-2 gap-y-1 ${taskColumns}`}>
          <TaskRowIcon task={task} category={category}/>
          <div className="col-span-2 min-w-0 md:col-span-1"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="min-w-0 break-words text-sm font-bold leading-tight text-white">{task.title}</h3>{renderCardButton(task)}</div>{task.description && !generatedDescriptions.has(task.description) && <p className="mt-1 text-sm text-white/65">{task.description}</p>}{isExpenseTask(task) && <a href="/admin?view=finance" className="mt-2 inline-block text-sm text-[#ff76bd]">Open Finance ↗</a>}{task.content && <Link href={`/admin/songs/${task.content.song_id}?tab=content&content=${task.content.id}`} className="mt-2 inline-block text-sm text-[#ff76bd]">{task.content.title} · Open content ↗</Link>}</div>
          <TaskCategoryControl category={category} taskTitle={task.title} onChange={task_category => void updateTask(task, { task_category })}/>
          {renderSubcategory(task)}
          <TaskDate title={task.title} value={task.due_at} overdue={overdue} disabled={isLinkedSongTask(task)} onChange={due_at => void updateTask(task, { due_at })}/>
          <label className="col-start-4 row-start-1 flex min-h-7 cursor-pointer items-center justify-center md:col-start-auto md:row-start-auto"><TaskCheckbox checked={completed} onChange={event => void saveStatus(task, event.target.checked ? "done" : "todo")} aria-label={`${completed ? "Mark" : "Complete"} ${task.title}`}/></label>
        </div>
        {children.length > 0 && <div className="my-1.5 space-y-1 border-l border-white/10 pl-3 sm:ml-4 sm:pl-4 md:-mr-[calc(.5rem_+_1px)]">{children.map(child => { const childCategory = child.task_category || "admin"; const childCompleted = child.status === "done"; const childOverdue = !childCompleted && Boolean(child.due_at && child.due_at < today); return <div key={child.id} className={`grid min-w-0 grid-cols-[2.25rem_3.25rem_minmax(0,1fr)_2.5rem] sm:grid-cols-[2.25rem_9rem_minmax(0,1fr)_2.5rem] items-center gap-x-2 gap-y-1 rounded-lg border px-2 py-[.1875rem] ${taskColumns} ${childCompleted ? "border-emerald-400/30 bg-emerald-500/[.12]" : childOverdue ? "border-red-400/35 bg-red-500/[.12]" : "border-transparent bg-black/20"}`}><TaskRowIcon task={child} category={childCategory}/><span className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-white/75 md:col-span-1"><span className="min-w-0 break-words">↳ {child.title}</span>{renderCardButton(child)}</span><TaskCategoryControl category={childCategory} taskTitle={child.title} onChange={task_category => void updateTask(child, { task_category })}/>{renderSubcategory(child)}<TaskDate title={child.title} value={child.due_at} overdue={childOverdue} disabled={isLinkedSongTask(child)} onChange={due_at => void updateTask(child, { due_at })}/><label className="col-start-4 row-start-1 flex cursor-pointer items-center justify-center md:col-start-auto md:row-start-auto"><TaskCheckbox checked={childCompleted} onChange={event => void saveStatus(child, event.target.checked ? "done" : "todo")} aria-label={`${childCompleted ? "Mark" : "Complete"} ${child.title}`}/></label></div>; })}</div>}
      </article>;
    };
    const madeFrom = new Map(placed.map(task => [task.id, artworkSource(task, placed)?.id]));
    // Artwork hangs off the task it is made from. Lines start in the gap above, and carry on down the side to reach the next one.
    const renderTree = (task: Task): ReactNode => {
      const made = placed.filter(row => madeFrom.get(row.id) === task.id);
      if (!made.length) return renderRow(task);
      return <div key={task.id} className="min-w-0 space-y-1">
        {renderRow(task)}
        {made.map((child, index) => {
          const last = index === made.length - 1;
          const color = /^(create )?sky\b/i.test(child.title) ? "#42B8E8" : /^(create )?spotify canvas\b/i.test(child.title) ? "#1ED760" : "#F472B6";
          return <div key={child.id} className="grid min-w-0 grid-cols-[1rem_minmax(0,1fr)] pl-2 sm:grid-cols-[1.5rem_minmax(0,1fr)] sm:pl-4">
            <span aria-hidden="true" className="-mt-1 flex flex-col">
              <span className={`h-[1.4rem] shrink-0 border-b border-l ${last ? "rounded-bl-lg" : ""}`} style={{ borderColor: color }}/>
              {!last && <span className="flex-1 border-l" style={{ borderColor: color }}/>}
            </span>
            <div className="min-w-0">{renderTree(child)}</div>
          </div>;
        })}
      </div>;
    };
    return placed.filter(task => !madeFrom.get(task.id)).map(renderTree);
  };
  // While searching or opening one task, sections start open so a match is never hidden. Those toggles are not remembered.
  const collapseId = (id: string) => focusTaskId || search.trim() ? `search:${id}` : id;
  const toggleSection = (event: MouseEvent, id: string) => {
    event.preventDefault();
    const next = new Set(collapsedIds);
    if (!next.delete(id)) next.add(id);
    setCollapsedIds(next);
    try { window.localStorage.setItem(collapsedStorageKey, JSON.stringify([...next].filter(item => !item.startsWith("search:")))); } catch { /* still collapses for this visit */ }
  };
  const songKey = (task?: Task) => task?.song_id || `work:${task?.business_area}`;
  const renderSectionBlock = (label: string, color: string, rows: Task[], count: ReactNode = rows.length) => {
    if (!rows.length) return null;
    const id = collapseId(`${songKey(rows[0])}:${label}`);
    return <details open={!collapsedIds.has(id)} className="group/section rounded-xl border" style={{ borderColor: `${color}40`, backgroundColor: `${color}08` }}>
    <summary onClick={event => toggleSection(event, id)} className="flex cursor-pointer list-none items-center justify-between px-3 py-1.5 text-xs font-bold uppercase tracking-wider marker:hidden" style={{ color }}><span>{label}<span className="ml-2 font-medium text-white/45">{count}</span></span><span aria-hidden="true" className="text-white/55 transition-transform group-open/section:rotate-180">⌄</span></summary>
    <div className="space-y-1 border-t p-1.5 [--task-row-pr:var(--task-section-row-pr)]" style={{ borderColor: `${color}26` }}>{renderTaskRows(rows)}</div>
    </details>;
  };
  // Always instrumental, lyrics, vocals, mix, then layback, whatever the dates or sorting.
  const renderProductionSection = (rows: Task[]) => renderCountedSection("Production", "#8ED5FF", "production", [...rows].sort(compareSongWorkflowTasks));
  // Finished tasks sit in Completed, so count them from the song's full list.
  const renderCountedSection = (label: string, color: string, section: "production" | "musicVideo", rows: Task[]) => {
    if (!rows.length) return null;
    const all = splitSongTaskSections(tasks.filter(task => songKey(task) === songKey(rows[0])))[section];
    const done = all.filter(task => task.status === "done").length;
    const complete = done === all.length;
    return renderSectionBlock(label, complete ? "#34D399" : color, rows, complete ? "Complete" : `${done}/${all.length}`);
  };
  const renderCoverArtSection = (rows: Task[]) => {
    const { done, total, complete } = coverArtProgress(tasks, rows[0]?.song_id);
    return renderSectionBlock("Cover Art", complete ? "#34D399" : "#F472B6", rows, complete ? "Complete" : `${done}/${total}`);
  };
  const isCardStep = (task: Task) => Boolean(task.song_workflow_key?.startsWith("card_step_"));
  // "Create CHXNDLER Card" completes on its own once its steps are done, so it is the section heading rather than a row.
  const renderCardSection = (rows: Task[]) => {
    const cards = rows.filter(isChxndlerCardTask);
    if (!cards.length) return null;
    const steps = tasks.filter(task => isCardStep(task) && cards.some(card => card.id === task.parent_task_id || card.id === task.id || (isCardStep(card) && card.parent_task_id === task.parent_task_id)));
    if (!steps.length) return renderSectionBlock("CHXNDLER Card", "#A78BFA", cards);
    const visibleSteps = cards.filter(isCardStep);
    const done = steps.filter(step => step.status === "done").length;
    const complete = done === steps.length;
    return renderSectionBlock("CHXNDLER Card", complete ? "#34D399" : "#A78BFA", [...(visibleSteps.length ? visibleSteps : steps)].sort(compareSongWorkflowTasks), complete ? "Complete" : `${done}/${steps.length}`);
  };
  async function toggleContent(item: ContentRowItem, key: ContentFlag) {
    if (savingContentIds.has(item.id)) return;
    setError("");
    setSavingContentIds(current => new Set(current).add(item.id));
    setSongContent(current => current.map(row => row.id === item.id ? { ...row, [key]: !item[key] } : row));
    try {
      const response = await fetch("/api/admin/song-content-checklist", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: item.id, [key]: !item[key] }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setSongContent(current => current.map(row => row.id === item.id ? { ...row, ...result.item } : row));
    } catch (reason) {
      setSongContent(current => current.map(row => row.id === item.id ? { ...row, [key]: item[key] } : row));
      setError(reason instanceof Error && reason.message ? reason.message : "Unable to save this content.");
    } finally {
      setSavingContentIds(current => { const next = new Set(current); next.delete(item.id); return next; });
    }
  }
  // The list only loads what its rows show, so the full item is fetched when one is opened.
  async function openContent(id: string) {
    setError("");
    try {
      const response = await fetch(`/api/admin/content-items?id=${id}&pageSize=10`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.items?.[0]) throw new Error(result.error);
      setContentPanel({ item: result.items[0], songs: result.songs || [] });
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : "Unable to open this content.");
    }
  }
  const renderContentSection = (songId: string | null | undefined) => {
    // Content has no task category, subcategory or due date, so it steps aside while those filters are on.
    const { task, date, subcategory, category, status } = quickFilters;
    if (!songId || focusTaskId || task || date || subcategory || category) return null;
    const query = search.trim().toLowerCase();
    const all = songContent.filter(item => item.song_id === songId);
    const items = all.filter(item => (!query || `${item.title} ${item.canonical_song_title || ""}`.toLowerCase().includes(query)) && (!status || Boolean(item.published) === (status === "completed")));
    const song = tasks.find(task => task.song_id === songId)?.song;
    // Starts closed: a song can have dozens of rows. Remembered once opened.
    const id = collapseId(`open:${songId}:Content`);
    return <TaskContentSection items={items} cover={song ? songCoverPath(song.slug, song.title) : null} posted={all.filter(item => item.published).length} total={all.length} open={collapsedIds.has(id)} busyIds={savingContentIds} onToggleOpen={event => toggleSection(event, id)} onOpenItem={item => void openContent(item.id)} onToggleFlag={(item, key) => void toggleContent(item, key)}/>;
  };
  const renderTaskSections = (rows: Task[]) => {
    const { production, coverArt, musicVideo, other } = splitSongTaskSections(rows);
    return <>
      {renderProductionSection(production)}
      {renderCoverArtSection(coverArt)}
      {renderCardSection(other)}
      {renderTaskRows(other.filter(task => !isChxndlerCardTask(task)))}
      {renderCountedSection("Music Video", "#FB7185", "musicVideo", musicVideo)}
    </>;
  };
  const songsWithOpenProduction = new Set(tasks.filter(task => task.status !== "done" && isProductionTask(task)).map(task => task.song_id));
  const statusInGroup = (task: Task, rows: Task[]) => {
    if (task.parent_task_id && task.song_workflow_key?.startsWith("card_step_")) {
      return rows.find(parent => parent.id === task.parent_task_id)?.status ?? task.status;
    }
    // Production stays together, so its steps always read in order.
    if (isProductionTask(task)) return songsWithOpenProduction.has(task.song_id) ? "todo" : "done";
    // Cover Art stays together until the whole section is finished.
    if (isCoverArtStep(task)) return coverArtProgress(tasks, task.song_id).complete ? "done" : "todo";
    return task.status;
  };
  const renderAgendaGroups = (rows: Task[]) => groupTasksBySong(rows).map(songGroup => {
    const { open: openTasks, completed: completedTasks } = splitSongTaskRows(songGroup.tasks, task => statusInGroup(task, songGroup.tasks));
    const color = songGroup.tasks[0]?.song?.title ? songColor(songGroup.tasks[0].song.title) : "#FFFFFF";
    const groupId = collapseId(`song:${songKey(songGroup.tasks[0])}`);
    return <details key={songGroup.tasks[0]?.song_id || songGroup.label} open={!collapsedIds.has(groupId)} className="group/song rounded-xl border bg-white/[.015]" style={{ borderColor: `${color}45` }}>
      <summary onClick={event => toggleSection(event, groupId)} className="flex cursor-pointer list-none items-center justify-between border-b border-white/10 px-4 py-2 text-sm font-bold uppercase tracking-wide marker:hidden" style={{ color }}><span>{songGroup.label}<span className="ml-2 text-xs font-medium text-white/45">{songGroup.tasks.length}</span></span><span aria-hidden="true" className="text-white/55 transition-transform group-open/song:rotate-180">⌄</span></summary>
      <div className={`space-y-1.5 p-3 ${songRowInset}`}>{renderTaskSections(openTasks)}{renderContentSection(songGroup.tasks[0]?.song_id)}{completedTasks.length > 0 && <details className="rounded-lg border border-emerald-400/20 bg-emerald-500/[.04]"><summary className="cursor-pointer list-none px-3 py-2 text-xs font-bold text-emerald-200/75 marker:hidden">Completed <span className="ml-1 text-emerald-100/45">{completedTasks.length}</span><span className="float-right text-emerald-100/45">＋</span></summary><div className={`space-y-1 border-t border-emerald-400/10 p-2 ${completedRowInset}`}>{renderProductionSection(completedTasks.filter(isProductionTask))}{renderCoverArtSection(completedTasks.filter(isCoverArtStep))}{renderCardSection(completedTasks)}{renderTaskRows(completedTasks.filter(task => !isProductionTask(task) && !isCoverArtStep(task) && !isChxndlerCardTask(task)))}</div></details>}</div>
    </details>;
  });
  return <section>
    <article className="mb-6 flex min-h-40 flex-col justify-between gap-4 rounded-2xl border border-[#F2EF1D]/35 bg-[#F2EF1D]/[.05] p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5">
      <div style={{ color: selectedTaskCategory ? categoryColors[selectedTaskCategory as keyof typeof categoryColors] : "#F2EF1D" }}>
        <span className="block text-xs font-black uppercase tracking-[.16em]">{quickFilters.status ? `${countedStatus} ` : ""}{selectedTaskCategory || "Tasks"}</span>
        <strong className="mt-2 block text-5xl font-black leading-none tabular-nums">{headlineCount}</strong>
        {selectedSubcategoryBar && <span className="mt-2 block text-xs font-bold">{selectedSubcategoryBar.label}</span>}
        {selectedTaskCategory && <button type="button" onClick={() => openChartCategory("")} className="mt-2 min-h-9 rounded-md text-xs font-semibold text-white/65 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">← All categories</button>}
      </div>
      {selectedTaskCategory ? <div role="group" aria-label={`${countedStatus === "open" ? "Open" : "Completed"} ${selectedTaskCategory} tasks by subcategory`} className="grid min-h-32 min-w-0 flex-1 auto-cols-[minmax(4.25rem,1fr)] grid-flow-col items-stretch gap-2 overflow-x-auto border-t border-white/10 pt-4 sm:max-w-xl sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
        {subcategoryBreakdown.length ? subcategoryBreakdown.map(({ value, label, count }) => {
          const maxCount = Math.max(1, ...subcategoryBreakdown.map(item => item.count));
          const selected = selectedTaskSubcategory === value;
          return <button key={value} type="button" aria-pressed={selected} aria-label={`Filter ${selectedTaskCategory} tasks by ${label}: ${count} ${countedStatus}`} onClick={() => setColumnFilter("subcategory", selected ? "" : value)} style={{ color: subcategoryBarColors[value] }} className={`flex min-h-28 min-w-0 flex-col items-center justify-end gap-1 rounded-md pb-1 transition hover:bg-white/[.04] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white ${selected ? "bg-white/[.06]" : selectedTaskSubcategory ? "opacity-50" : ""}`}>
            <span className="text-xs font-bold tabular-nums">{count}</span>
            <span className="w-full max-w-14 rounded-t-md bg-current" style={{ height: `${Math.max(0.2, count / maxCount * 4.5)}rem` }}/>
            <span className="flex min-h-8 items-start text-center text-[.65rem] font-bold leading-tight">{label}</span>
          </button>;
        }) : <p className="self-center text-sm text-white/55">No {countedStatus} {selectedTaskCategory} tasks.</p>}
      </div> : <div role="group" aria-label={`${countedStatus === "open" ? "Open" : "Completed"} tasks by category`} className="grid min-h-32 min-w-0 flex-1 grid-cols-3 items-end gap-2 border-t border-white/10 pt-4 sm:max-w-md sm:gap-6 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
        {categoryBreakdown.map(({ category, count, color }) => {
          const maxCount = Math.max(1, ...categoryBreakdown.map(item => item.count));
          const height = count ? Math.max(3, count / maxCount * 72) : 0;
          const CategoryIcon = taskCategoryOptions.find(option => option.value === category)?.Icon || ClipboardList;
          return <button key={category} type="button" aria-label={`Show ${category} tasks by subcategory: ${count} ${countedStatus}`} onClick={() => openChartCategory(category)} className="flex min-h-28 min-w-0 flex-col items-center justify-end gap-1 rounded-md pb-1 transition hover:bg-white/[.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" style={{ color }}>
            <span className="text-xs font-bold tabular-nums">{count}</span>
            <span className="w-full max-w-14 rounded-t-md" style={{ height, backgroundColor: color }}/>
            <span className="whitespace-nowrap text-[.6rem] font-bold uppercase tracking-wide sm:tracking-wider">{category}</span>
            <CategoryIcon aria-hidden="true" className="mt-0.5 h-4 w-4" strokeWidth={2.2}/>
          </button>;
        })}
      </div>}
    </article>
    <div className="mb-5 flex items-center gap-2 sm:gap-3">
      <input aria-label="Search Tasks and Songs" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search Tasks and Songs" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 p-3 text-sm"/>
      <button type="button" aria-label={adding ? "Close task form" : "Add task"} aria-expanded={adding} onClick={() => setAdding(value => !value)} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#ff3ea5] text-2xl font-bold leading-none text-black">{adding ? "×" : "+"}</button>
      <div role="group" aria-label="Task view" className="flex shrink-0 gap-0.5 rounded-lg border border-white/10 bg-[#111116] p-1 sm:gap-1">{taskViews.map(({ value, label, Icon, color }) => <button key={value} type="button" title={label} aria-label={label} aria-pressed={view === value} onClick={() => setView(value)} className={`flex h-9 min-w-9 items-center justify-center gap-2 rounded-md text-sm font-semibold uppercase transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white lg:px-3 ${view === value ? "bg-white/10" : "opacity-60 hover:opacity-100"}`} style={{ color }}><Icon aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2}/><span className="hidden lg:inline">{label}</span></button>)}</div>
    </div>
    {focusTaskId && <div className="mb-3 flex items-center gap-2 text-xs text-white/50"><span>Linked task</span><button type="button" onClick={() => { setFocusTaskId(""); const params = new URLSearchParams(window.location.search); params.delete("task"); window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`); }} className="font-semibold text-[#FD52AF]">Show all tasks</button></div>}
    {adding && <form onSubmit={create} className="mb-5 grid gap-3 rounded-xl border border-[#ff3ea5]/25 bg-white/[.03] p-4 sm:grid-cols-2"><label className="text-xs text-white/55">Business<select value={draft.business_area} onChange={event => setDraft(current => ({ ...current, business_area: event.target.value as Scope }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black p-2.5 text-sm text-white">{scopes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>{draft.business_area === "unreleased_song" && <label className="text-xs text-white/55">Song<select required value={draft.song_id} onChange={event => setDraft(current => ({ ...current, song_id: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black p-2.5 text-sm text-white"><option value="">Choose a song</option>{songs.map(song => <option key={song.id} value={song.id}>{song.title}</option>)}</select></label>}<label className="text-xs text-white/55">Color category<select value={draft.task_category} onChange={event => setDraft(current => ({ ...current, task_category: event.target.value as typeof current.task_category }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black p-2.5 text-sm text-white"><option value="music">Music</option><option value="editing">Editing</option><option value="admin">Admin</option></select></label>
      <label className="text-xs text-white/55">Subcategory
        <span className="mt-1 block"><SubcategorySelect label="Subcategory" value={draft.task_subcategory} emptyLabel="Automatic"
          onChange={value => setDraft(current => ({ ...current, task_subcategory: value }))}
          className="w-full rounded-lg border border-white/10 bg-black p-2.5 text-sm text-white"/></span>
      </label><label className="text-xs text-white/55">Priority<select value={draft.priority} onChange={event => setDraft(current => ({ ...current, priority: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black p-2.5 text-sm text-white"><option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option></select></label><label className="text-xs text-white/55 sm:col-span-2">Task<input required maxLength={180} value={draft.title} onChange={event => setDraft(current => ({ ...current, title: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-sm text-white" placeholder="What needs to happen?"/></label><label className="text-xs text-white/55 sm:col-span-2">Notes<textarea rows={2} value={draft.description} onChange={event => setDraft(current => ({ ...current, description: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 p-2.5 text-sm text-white"/></label><label className="text-xs text-white/55">Schedule date<input type="date" value={draft.due_at} onChange={event => setDraft(current => ({ ...current, due_at: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-black p-2.5 text-sm text-white"/></label><button className="justify-self-start self-end rounded-lg border border-white/20 px-4 py-2 text-sm">Create task</button></form>}
    {error && <p className="mb-4 rounded-lg border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-200">{error}</p>}
    {loading ? <p className="rounded-xl border border-white/10 p-8 text-center text-white/45">Loading tasks…</p> : <>
      {view === "calendar" && <div className="mb-4 overflow-hidden rounded-xl border border-white/10 bg-[#111116]/70"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4"><button type="button" onClick={() => shiftCalendar(-1)} aria-label="Previous calendar period" className="rounded-lg border border-white/10 px-3 py-1.5">←</button><label className="relative cursor-pointer font-bold hover:text-[#FD52AF]" title="Click to choose a month"><span>{calendarTitle}</span><input type="month" aria-label="Choose calendar month" value={`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`} onChange={event => { const [year, selectedMonth] = event.target.value.split("-").map(Number); if (year && selectedMonth) setMonth(new Date(year, selectedMonth - 1, 1)); }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" /></label><div className="flex items-center gap-3"><label className="sr-only" htmlFor="calendar-zoom">Calendar time period</label><select id="calendar-zoom" aria-label="Calendar time period" value={calendarScale} onChange={event => setCalendarScale(event.target.value as typeof calendarScale)} className="rounded-lg border border-white/10 bg-[#111116] px-3 py-2 text-sm"><option value="week">Week</option><option value="month">Month</option><option value="quarter">Quarter</option><option value="year">Year</option></select><button type="button" onClick={() => shiftCalendar(1)} aria-label="Next calendar period" className="rounded-lg border border-white/10 px-3 py-1.5">→</button></div></div><div className={`grid gap-4 p-4 ${calendarScale === "year" ? "grid-cols-2 xl:grid-cols-4" : calendarScale === "quarter" ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" : "grid-cols-1"}`}>{calendarMonths.map(renderCalendarMonth)}</div></div>}
      {view === "calendar" && releases.some(song => !song.release_date) && <section className="mb-4 rounded-xl border border-[#FD52AF]/20 bg-[#111116]/70 p-4"><h3 className="font-semibold text-[#ff9dcd]">Released songs without a release date</h3>{!releaseDatesAvailable && <p className="mt-1 text-xs text-amber-200/80">Release dates are unavailable until the database migration is applied: supabase/migrations/20261130_add_song_release_date.sql</p>}<div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{releases.filter(song => !song.release_date).map(song => <label key={song.id} className="flex items-center justify-between gap-3 rounded-lg bg-black/20 px-3 py-2"><Link href={`/admin/songs/${song.id}`} className="min-w-0 truncate text-sm text-white/80 hover:text-[#ff9dcd]">{song.title}</Link><input aria-label={`Release date for ${song.title}`} type="date" disabled={!releaseDatesAvailable} value="" onChange={event => void updateReleaseDate(song, event.target.value)} className="w-36 shrink-0 rounded-md border border-white/10 bg-[#09090c] px-2 py-1.5 text-xs text-white/75 disabled:cursor-not-allowed disabled:opacity-40" /></label>)}</div></section>}
      {view !== "calendar" && view !== "timeline" && <div className={`relative mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-2 md:grid md:gap-2 md:pl-4 md:pr-12 ${taskColumns}`}>
        <span aria-hidden="true" className="hidden md:block"/>
        {([["task", "Task"], ["category", "Category"], ["subcategory", "Subcategory"], ["date", "Date"], ["status", "Status"]] as const).map(([key, label]) => {
          const isDate = key === "date";
          const expanded = activeColumn === key;
          return <div key={key} className={`flex min-w-0 items-center whitespace-nowrap md:relative ${key === "status" ? "md:justify-center" : ""}`}>
            <button data-task-filter type="button" onClick={() => isDate ? setDateSort(current => current === "asc" ? "desc" : "asc") : setActiveColumn(expanded ? null : key)} aria-expanded={isDate ? undefined : expanded} aria-label={isDate ? `Sort tasks by date${dateSort ? `, ${dateSort === "asc" ? "ascending" : "descending"}` : ""}` : `${label} filter`} className={`text-left text-xs font-bold uppercase tracking-wide transition hover:text-white ${quickFilters[key] ? "text-[#ff9dcd]" : expanded || (isDate && dateSort) ? "text-white" : "text-white/65"}`}>
              {label}<span aria-hidden="true" className="ml-1 text-[.65rem] text-[#FD52AF]">{isDate ? dateSort === "asc" ? "↑" : dateSort === "desc" ? "↓" : "↕" : expanded ? "⌃" : "⌄"}</span>
            </button>
            {isDate && <button data-task-filter type="button" onClick={() => setActiveColumn(expanded ? null : "date")} aria-label="Filter tasks by date" aria-expanded={expanded} className="ml-1 text-[.65rem] text-white/55 hover:text-white">{expanded ? "⌃" : "⌄"}</button>}
            {expanded && <div data-task-filter className={`absolute inset-x-2 top-full z-30 mt-2 rounded-lg border border-white/10 bg-[#15151b] p-2 shadow-xl max-md:max-w-56 md:w-48 ${key === "status" ? "md:left-auto md:right-0" : "md:left-0 md:right-auto"}`}>
              {key === "subcategory" || key === "category" || key === "status" ? <div role="group" aria-label={`Filter ${label.toLowerCase()}`} className="max-h-[60vh] space-y-0.5 overflow-y-auto">
                {[{ value: "", label: iconFilters[key] }, ...filterOptions].map(option => { const selected = (quickFilters[key] || "") === option.value; const { icon, color } = filterChoice(key, option.value); return <button key={option.value || "all"} type="button" autoFocus={selected} aria-pressed={selected} onClick={() => { setColumnFilter(key, option.value); setActiveColumn(null); }} style={color ? { color } : undefined} className={`flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition hover:bg-white/[.07] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] ${selected ? "bg-white/[.08] font-semibold text-white" : "text-white/75"}`}>{icon}<span className="min-w-0 flex-1 truncate">{option.label}</span>{selected && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#FD52AF]"/>}</button>; })}
              </div> : <>
              <label className="mb-2 block text-xs font-semibold text-white/70" htmlFor={`task-filter-${key}`}>Filter {label.toLowerCase()}</label>
              <select id={`task-filter-${key}`} autoFocus value={quickFilters[key] || ""} onChange={event => { setColumnFilter(key, event.target.value); setActiveColumn(null); }} className="w-full rounded-md border border-white/10 bg-[#09090c] px-3 py-2 text-sm text-white" style={{ colorScheme: "dark" }}>
                <option value="">All {key}s</option>
                {filterOptions.map(option => <option key={option.value} value={option.value} style={{ backgroundColor: "#09090c", color: "#ffffff" }}>{option.label}</option>)}
              </select>
              </>}
              {quickFilters[key] && <button type="button" onClick={() => { setColumnFilter(key, ""); setActiveColumn(null); }} className="mt-2 rounded-md px-2 py-1 text-xs font-semibold text-[#ff9dcd] hover:bg-white/[.05]">Clear filter</button>}
              {activeFilterCount > 1 && <button type="button" onClick={() => { setQuickFilters({}); setActiveColumn(null); }} className="mt-2 rounded-md px-2 py-1 text-xs font-semibold text-white/65 hover:bg-white/[.05] hover:text-white">Clear all filters</button>}
            </div>}
          </div>;
        })}
      </div>}
      {view !== "calendar" && (view === "timeline" ? <section className="mb-5 overflow-hidden rounded-xl border border-white/10 bg-[#111116]/70"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-3"><div className="order-2 flex flex-wrap gap-1 rounded-lg bg-black/30 p-1">{(["all", "year", "quarter", "month", "week", "day"] as const).map(scale => <button key={scale} type="button" onClick={() => { setTimelineScale(scale); if (scale !== "all") setTimelineAnchor(new Date()); }} aria-pressed={timelineScale === scale} className={"rounded-md px-3 py-2 text-xs font-semibold " + (timelineScale === scale ? "bg-white/15 text-white" : "text-white/50 hover:text-white")}>{scale === "all" ? "All" : scale === "year" ? "Year" : scale === "quarter" ? "Quarter" : scale === "month" ? "Month" : scale === "week" ? "Week" : "Day"}</button>)}</div><div className="order-1 flex items-center gap-2"><button type="button" disabled={timelineScale === "all"} onClick={() => shiftTimeline(-1)} aria-label="Previous timeline period" className="rounded-md border border-white/10 px-3 py-1.5 text-sm disabled:opacity-35">←</button><span className="min-w-40 text-center text-base font-extrabold tracking-wide text-white/90 sm:text-lg">{timelineRange?.label || "ALL DATES"}</span><button type="button" disabled={timelineScale === "all"} onClick={() => shiftTimeline(1)} aria-label="Next timeline period" className="rounded-md border border-white/10 px-3 py-1.5 text-sm disabled:opacity-35">→</button></div></div><div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_15rem]"><div className="min-w-0"><div className="relative h-9 border-b border-white/10">{Array.from({ length: 5 }, (_, index) => { const tickTime = timelineDomain.start + (timelineDomain.end - timelineDomain.start) * index / 4; const tickDate = new Date(index === 4 ? tickTime - 86400000 : tickTime); const tickLabel = timelineScale === "year" || timelineScale === "all" ? tickDate.toLocaleDateString(undefined, { month: "short", year: timelineScale === "all" ? "2-digit" : undefined }) : timelineScale === "quarter" ? tickDate.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : tickDate.toLocaleDateString(undefined, { month: "numeric", day: "numeric" }); const positionStyle = index === 0 ? { left: "0%" } : index === 4 ? { right: "0%" } : { left: (index * 25) + "%" }; return <div key={index} className="absolute inset-y-0 flex flex-col justify-end text-[.58rem] text-white/40" style={positionStyle}><span className="mb-1 -translate-x-1/2 whitespace-nowrap">{tickLabel}</span><i className="absolute bottom-0 h-2 border-l border-white/15"/></div>; })}</div><div className="relative mt-3" style={{ height: timelinePlot.height }}><span aria-hidden="true" className="absolute inset-x-0 top-1/2 border-t border-white/20"/>{Array.from({ length: 5 }, (_, index) => <i key={index} aria-hidden="true" className="absolute inset-y-0 border-l border-white/[.05]" style={index === 0 ? { left: "0%" } : index === 4 ? { right: "0%" } : { left: (index * 25) + "%" }}/>)}<svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 1000 ${timelinePlot.height}`} preserveAspectRatio="none">{timelinePlot.connections.map(connection => <polyline key={connection.id} points={connection.points.map(point => `${point.x},${point.y}`).join(" " )} fill="none" stroke={connection.color} strokeOpacity=".55" strokeWidth="2" />)}</svg>{timelineVisibleEvents.map(event => { const point = timelinePlot.points.get(event.id)!; const color = timelineEventColors.get(event.id) || "#ffffff"; const nearRightEdge = point.x / 10 > 78; return <div key={event.id} className="group absolute z-10 h-0 w-0" style={{ left: point.x / 10 + "%", top: point.y }}><button type="button" aria-label={event.date + ": " + event.title + ", " + event.detail + ", " + (event.done ? "Completed" : "Open")} className="absolute left-0 top-0 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#111116] shadow-[0_0_0_1px_rgba(255,255,255,.25)] transition hover:z-20 hover:scale-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" style={{ backgroundColor: color }} /><span role="tooltip" className={"pointer-events-none invisible absolute bottom-2 z-30 w-56 rounded-lg border bg-[#17171c] p-3 text-left opacity-0 shadow-xl transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 " + (nearRightEdge ? "right-3" : "left-3")} style={{ borderColor: color + "80" }}><strong className="block text-xs font-bold text-white">{event.title}</strong><span className="mt-1 block text-[.68rem] text-white/65">{event.date} · {event.detail}</span><span className="mt-1 block text-[.62rem] font-semibold uppercase tracking-wide" style={{ color }}>{event.kind === "task" ? event.done ? "Completed task" : "Open task" : event.kind === "release" ? "Song release" : "Posted content"}</span></span></div>; })}{!timelineVisibleEvents.length && <p className="absolute inset-0 flex items-center justify-center text-sm text-white/45">No dated events in this period.</p>}</div></div><aside className="min-w-0 rounded-lg border border-white/[.08] bg-black/15 p-3"><h3 className="mb-2 text-xs font-bold uppercase tracking-[.12em] text-white/55">Song Key</h3><div className="max-h-52 space-y-1 overflow-y-auto lg:max-h-80">{timelineRows.map(row => <div key={row.id} className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-xs text-white/70" title={row.title}><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: timelineEventColors.get(row.events[0]?.id) || "#ffffff" }}/><span className="min-w-0 flex-1 truncate">{row.title}</span><span className="tabular-nums text-white/35">{row.events.length}</span></div>)}{!timelineRows.length && <p className="px-2 py-1.5 text-xs text-white/40">No songs in this period.</p>}</div></aside></div></section>  : (() => { const openTasks = visible.filter(task => task.status !== "done"); const completedTasks = visible.filter(task => task.status === "done"); return <div className="space-y-3">{renderAgendaGroups(visible)}{openTasks.length === 0 && completedTasks.length === 0 && <p className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-white/45">{tasks.length === 0 ? "No tasks yet. Apply the task templates migration to seed every song." : "No tasks match this view."}</p>}</div>})())}
    </>}
    {contentPanel && <ContentDetailPanel item={contentPanel.item} songs={contentPanel.songs} onClose={() => setContentPanel(null)} onSaved={saved => { setSongContent(current => current.map(row => row.id === saved.id ? saved : row)); setContentPanel(null); }}/>}
    {cardSong && <TaskCardDialog key={cardSong.id} song={cardSong} onClose={closeCard}/>}
  </section>;
}
