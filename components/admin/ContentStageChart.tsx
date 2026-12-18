"use client";

import { ArrowLeft, CalendarDays, Scissors, Send, Video, type LucideIcon } from "lucide-react";

export type ContentStage = "planned" | "recorded" | "edited" | "posted";
export type StageSummary = Record<ContentStage, { count: number; types: Array<{ name: string; count: number }> }>;

const stages: Array<{ key: ContentStage; label: string; color: string; Icon: LucideIcon }> = [
  { key: "planned", label: "Planned", color: "#FFFFFF", Icon: CalendarDays },
  { key: "recorded", label: "Recorded", color: "#38BDF8", Icon: Video },
  { key: "edited", label: "Edited", color: "#FBBF24", Icon: Scissors },
  { key: "posted", label: "Posted", color: "#34D399", Icon: Send },
];
// Each type keeps its color in every stage.
const typeColors: Record<string, string> = {
  acoustic: "#F59E0B", electric: "#38BDF8", other: "#A1A1AA", "live show": "#F43F5E", episodes: "#A855F7", studio: "#22C55E",
  "music video": "#FDE047", "behind the scenes": "#14B8A6", scenes: "#6366F1", release: "#FD52AF", "creative locations": "#A3E635",
  "live performance": "#EA580C", performance: "#E879F9", "song story": "#FDA4AF", cards: "#C4B5FD", picture: "#D4A373",
};
const spareColors = ["#67E8F9", "#FCA5A5", "#86EFAC", "#FDBA74", "#93C5FD"];
/** A type not listed above gets a spare color picked from its name, so it doesn't change between stages. */
const typeColor = (name: string) => typeColors[name.toLowerCase()] || spareColors[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % spareColors.length];
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-white";

/** Content by stage. Choosing a column filters the list and swaps the chart for that stage's types; choosing a type narrows it further. */
export default function ContentStageChart({ summary, stage, type, onStage, onType }: {
  summary: StageSummary | null;
  stage: ContentStage | null;
  type: string | null;
  onStage: (stage: ContentStage | null) => void;
  onType: (type: string | null) => void;
}) {
  const highest = Math.max(1, ...stages.map(item => summary?.[item.key].count || 0));
  const selected = stages.find(item => item.key === stage);
  const types = stage ? summary?.[stage].types || [] : [];
  const highestType = Math.max(1, ...types.map(item => item.count));

  if (selected) return <div className="rounded-xl border border-white/[.08] bg-[#111116]/70 p-3 sm:p-5">
    <div className="mb-3 flex items-center gap-2">
      <button type="button" autoFocus aria-label="Back to all stages" title="Back to all stages" onClick={() => onStage(null)} className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg text-white/75 transition hover:bg-white/[.06] hover:text-white ${focusRing}`}><ArrowLeft aria-hidden="true" className="h-5 w-5"/></button>
      <h2 className="flex min-w-0 items-center gap-2 text-sm font-bold uppercase tracking-[.1em] text-white/75"><selected.Icon aria-hidden="true" className="h-5 w-5 shrink-0" style={{ color: selected.color }}/>{selected.label}<span className="font-black tabular-nums text-white">{summary?.[selected.key].count.toLocaleString() ?? "—"}</span></h2>
    </div>
    {types.length ? <div className="overflow-x-auto"><div role="group" aria-label={`${selected.label} content by type`} className="flex min-w-full gap-2 sm:gap-4">{types.map(item => {
      const active = type === item.name, color = typeColor(item.name);
      return <button key={item.name} type="button" aria-pressed={active} aria-label={`${item.name}: ${item.count}`} title={`${item.name}: ${item.count.toLocaleString()}`} onClick={() => onType(active ? null : item.name)} className={`group flex min-w-[4.5rem] flex-1 flex-col items-center rounded-lg px-1 py-2 transition sm:min-w-[6rem] ${active ? "brightness-[1.35]" : type ? "opacity-50 hover:opacity-100" : ""} focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white`}>
        <span className="flex h-36 w-full flex-col items-center justify-end border-b border-white/15 sm:h-48">
          <b className="mb-1.5 text-sm font-black tabular-nums sm:text-xl" style={{ color }}>{item.count.toLocaleString()}</b>
          <span className="w-full max-w-[4rem] rounded-t transition-[height] duration-500 group-hover:brightness-125 motion-reduce:transition-none" style={{ height: `max(.35rem, ${(item.count / highestType) * 78}%)`, backgroundColor: color }}/>
        </span>
        <span className="mt-2 w-full break-words text-center text-[.6rem] font-bold uppercase leading-tight sm:text-xs" style={{ color }}>{item.name}</span>
      </button>;
    })}</div></div> : <p className="grid h-36 place-items-center text-sm text-white/40 sm:h-48">{summary ? "Nothing in this stage." : "Loading…"}</p>}
  </div>;

  return <div className="rounded-xl border border-white/[.08] bg-[#111116]/70 p-3 sm:p-5">
    <div role="group" aria-label="Content by stage" className="grid grid-cols-4 gap-2 sm:gap-6">{stages.map(({ key, label, color, Icon }) => {
      const value = summary?.[key].count;
      return <button key={key} type="button" aria-label={`${label}: ${value ?? "loading"}`} title={`${label}: ${value?.toLocaleString() ?? "…"}`} onClick={() => onStage(key)} className={`group flex min-w-0 flex-col items-center rounded-lg px-1 py-2 transition hover:bg-white/[.04] ${focusRing}`}>
        <span className="flex h-36 w-full flex-col items-center justify-end border-b border-white/15 sm:h-48">
          <b className="mb-1.5 text-sm font-black tabular-nums text-white sm:text-xl">{value?.toLocaleString() ?? "—"}</b>
          {/* Small stages keep a visible sliver beside a very large one. */}
          <span className="w-full max-w-[4rem] rounded-t transition-[height] duration-500 group-hover:brightness-125 motion-reduce:transition-none" style={{ height: value ? `max(.35rem, ${(value / highest) * 78}%)` : 0, backgroundColor: color }}/>
        </span>
        <span className="mt-2 flex min-w-0 flex-col items-center gap-1 text-[.6rem] font-bold uppercase text-white/75 sm:flex-row sm:gap-2 sm:text-sm sm:tracking-[.1em]"><Icon aria-hidden="true" className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" style={{ color }}/>{label}</span>
      </button>;
    })}</div>
  </div>;
}
