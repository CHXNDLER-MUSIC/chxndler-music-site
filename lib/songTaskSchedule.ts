import { musicVideoStep } from "./musicVideoSteps";
import type { TaskSubcategory } from "./taskSubcategories";

const workflowOrder: Partial<Record<TaskSubcategory, number>> = {
  production: 4,
  cover_art: 6,
  canvas: 7,
  sky: 8,
  card: 9,
  music_video: 10,
  distribution: 11,
};

type OrderedSongTask = {
  title: string;
  workflow_order?: number | null;
  task_subcategory?: TaskSubcategory | null;
};

export function compareSongWorkflowTasks(a: OrderedSongTask, b: OrderedSongTask) {
  // Layback follows Mix (4) and comes before cover art (6).
  const rank = (task: OrderedSongTask) => /^make song layback\b/i.test(task.title) ? 5 : musicVideoStep(task.title) >= 0 ? 10 + musicVideoStep(task.title) / 10 : task.workflow_order ?? (task.task_subcategory ? workflowOrder[task.task_subcategory] : undefined) ?? Number.MAX_SAFE_INTEGER;
  return rank(a) - rank(b);
}

type SchedulableSongTask = {
  title: string;
  song_id?: string | null;
  content_item_id?: string | null;
  song_workflow_key?: string | null;
  due_at?: string | null;
  due_at_is_manual?: boolean;
  content?: { title?: string | null } | null;
};

const artworkPairs = [
  { anchor: /^(create )?vertical cover art\b/i, dependent: /^(create )?spotify canvas\b/i },
  { anchor: /^(create )?horizontal cover art\b/i, dependent: /^(create )?sky\b/i },
];

const squareCover = /^((make|create) )?square cover art\b/i;

/** The task a piece of artwork is made from: the square cover leads to the vertical and horizontal images, which lead to Spotify Canvas and Sky. */
export function artworkSource<T extends SchedulableSongTask>(task: T, rows: T[]): T | undefined {
  if (!isCatalogSongTask(task)) return undefined;
  const pair = artworkPairs.find(item => item.dependent.test(task.title));
  const source = pair ? pair.anchor : artworkPairs.some(item => item.anchor.test(task.title)) ? squareCover : undefined;
  return source && rows.find(row => row !== task && row.song_id === task.song_id && isCatalogSongTask(row) && !row.song_workflow_key?.startsWith("card_step_") && source.test(row.title));
}

function isCatalogSongTask(task: SchedulableSongTask) {
  return Boolean(task.song_id && !task.content_item_id);
}

export function isLinkedSongTask(task: SchedulableSongTask) {
  return isCatalogSongTask(task) && (
    /^make song layback\b/i.test(task.title) || artworkPairs.some(pair => pair.dependent.test(task.title))
  );
}

export function isSongTaskDateAnchor(task: SchedulableSongTask) {
  return isCatalogSongTask(task) && (
    /^mix /i.test(task.title) || task.song_workflow_key === "mixed" || task.song_workflow_key === "mix" ||
    artworkPairs.some(pair => pair.anchor.test(task.title))
  );
}

/** Remove the retired mastering rows and "Record lyrics" where "Record vocals" covers it (the database completes both together), and keep "Mix and master" only as "Mix" when a song has no other mix task. */
export function withoutRetiredSongTasks<T extends SchedulableSongTask>(tasks: T[]): T[] {
  const retiredMix = /^mix and master\b/i;
  const songsWithMix = new Set(tasks.filter(task => isCatalogSongTask(task) && /^mix\b/i.test(task.title) && !retiredMix.test(task.title)).map(task => task.song_id));
  const songsWithVocals = new Set(tasks.filter(task => isCatalogSongTask(task) && /^record vocals\b/i.test(task.title)).map(task => task.song_id));
  return tasks.flatMap(task => {
    if (!isCatalogSongTask(task)) return [task];
    if (/^record lyrics\b/i.test(task.title) && songsWithVocals.has(task.song_id)) return [];
    if (/^master song\b/i.test(task.title)) return [];
    if (!retiredMix.test(task.title)) return [task];
    return songsWithMix.has(task.song_id) ? [] : [{ ...task, title: task.title.replace(retiredMix, "Mix") }];
  });
}

