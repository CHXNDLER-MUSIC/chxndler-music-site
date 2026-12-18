import { inferSongTaskSubcategory, type TaskSubcategory } from "./taskSubcategories";

type LinkableTask = {
  id: string;
  title: string;
  song_id?: string | null;
  song_workflow_key?: string | null;
  task_subcategory?: TaskSubcategory | null;
  song?: { id: string } | null;
  content?: { id: string; song_id: string } | null;
};

/** Parts of the song workspace a link can open and scroll to, with `?section=`. */
export const songSections = ["listen", "lyrics", "card", "release-assets", "tasks"] as const;
export type SongSection = (typeof songSections)[number];

export function songSectionFrom(value: string | null): SongSection | null {
  return songSections.find(section => section === value) ?? null;
}

/** Generated for a gap in Finance; see lib/missingItems.ts. */
export function isExpenseTask(task: { song_workflow_key?: string | null }): boolean {
  return Boolean(task.song_workflow_key?.startsWith("missing_expense"));
}

/** Where a task's work happens: the matching section of its song, or the task itself when it has no song. */
export function taskHref(task: LinkableTask): string {
  if (task.content) return `/admin/songs/${task.content.song_id}?tab=content&content=${task.content.id}`;
  const songId = task.song_id || task.song?.id;
  if (isExpenseTask(task)) return "/admin?view=finance";
  if (!songId) return `/admin?view=tasks&task=${task.id}`;
  const workspace = `/admin/songs/${songId}`;
  switch (task.task_subcategory || inferSongTaskSubcategory({ ...task, song_id: songId })) {
    case "music_video": return `${workspace}?tab=music-video`;
    case "card": return `${workspace}?tab=details&section=card`;
    case "production": return `${workspace}?tab=details&section=${task.song_workflow_key === "lyrics" || /^(write|finish|complete) lyrics\b/i.test(task.title) ? "lyrics" : "listen"}`;
    case "cover_art":
    case "canvas":
    case "sky":
    case "distribution": return `${workspace}?tab=overview&section=release-assets`;
    default: return `${workspace}?tab=overview&section=tasks`;
  }
}
