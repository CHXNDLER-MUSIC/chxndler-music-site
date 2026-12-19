"use client";

import { useState } from "react";
import { CalendarClock, CheckCircle2, Clapperboard, Lightbulb, Scissors, Send, Star, type LucideIcon } from "lucide-react";
import type { ContentItem } from "@/components/admin/ContentDetailPanel";
import { contentTypeColor } from "@/lib/contentTypeColors";

export type ContentRowItem = Pick<ContentItem, "id" | "title" | "category" | "sub_category" | "media_type" | "media_url" | "song_id" | "song_name" | "canonical_song_title" | "recorded" | "edited" | "published" | "published_at" | "planned_date" | "planned_time" | "is_placeholder_date" | "legacy_date_time" | "workflow_status" | "music_video_project_id">;
export type ContentFlag = "recorded" | "edited" | "published";

/** Columns shared by the Content tab's heading and its rows. */
export const contentColumns = "sm:grid-cols-[minmax(15rem,2fr)_minmax(10rem,1.2fr)_minmax(9rem,.9fr)_9.5rem_7rem_8rem]";
const songColumns = "sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-4 lg:grid-cols-[minmax(0,1fr)_9rem_9.5rem_7rem_8rem]";

const statusIcons: Record<string, LucideIcon> = { Idea: Lightbulb, "To Record": Clapperboard, "To Edit": Scissors, Ready: CheckCircle2, Scheduled: CalendarClock, Posted: Send };

function planned(item: ContentRowItem) {
  if (item.published && item.published_at) return item.published_at.slice(0, 10);
  if (item.planned_date && !item.is_placeholder_date) return `${item.planned_date}${item.planned_time ? ` · ${item.planned_time}` : ""}`;
  return item.legacy_date_time?.trim() || null;
}

