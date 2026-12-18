import type { SupabaseClient } from "@supabase/supabase-js";
import type { CardCopyTask } from "@/lib/chxndlerCard";

type StepChange = { parentTaskId: string | null; from: string; to: string };

/**
 * Keeps "Create CHXNDLER Card" matched to its steps. Call after saving a step's
 * new status. Finishing the last step completes the card task; undoing a step
 * of a finished set reopens it. A card task completed by hand with steps still
 * open is left alone. Returns the card task if it changed.
 */
export async function syncCardTaskWithSteps(db: SupabaseClient, { parentTaskId, from, to }: StepChange): Promise<{ changed: CardCopyTask | null; failed: boolean }> {
  if (!parentTaskId || (from === "done") === (to === "done")) return { changed: null, failed: false };
  const [{ data: parent, error: parentError }, { data: steps, error: stepsError }] = await Promise.all([
    db.from("admin_tasks").select("id,status,song_workflow_key").eq("id", parentTaskId).maybeSingle(),
    db.from("admin_tasks").select("status").eq("parent_task_id", parentTaskId).like("song_workflow_key", "card_step_%"),
  ]);
  if (parentError || stepsError) return { changed: null, failed: true };
  if (!parent || parent.song_workflow_key !== "card" || !steps?.length) return { changed: null, failed: false };

  const open = steps.filter(step => step.status !== "done").length;
  const status = open === 0 && parent.status !== "done" ? "done" : to !== "done" && open === 1 && parent.status === "done" ? "todo" : null;
  if (!status) return { changed: null, failed: false };
  const { error } = await db.from("admin_tasks").update({ status, updated_at: new Date().toISOString() }).eq("id", parent.id);
  return error ? { changed: null, failed: true } : { changed: { id: parent.id, status }, failed: false };
}

const CARD_COVER_ART_KEY = "card_step_cover_art";

/**
 * The name shown for a song's artwork tasks. The square cover in Cover Art and the card's cover step are one piece of
 * work, so both read the same. Stored titles stay as they are: the database creates each song's tasks by those titles.
 */
const artworkTitles: Record<string, string> = {
  "Make square cover art": "Square cover art",
  "Create vertical cover art image": "Vertical cover art",
  "Create horizontal cover art image": "Horizontal cover art",
};
export function songTaskTitle(task: { title: string; song_id?: string | null; song_workflow_key?: string | null }) {
  if (task.song_workflow_key === CARD_COVER_ART_KEY && task.title === "Create card cover art") return "Square cover art";
  // These end with the song's name, so only the first word comes off: "Create Sky BLUE" reads "Sky BLUE".
  if (task.song_id && (task.song_workflow_key === "sky" || task.song_workflow_key === "canvas")) return task.title.replace(/^create (?=sky\b|spotify canvas\b)/i, "");
  return (task.song_id && artworkTitles[task.title]) || task.title;
}

type CoverTask = { id: string; title: string; song_id: string | null; content_item_id: string | null; song_workflow_key: string | null };
const isSquareCoverTask = (task: CoverTask) => !task.content_item_id && !task.song_workflow_key && /^(make|create) square cover art\b/i.test(task.title);

/**
 * The square cover in Cover Art and the cover step in CHXNDLER Card are the same
 * piece of work. Call after saving either one's new status to update the other,
 * and the card task when that finishes or reopens it. Returns every task changed.
 */
export async function syncSquareCoverTasks(db: SupabaseClient, task: CoverTask, status: string): Promise<{ changed: CardCopyTask[]; failed: boolean }> {
  const isCardStep = task.song_workflow_key === CARD_COVER_ART_KEY;
  if (!task.song_id || (!isCardStep && !isSquareCoverTask(task))) return { changed: [], failed: false };
  const { data, error } = await db.from("admin_tasks").select("id,title,status,song_id,content_item_id,song_workflow_key,parent_task_id").eq("song_id", task.song_id);
  if (error) return { changed: [], failed: true };
  const twin = (data || []).find(row => row.id !== task.id && (isCardStep ? isSquareCoverTask(row) : row.song_workflow_key === CARD_COVER_ART_KEY));
  if (!twin || twin.status === status) return { changed: [], failed: false };
  const { error: updateError } = await db.from("admin_tasks").update({ status, updated_at: new Date().toISOString() }).eq("id", twin.id);
  if (updateError) return { changed: [], failed: true };
  const changed: CardCopyTask[] = [{ id: twin.id, status }];
  if (isCardStep) return { changed, failed: false };
  const card = await syncCardTaskWithSteps(db, { parentTaskId: twin.parent_task_id, from: twin.status, to: status });
  if (card.changed) changed.push(card.changed);
  return { changed, failed: card.failed };
}
