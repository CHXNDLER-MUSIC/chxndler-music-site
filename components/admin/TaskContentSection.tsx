"use client";

import Link from "next/link";
import { CalendarDays, FileStack, MapPin, Megaphone, MessageCircle, Mic2, Music2, Scissors, Send, SquareArrowOutUpRight, Video, type LucideIcon } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";

export type SongContentItem = { id: string; title: string; category: string | null; song_id: string; planned_date: string | null; recorded: boolean | null; edited: boolean | null; published: boolean | null; content_order: number | null };
export type SongContentChange = Partial<Pick<SongContentItem, "recorded" | "edited" | "published" | "planned_date">>;

const color = "#60A5FA";
// Same four statuses as the song's Content tab. Each one includes the steps before it.
const statuses: Array<{ label: string; Icon: LucideIcon; color: string; flags: { recorded: boolean; edited: boolean; published: boolean } }> = [
  { label: "Planned", Icon: CalendarDays, color: "#FFFFFF", flags: { recorded: false, edited: false, published: false } },
  { label: "Recorded", Icon: Video, color: "#38BDF8", flags: { recorded: true, edited: false, published: false } },
  { label: "Edited", Icon: Scissors, color: "#FBBF24", flags: { recorded: true, edited: true, published: false } },
  { label: "Posted", Icon: Send, color: "#34D399", flags: { recorded: true, edited: true, published: true } },
];
const statusOf = (item: SongContentItem) => statuses[item.published ? 3 : item.edited ? 2 : item.recorded ? 1 : 0];
const categoryIcons: Record<string, LucideIcon> = { "Live Performance": Mic2, Studio: Mic2, Performance: Music2, "Creative Locations": MapPin, "Behind the Scenes": Video, "Song Story": MessageCircle, Release: Megaphone };
// Titles are saved as "SONG — Location 1"; the song is already the heading.
const shortTitle = (title: string) => title.split(" — ").slice(1).join(" — ") || title;

export default function TaskContentSection({ items, posted, total, open, onToggle, onChange, columns, checkbox }: {
  items: SongContentItem[];
  /** Progress for the whole song, even when a search or filter hides some rows. */
  posted: number;
  total: number;
  open: boolean;
  onToggle: (event: MouseEvent) => void;
  onChange: (item: SongContentItem, change: SongContentChange) => void;
  columns: string;
  checkbox: (checked: boolean, label: string, onChange: (checked: boolean) => void) => ReactNode;
}) {
  if (!items.length) return null;
  const complete = posted === total;
  const tone = complete ? "#34D399" : color;
  return <details open={open} className="group/section rounded-xl border" style={{ borderColor: `${tone}40`, backgroundColor: `${tone}08` }}>
    <summary onClick={onToggle} className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-bold uppercase tracking-wider marker:hidden" style={{ color: tone }}><span>Content<span className="ml-2 font-medium text-white/45">{complete ? "Complete" : `${posted}/${total}`}</span></span><span aria-hidden="true" className="text-white/55 transition-transform group-open/section:rotate-180">⌄</span></summary>
    {open && <div className="space-y-2 border-t p-2" style={{ borderColor: `${tone}26` }}>{items.map(item => {
      const status = statusOf(item);
      const title = shortTitle(item.title);
      const Icon = categoryIcons[item.category || ""] || FileStack;
      return <article key={item.id} className={`min-w-0 rounded-xl border px-3 py-2 sm:px-4 ${item.published ? "border-emerald-400/40 bg-emerald-500/[.12]" : "border-white/10 bg-white/[.025]"}`} style={{ borderLeftColor: item.published ? "#34D399" : color, borderLeftWidth: 3 }}>
        <div className={`grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem] items-center gap-2 ${columns}`}>
          <span aria-hidden="true" className="grid h-9 w-9 place-items-center" style={{ color }}><Icon className="h-5 w-5" strokeWidth={1.8}/></span>
          <h3 className="col-span-2 min-w-0 break-words text-base font-bold text-white lg:col-span-1">{title}</h3>
          <Link href={`/admin/songs/${item.song_id}?tab=content&content=${item.id}`} title="Open content details" aria-label={`Open content details for ${title}`} className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-[#111116] text-white/60 transition hover:border-white/25 hover:text-white"><SquareArrowOutUpRight aria-hidden="true" className="h-4 w-4"/></Link>
          <span className="grid w-full min-w-0 items-center" style={{ color: status.color }}>
            <select aria-label={`Status for ${title}`} value={status.label} onChange={event => { const next = statuses.find(option => option.label === event.target.value); if (next) onChange(item, next.flags); }} className="col-start-1 row-start-1 w-full min-w-0 cursor-pointer appearance-none truncate rounded-md border border-white/10 bg-[#111116] py-2 pl-9 pr-2 text-xs [&>option]:bg-[#111116] [&>option]:text-white">{statuses.map(option => <option key={option.label}>{option.label}</option>)}</select>
            <status.Icon aria-hidden="true" className="pointer-events-none col-start-1 row-start-1 ml-2.5 h-4 w-4"/>
          </span>
          <input aria-label={`Planned date for ${title}`} type="date" value={item.planned_date || ""} onChange={event => onChange(item, { planned_date: event.target.value || null })} className="w-full min-w-0 rounded-md border border-white/10 bg-[#111116] px-2 py-2 text-xs text-white/75 max-lg:col-span-2"/>
          <label className="col-start-4 row-start-1 flex min-h-9 cursor-pointer items-center justify-center lg:col-start-auto lg:row-start-auto">{checkbox(Boolean(item.published), `${item.published ? "Mark not posted:" : "Mark posted:"} ${title}`, checked => onChange(item, checked ? statuses[3].flags : statuses[2].flags))}</label>
        </div>
      </article>;
    })}</div>}
  </details>;
}
