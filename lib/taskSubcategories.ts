export const taskSubcategories = [
  { value: "production", label: "Production" },
  { value: "cover_art", label: "Cover Art" },
  { value: "card", label: "CHXNDLER Card" },
  { value: "sky", label: "Sky" },
  { value: "canvas", label: "Spotify Canvas" },
  { value: "music_video", label: "Music Video" },
  { value: "distribution", label: "Distribution" },
  { value: "other", label: "Other" },
] as const;

export type TaskSubcategory = (typeof taskSubcategories)[number]["value"];

export function isTaskSubcategory(value: unknown): value is TaskSubcategory {
  return taskSubcategories.some(option => option.value === value);
}

const workflowSubcategories: Record<string, TaskSubcategory> = {
  instrumental: "production", lyrics: "production", recorded: "production", mix: "production", mixed: "production", missing_audio: "production",
  cover_art: "cover_art", card: "card", sky: "sky", canvas: "canvas", music_video: "music_video", distribution: "distribution",
};
const titleSubcategories: Array<[RegExp, TaskSubcategory]> = [
  [/^(create spotify canvas|((create|animate) )?vertical cover art)( |$)/i, "canvas"],
  [/^(create sky|(create )?horizontal cover art|animate horizontal cover art for sky)( |$)/i, "sky"],
  [/^(make|create|animate) ((square|vertical|horizontal) )?cover art( |$)/i, "cover_art"],
  [/^create chxndler card( |$)/i, "card"],
  [/^((create|edit( full)?) music video|edit video after recording)( |$)/i, "music_video"],
  [/^((finish|complete) (instrumental|vocals)|(write|finish|complete) lyrics|record (vocals|lyrics)|((finish|complete) )?mix|make song layback)( |$)/i, "production"],
  [/^submit to distrokid( |$)/i, "distribution"],
];

/** Matches public.infer_song_task_subcategory, for databases without the subcategory column. */
export function inferSongTaskSubcategory(task: { title: string; song_id?: string | null; song_workflow_key?: string | null }): TaskSubcategory | null {
  if (!task.song_id) return null;
  const key = task.song_workflow_key || "";
  if (key.startsWith("card_step_")) return "card";
  return workflowSubcategories[key] || titleSubcategories.find(([pattern]) => pattern.test(task.title))?.[1] || null;
}