const songColors = ["#FF8BC4", "#76D8FF", "#B99AFF", "#FFC66D", "#7EE0B5", "#FF9A7A"];
function songColor(name: string) {
  let hash = 0;
  for (const char of name.toUpperCase()) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return songColors[Math.abs(hash) % songColors.length];
}
const statusActions = [
  { key: "recorded" as const, label: "Record", color: "text-[#FD52AF]", icon: <><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></> },
  { key: "edited" as const, label: "Edit", color: "text-amber-300", icon: <><circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12M20 4 8.12 15.88M14.8 14.8 20 20"/><circle cx="6" cy="18" r="3"/></> },
  { key: "published" as const, label: "Posted", color: "text-emerald-300", icon: <><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4Z"/></> },
];

/** The row's color, matching its stage in the Content chart: posted, edited, recorded or still planned. */
function stageColor(item: ContentRowItem) {
  if (item.published === true || item.workflow_status === "Posted") return "#34D399";
  if (item.edited === true || item.workflow_status === "Ready") return "#FBBF24";
  if (item.recorded === true) return "#FD52AF";
  return "#38BDF8";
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
  const categoryColor = contentTypeColor(category);
  const tone = stageColor(item);
  const StatusIcon = statusIcons[item.workflow_status];
  const statusPill = <span className="inline-flex w-fit max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[.62rem] font-semibold uppercase" style={{ color: tone, backgroundColor: `${tone}2b` }}>{StatusIcon && <StatusIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0"/>}{item.workflow_status === "Ready" ? "Ready to Post" : item.workflow_status}</span>;
  // Phones have no song or category column, so name them here unless the title already does.
  const details = [!inSong && song && !item.title.toLowerCase().includes(song.toLowerCase()) ? song : "", item.sub_category].filter((value, index, all) => value && value !== category && all.indexOf(value) === index).join(" · ");
  return <article style={{ backgroundColor: `${tone}12`, boxShadow: `inset 0 0 0 1px ${tone}b3` }} className={`group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 first-of-type:rounded-t-[calc(.75rem-1px)] last:rounded-b-[calc(.75rem-1px)] sm:px-4 sm:py-2.5 ${inSong ? "" : "sm:first-of-type:rounded-t-none"} ${inSong ? songColumns : `sm:gap-4 ${contentColumns}`}`}>
    <button type="button" onClick={() => item.music_video_project_id ? window.location.assign(`/admin/music-videos/${item.music_video_project_id}`) : onOpen()} className="flex min-w-0 flex-1 items-center gap-3 text-left">
      {focus ? <Star role="img" aria-label="Focus song" className="h-5 w-5 shrink-0 fill-[#F2EF1D] text-[#F2EF1D]"/> : !inSong && <span aria-hidden="true" className="hidden w-5 shrink-0 sm:block"/>}
      {cover && cover !== brokenCover ? <img src={cover} alt="" loading="lazy" onError={() => setBrokenCover(cover)} className="h-12 w-12 shrink-0 rounded-xl border border-white/[.09] object-cover shadow-[0_4px_20px_rgba(0,0,0,.25)] sm:h-14 sm:w-14"/> : <span aria-hidden="true" className="h-12 w-12 shrink-0 rounded-xl border border-white/[.08] bg-white/[.025] sm:h-14 sm:w-14"/>}
      <span className="min-w-0"><span className="line-clamp-2 break-words text-base font-bold leading-tight transition group-hover:brightness-125 sm:line-clamp-1" style={{ color: tone }}>{item.title}</span>
        <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:hidden">{statusPill}{details && <span className="min-w-0 truncate text-xs text-white/50">{details}</span>}{category && <span className="max-w-full truncate text-xs font-bold uppercase" style={{ color: categoryColor }}>{category}</span>}</span>
        <span className="mt-1 hidden truncate text-xs text-white/50 sm:block">{[item.media_type, item.sub_category].filter(Boolean).join(" · ") || "Uncategorized"}</span>
        {inSong && category && <span className="mt-1 hidden truncate text-xs uppercase sm:block lg:hidden" style={{ color: categoryColor }}>{category}</span>}</span>
    </button>
    {!inSong && <span className="hidden min-w-0 truncate text-sm font-semibold sm:block" style={{ color: song ? songColor(song) : "rgba(255,255,255,.4)" }} title={song || "Unassigned"}>{song || "—"}</span>}
    <button type="button" onClick={onOpen} aria-label={`Edit category for ${item.title}`} className={`hidden min-w-0 items-center gap-1 text-left text-xs font-bold uppercase tracking-wide hover:underline ${inSong ? "lg:flex" : "sm:flex"}`} style={{ color: categoryColor }} title="Click to edit category">{category && <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">{category.toLowerCase().includes("live") ? <><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></> : category.toLowerCase().includes("video") ? <><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></> : <><circle cx="12" cy="12" r="9"/><path d="M12 8v8m-4-4h8"/></>}</svg>}<span className="min-w-0 truncate">{category || "—"}</span></button>
    <div className={inSong ? "hidden flex-col items-end gap-1.5 sm:flex lg:contents" : "contents"}>
      <span className="hidden min-w-0 whitespace-nowrap text-right text-xs text-white/40 sm:block">{planned(item) || (item.is_placeholder_date ? "Unscheduled" : "")}</span>
      <span className="hidden min-w-0 sm:block">{statusPill}</span>
    </div>
    <div role="group" className="flex shrink-0 items-center gap-1" aria-label={`Content status for ${item.title}`} onClick={event => event.stopPropagation()}>{statusActions.map(action => { const active = Boolean(item[action.key]); return <button key={action.key} type="button" aria-label={`${action.label}: ${active ? "complete" : "incomplete"} for ${item.title}`} aria-pressed={active} disabled={busy} onClick={() => onToggle(action.key)} className={`grid h-9 w-9 place-items-center rounded-md transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] disabled:cursor-wait disabled:opacity-60 ${action.color} ${active ? "[filter:brightness(1.25)_drop-shadow(0_0_.3rem_currentColor)]" : "opacity-40 hover:opacity-100"}`}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">{action.icon}</svg></button>; })}</div>
  </article>;
}
