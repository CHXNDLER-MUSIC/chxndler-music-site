import type { ReactNode } from "react";
import { AudioLines, Image, Palette, PencilLine, Printer, Send, Tag, type LucideIcon } from "lucide-react";
import { ProductionStageIcon } from "@/components/admin/SongProductionProgress";
import { OpportunityIcon, postReleaseKpis } from "@/components/admin/SongTracker";
import type { ProductionStage } from "@/lib/songWorkflow";
import type { TaskSubcategory } from "@/lib/taskSubcategories";

type IconTask = { title: string; song_id?: string | null; content_item_id?: string | null; song_workflow_key?: string | null };
type TaskType = "instrumental" | "writing" | "recording" | "mixing" | (typeof postReleaseKpis)[number]["kind"];

const workflowTypes: Record<string, TaskType> = {
  instrumental: "instrumental", lyrics: "writing", recorded: "recording", mix: "mixing", mixed: "mixing",
  canvas: "spotify", sky: "sky", card: "card", music_video: "video",
};
const titleTypes: Array<[RegExp, TaskType]> = [
  [/^(finish|complete) instrumental\b/i, "instrumental"],
  [/^(write|finish|complete) lyrics\b/i, "writing"],
  [/^(record (vocals|lyrics)|(finish|complete) vocals)\b/i, "recording"],
  [/^((finish|complete) )?mix\b/i, "mixing"],
  [/^(create spotify canvas|animate vertical cover art)\b/i, "spotify"],
  [/^(create sky|animate horizontal cover art)\b/i, "sky"],
  [/^create chxndler card\b/i, "card"],
  [/^((create|edit( full)?) music video|edit video after recording)\b/i, "video"],
  [/\bplaylist\b/i, "playlist"],
  [/\bsync (placement|pitch|submission)\b/i, "sync"],
];
const cardStepIcons: Record<string, LucideIcon> = {
  card_step_cover_art: Image, card_step_copy: PencilLine, card_step_design: Palette, card_step_print: Printer,
};
const stages: Partial<Record<TaskType, ProductionStage>> = { writing: "Writing", recording: "Recording", mixing: "Mixing" };

function taskType(task: IconTask): TaskType | undefined {
  if (task.content_item_id) return "content";
  if (!task.song_id) return undefined;
  if (task.song_workflow_key?.startsWith("card_step_")) return "card";
  return workflowTypes[task.song_workflow_key || ""] || titleTypes.find(([pattern]) => pattern.test(task.title))?.[1];
}

/** The Songs page icon for a task, or undefined when that page has no matching icon. */
export function taskTypeIcon(task: IconTask, className = "h-5 w-5"): ReactNode | undefined {
  const CardStepIcon = cardStepIcons[task.song_workflow_key || ""];
  if (CardStepIcon) return <CardStepIcon aria-hidden="true" className={`${className} shrink-0`} strokeWidth={1.8} style={{ color: "#A78BFA" }}/>;
  const type = taskType(task);
  if (!type) return undefined;
  if (type === "instrumental") return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#60A5FA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`${className} shrink-0`}><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>;
  const stage = stages[type];
  if (stage) return <ProductionStageIcon stage={stage} className={className}/>;
  const item = postReleaseKpis.find(kpi => kpi.kind === type);
  return item && <OpportunityIcon kind={item.kind} color={item.color} className={className}/>;
}

const subcategoryIcons: Partial<Record<TaskSubcategory, { Icon: LucideIcon; color: string }>> = {
  production: { Icon: AudioLines, color: "#8ED5FF" },
  cover_art: { Icon: Image, color: "#F472B6" },
  distribution: { Icon: Send, color: "#34D399" },
};
const subcategoryKpis: Partial<Record<TaskSubcategory, TaskType>> = { card: "card", sky: "sky", canvas: "spotify", music_video: "video" };

/** Icon for a task subcategory, matching the Songs page where it has one. */
export function taskSubcategoryIcon(value: string, className = "h-4 w-4"): ReactNode {
  const item = postReleaseKpis.find(kpi => kpi.kind === subcategoryKpis[value as TaskSubcategory]);
  if (item) return <OpportunityIcon kind={item.kind} color={item.color} className={className}/>;
  const { Icon, color } = subcategoryIcons[value as TaskSubcategory] || { Icon: Tag, color: "#A1A1AA" };
  return <Icon aria-hidden="true" className={`${className} shrink-0`} strokeWidth={2} style={{ color }}/>;
}
