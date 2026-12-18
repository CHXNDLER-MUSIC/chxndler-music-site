"use client";

import type { MouseEvent } from "react";
import ContentRow, { type ContentFlag, type ContentRowItem } from "@/components/admin/ContentRow";

/** Every content item linked to a song, in the same rows as the Content tab. */
export default function TaskContentSection({ items, cover, posted, total, open, busyIds, onToggleOpen, onOpenItem, onToggleFlag }: {
  items: ContentRowItem[];
  cover: string | null;
  /** Progress for the whole song, even when a search or filter hides some rows. */
  posted: number;
  total: number;
  open: boolean;
  busyIds: ReadonlySet<string>;
  onToggleOpen: (event: MouseEvent) => void;
  onOpenItem: (item: ContentRowItem) => void;
  onToggleFlag: (item: ContentRowItem, key: ContentFlag) => void;
}) {
  if (!items.length) return null;
  const complete = posted === total;
  const tone = complete ? "#34D399" : "#60A5FA";
  return <details open={open} className="group/section overflow-hidden rounded-xl border" style={{ borderColor: `${tone}40`, backgroundColor: `${tone}08` }}>
    <summary onClick={onToggleOpen} className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-bold uppercase tracking-wider marker:hidden" style={{ color: tone }}><span>Content<span className="ml-2 font-medium text-white/45">{complete ? "Complete" : `${posted}/${total}`}</span></span><span aria-hidden="true" className="text-white/55 transition-transform group-open/section:rotate-180">⌄</span></summary>
    {open && <div className="border-t" style={{ borderColor: `${tone}26` }}>{items.map(item => <ContentRow key={item.id} item={item} cover={cover} inSong busy={busyIds.has(item.id)} onOpen={() => onOpenItem(item)} onToggle={key => onToggleFlag(item, key)}/>)}</div>}
  </details>;
}