/** Show Canvas and Sky beside their cover art images, even when they are saved as top-level tasks. */
export function songTaskParentId<T extends SchedulableSongTask & { id: string; parent_task_id?: string | null }>(task: T, rows: T[]): string | null {
  const pair = isCatalogSongTask(task) ? artworkPairs.find(item => item.dependent.test(task.title)) : undefined;
  if (pair && !rows.some(row => row.parent_task_id === task.id)) {
    const anchor = rows.find(row => row.song_id === task.song_id && isCatalogSongTask(row) && pair.anchor.test(row.title));
    if (anchor) return anchor.parent_task_id ?? null;
  }
  return task.parent_task_id ?? null;
}

const coverArtSteps = [
  /^((make|create) )?square cover art\b/i,
  /^(create )?vertical cover art\b/i,
  /^(create )?spotify canvas\b/i,
  /^animate vertical cover art\b/i,
  /^(create )?horizontal cover art\b/i,
  /^(create )?sky\b/i,
  /^animate horizontal cover art\b/i,
];

/** The old "Make cover art" row. It is now the Cover Art section, not a task of its own. */
export function isCoverArtSection(task: SchedulableSongTask) {
  return isCatalogSongTask(task) && (task.song_workflow_key === "cover_art" || /^(make|create) cover art\b/i.test(task.title));
}

/** Square, vertical and horizontal cover art, Spotify Canvas and Sky. */
export function isCoverArtStep(task: SchedulableSongTask) {
  // The card's own cover art step is tied to the square cover, but it belongs to the CHXNDLER Card.
  if (task.song_workflow_key?.startsWith("card_step_")) return false;
  return isCatalogSongTask(task) && !isCoverArtSection(task) && coverArtSteps.some(step => step.test(task.title));
}

/** Cover Art is finished only when every one of the song's cover art steps is done. */
export function coverArtProgress<T extends SchedulableSongTask & { status: string }>(tasks: T[], songId: string | null | undefined) {
  const steps = tasks.filter(task => task.song_id === songId && isCoverArtStep(task));
  const done = steps.filter(task => task.status === "done").length;
  return { done, total: steps.length, complete: steps.length > 0 && done === steps.length };
}

/** Take the Cover Art section's status from its steps instead of its saved value. */
export function withCoverArtStatus<T extends SchedulableSongTask & { status: string }>(tasks: T[]): T[] {
  return tasks.map(task => {
    if (!isCoverArtSection(task)) return task;
    const { total, complete } = coverArtProgress(tasks, task.song_id);
    return total ? { ...task, status: complete ? "done" : "todo" } : task;
  });
}

/** Cover art steps run square, then vertical with its Canvas, then horizontal with its Sky. */
export function compareCoverArtSteps(a: { title: string }, b: { title: string }) {
  const rank = (task: { title: string }) => {
    const index = coverArtSteps.findIndex(step => step.test(task.title));
    return index < 0 ? coverArtSteps.length : index;
  };
  return rank(a) - rank(b);
}

/** Keep each artwork deliverable immediately below its source in a song's list. */
export function placeSongArtworkTasks<T extends SchedulableSongTask>(tasks: T[]): T[] {
  const following = new Map<T, T[]>();
  const moved = new Set<T>();
  for (const pair of artworkPairs) {
    const anchor = tasks.find(task => isCatalogSongTask(task) && pair.anchor.test(task.title));
    if (!anchor) continue;
    const dependents = tasks.filter(task => task.song_id === anchor.song_id && !task.content_item_id && pair.dependent.test(task.title));
    following.set(anchor, dependents);
    dependents.forEach(task => moved.add(task));
  }
  return tasks.flatMap(task => moved.has(task) ? [] : [task, ...(following.get(task) || [])]);
}

const productionWorkflowKeys = new Set(["instrumental", "lyrics", "recorded", "mixed", "mix", "missing_audio"]);
const productionTitle = /^((finish|complete) instrumental|(write|finish|complete) lyrics|record (vocals|lyrics)|(finish|complete) vocals|((finish|complete) )?mix|make song layback)\b/i;

export function isProductionTask(task: SchedulableSongTask) {
  if (!isCatalogSongTask(task)) return false;
  return task.song_workflow_key ? productionWorkflowKeys.has(task.song_workflow_key) : productionTitle.test(task.title);
}

