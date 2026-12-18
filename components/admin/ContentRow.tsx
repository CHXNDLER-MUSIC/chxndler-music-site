"use client";

import { useState } from "react";
import { CalendarClock, CheckCircle2, Clapperboard, Lightbulb, Scissors, Send, Star, type LucideIcon } from "lucide-react";
import type { ContentItem } from "@/components/admin/ContentDetailPanel";

export type ContentRowItem = Pick<ContentItem, "id" | "title" | "category" | "sub_category" | "media_type" | "media_url" | "song_id" | "song_name" | "canonical_song_title" | "recorded" | "edited" | "published" | "published_at" | "planned_date" | "planned_time" | "is_placeholder_date" | "legacy_date_time" | "workflow_status" | "music_video_project_id">;
export type ContentFlag = "recorded" | "edited" | "published";

/** Columns shared by the Content tab's heading and its rows. */
export const contentColumns = "sm:grid-cols-[minmax(15rem,2fr)_minmax(10rem,1.2fr)_minmax(9rem,.9fr)_9.5rem_7rem_8rem]";
const songColumns = "sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-4 lg:grid-cols-[minmax(0,1fr)_9rem_9.5rem_7rem_8rem]";

const statusStyles: Record<string, string> = { Idea: "text-white/75 bg-white/[.08]", "To Record": "text-sky-200 bg-sky-300/10", "To Edit": "text-amber-200 bg-amber-300/10", Ready: "text-amber-200 bg-amber-300/10", Scheduled: "text-white/75 bg-white/[.08]", Posted: "text-emerald-200 bg-emerald-300/10" };
const statusIcons: Record<string, { Icon: LucideIcon; color: string }> = {
  Idea: { Icon: Lightbulb, color: "#B99AFF" },
  "To Record": { Icon: Clapperboard, color: "#38BDF8" },
  "To Edit": { Icon: Scissors, color: "#FBBF24" },
  Ready: { Icon: CheckCircle2, color: "#A3E635" },
  Scheduled: { Icon: CalendarClock, color: "#F472B6" },
  Posted: { Icon: Send, color: "#34D399" },
};

function planned(item: ContentRowItem) {
  if (item.published && item.published_at) return item.published_at.slice(0, 10);
  if (item.planned_date && !item.is_placeholder_date) return `${item.planned_date}${item.planned_time ? ` · ${item.planned_time}` : ""}`;
  return item.legacy_date_time?.trim() || null;
}