export function isMusicVideoTask(task: SchedulableSongTask) {
  if (!isCatalogSongTask(task)) return false;
  return task.song_workflow_key ? task.song_workflow_key === "music_video" : /^((create|record|edit( full)?) music video|finalize music video concept|edit video after recording)\b/i.test(task.title);
}

/** Separate a song's production, cover art and music video tasks from its other work, keeping subtasks with their parent. */
export function splitSongTaskSections<T extends SchedulableSongTask & { id: string; parent_task_id?: string | null }>(tasks: T[]) {
  const byId = new Map(tasks.map(task => [task.id, task]));
  const sections = { production: [] as T[], coverArt: [] as T[], musicVideo: [] as T[], other: [] as T[] };
  for (const task of tasks) {
    const root = (task.parent_task_id ? byId.get(task.parent_task_id) : undefined) ?? task;
    sections[isProductionTask(root) ? "production" : isCoverArtStep(task) ? "coverArt" : isMusicVideoTask(root) ? "musicVideo" : "other"].push(task);
  }
  sections.coverArt.sort(compareCoverArtSteps);
  sections.musicVideo.sort(compareSongWorkflowTasks);
  return sections;
}

export function splitSongTaskRows<T extends SchedulableSongTask & { status: string }>(tasks: T[], statusOf: (task: T) => string = task => task.status) {
  const open = new Set(tasks.filter(task => statusOf(task) !== "done"));
  for (const pair of artworkPairs) {
    const paired = tasks.filter(task => isCatalogSongTask(task) && (pair.anchor.test(task.title) || pair.dependent.test(task.title)));
    if (paired.some(task => open.has(task))) paired.forEach(task => open.add(task));
  }
  return {
    open: placeSongArtworkTasks(tasks.filter(task => open.has(task))),
    completed: placeSongArtworkTasks(tasks.filter(task => !open.has(task))),
  };
}

const releaseOffsets: Record<string, number> = {
  instrumental: 28,
  lyrics: 21,
  recorded: 14,
  mixed: 10,
  mastered: 7,
  missing_audio: 7,
  cover_art: 28,
  canvas: 14,
  sky: 14,
  music_video: 21,
  distribution: 7,
};

function offsetFor(task: SchedulableSongTask) {
  const key = task.song_workflow_key || "";
  if (key in releaseOffsets) return releaseOffsets[key];

  const title = `${task.title} ${task.content?.title || ""}`.toLowerCase();
  if (title.includes("complete song profile")) return 35;
  if (title.includes("instrumental")) return 28;
  if (title.includes("lyric")) return 21;
  if (title.includes("vocal") || title.includes("record")) return 14;
  if (title.includes("master")) return 7;
  if (title.includes("mix")) return 10;
  if (isSkyScheduleTask(task)) return 14;
  if (title.includes("cover art") || title.includes("cover image")) return 28;
  if (title.includes("canvas") || title.includes("sky")) return 14;
  if (title.includes("music video") && title.includes("short")) return 7;
  if (title.includes("music video") || title.includes("layback")) return 21;
  if (title.includes("distribution") || title.includes("distrokid")) return 7;
  return 0;
}

export function isChxndlerCardTask(task: SchedulableSongTask) {
  const key = task.song_workflow_key;
  return key === "card" || key?.startsWith("card_step_") || /^create chxndler card(\s|$)/i.test(task.title);
}

export function isSkyScheduleTask(task: SchedulableSongTask) {
  return task.song_workflow_key === "sky" || /^(animate horizontal cover art for sky|create sky)(\s|$)/i.test(task.title);
}

/**
 * Compute a release-relative task date unless a user explicitly set or cleared it.
 * Music video steps are never scheduled for you: only a date set by hand counts,
 * even though the database still fills one in from the release date.
 */
export function songTaskDueDate(task: SchedulableSongTask, releaseDate: string | null | undefined) {
  if (isMusicVideoTask(task) && !task.due_at_is_manual) return null;
  if (task.due_at_is_manual || isChxndlerCardTask(task) || isLinkedSongTask(task) || isSongTaskDateAnchor(task)) return task.due_at || null;
  if (!releaseDate) return task.due_at || null;
  const date = new Date(`${releaseDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return task.due_at || null;
  date.setUTCDate(date.getUTCDate() - offsetFor(task));
  return date.toISOString().slice(0, 10);
}