const categoryColors: Record<string, string> = { SHORT: "#67D9FF", LONG: "#B99AFF", ALBUM: "#FF83C8", MUSIC: "#7EE0B5" };
const songColors = ["#FF8BC4", "#76D8FF", "#B99AFF", "#FFC66D", "#7EE0B5", "#FF9A7A"];
function songColor(name: string) {
  let hash = 0;
  for (const char of name.toUpperCase()) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return songColors[Math.abs(hash) % songColors.length];
}
const statusActions = [
  { key: "recorded" as const, label: "Record", color: "text-sky-300", bg: "bg-sky-300/10", icon: <><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></> },
  { key: "edited" as const, label: "Edit", color: "text-amber-300", bg: "bg-amber-300/10", icon: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></> },
  { key: "published" as const, label: "Posted", color: "text-emerald-300", bg: "bg-emerald-300/10", icon: <><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4Z"/></> },
];

function rowStyle(item: ContentRowItem) {
  if (item.published === true || item.workflow_status === "Posted") return "border-l-emerald-300 bg-emerald-400/[.18] hover:bg-emerald-400/[.24]";
  if (item.edited === true || item.workflow_status === "Ready") return "border-l-amber-400 bg-amber-400/[.15] hover:bg-amber-400/[.22]";
  if (item.recorded === true) return "border-l-sky-300 bg-sky-400/[.21] hover:bg-sky-400/[.28]";
  return "border-l-white/70 bg-white/[.09] hover:bg-white/[.14]";
}

/** One content item, shown the same way in the Content tab and in a song's Content section in Tasks. */
export default function ContentRow({ item, cover, inSong = false, focus = false, busy = false, onOpen, onToggle }: {
  item: ContentRowItem;
  cover: string | null;
  /** Already under its song's heading, so the song isn't repeated. */
  inSong?: boolean;
  /** Belongs to the focus song chosen on the Overview tab. */
  focus?: boolean;
  busy?: boolean;
  onOpen: () => void;
  onToggle: (key: ContentFlag) => void;
}) {
  const [brokenCover, setBrokenCover] = useState<string | null>(null);
  const song = item.canonical_song_title || item.song_name || "";
  const category = item.category || "";
  const categoryColor = categoryColors[category.toUpperCase()] || "#86B9FF";
  const status = statusIcons[item.workflow_status];
  return <article className={`group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-l-[3px] px-3 py-2.5 last:border-0 transition-colors ${rowStyle(item)} sm:px-4 ${inSong ? songColumns : `sm:gap-4 ${contentColumns}`}`}>
    <button type="button" onClick={() => item.music_video_project_id ? window.location.assign(`/admin/music-videos/${item.music_video_project_id}`) : onOpen()} className="flex min-w-0 flex-1 items-center gap-3 text-left">
      {focus ? <Star role="img" aria-label="Focus song" className="h-5 w-5 shrink-0 fill-[#F2EF1D] text-[#F2EF1D]"/> : !inSong && <span aria-hidden="true" className="hidden w-5 shrink-0 sm:block"/>}
      {cover && cover !== brokenCover ? <img src={cover} alt="" loading="lazy" onError={() => setBrokenCover(cover)} className="h-10 w-10 shrink-0 rounded-md border border-white/10 object-cover"/> : <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-md border border-white/[.08] bg-white/[.025]"/>}
      <span className="min-w-0"><span className="line-clamp-2 break-words text-sm font-semibold text-white sm:line-clamp-1 group-hover:text-[#ff9dcd]">{item.title}</span><span className="mt-1 block truncate text-xs text-white/40">{[item.media_type, item.sub_category].filter(Boolean).join(" · ") || "Uncategorized"}</span>{inSong ? category && <span className="mt-1 block truncate text-xs uppercase lg:hidden" style={{ color: categoryColor }}>{category}</span>
        : <span className="mt-1 block truncate text-xs lg:hidden" style={{ color: song ? songColor(song) : "rgba(255,255,255,.45)" }}>{song || "Unassigned"}{category ? ` · ${category}` : ""}</span>}</span>
    </button>
    {!inSong && <span className="hidden min-w-0 truncate text-sm font-semibold sm:block" style={{ color: song ? songColor(song) : "rgba(255,255,255,.4)" }} title={song || "Unassigned"}>{song || "—"}</span>}
    <button type="button" onClick={onOpen} aria-label={`Edit category for ${item.title}`} className={`hidden min-w-0 items-center gap-1 text-left text-xs font-bold uppercase tracking-wide hover:underline ${inSong ? "lg:flex" : "sm:flex"}`} style={{ color: categoryColor }} title="Click to edit category">{category && <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">{category.toLowerCase().includes("live") ? <><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></> : category.toLowerCase().includes("video") ? <><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></> : <><circle cx="12" cy="12" r="9"/><path d="M12 8v8m-4-4h8"/></>}</svg>}<span className="min-w-0 truncate">{category || "—"}</span></button>
    <div className={inSong ? "hidden flex-col items-end gap-1.5 sm:flex lg:contents" : "contents"}>
      <span className="hidden min-w-0 whitespace-nowrap text-right text-xs text-white/40 sm:block">{planned(item) || (item.is_placeholder_date ? "Unscheduled" : "")}</span>
      <span className={`hidden w-fit max-w-full items-center gap-1.5 justify-self-start whitespace-nowrap rounded-full px-2.5 py-1 text-[.65rem] font-semibold sm:inline-flex ${statusStyles[item.workflow_status] || "text-violet-200 bg-violet-300/10"}`}>{status && <status.Icon aria-hidden="true" size={13} strokeWidth={2.2} style={{ color: status.color }}/>}{item.workflow_status === "Ready" ? "Ready to Post" : item.workflow_status}</span>
    </div>
    <div role="group" className="flex shrink-0 items-center gap-1" aria-label={`Content status for ${item.title}`} onClick={event => event.stopPropagation()}>{statusActions.map(action => { const active = Boolean(item[action.key]); return <button key={action.key} type="button" aria-label={`${action.label}: ${active ? "complete" : "incomplete"} for ${item.title}`} aria-pressed={active} disabled={busy} onClick={() => onToggle(action.key)} className={`grid h-9 w-9 place-items-center rounded-md transition hover:bg-white/[.07] disabled:cursor-wait disabled:opacity-60 ${active ? `${action.color} ${action.bg}` : `${action.color} opacity-50 hover:opacity-100`}`}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">{action.icon}</svg></button>; })}</div>
  </article>;
}
