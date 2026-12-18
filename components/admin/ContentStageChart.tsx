"use client";

import { CalendarDays, Scissors, Send, Video, type LucideIcon } from "lucide-react";

export type ContentStage = "planned" | "recorded" | "edited" | "posted";
export type StageSummary = Record<ContentStage, { count: number; types: Array<{ name: string; count: number }> }>;

const stages: Array<{ key: ContentStage; label: string; color: string; Icon: LucideIcon }> = [
  { key: "planned", label: "Planned", color: "#FFFFFF", Icon: CalendarDays },
  { key: "recorded", label: "Recorded", color: "#38BDF8", Icon: Video },
  { key: "edited", label: "Edited", color: "#FBBF24", Icon: Scissors },
  { key: "posted", label: "Posted", color: "#34D399", Icon: Send },
];
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-white";

/** Content by stage. Choosing a column filters the list and shows that stage by type; choosing a type narrows it further. */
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

  return <div className="rounded-xl border border-white/[.08] bg-[#111116] p-3 sm:p-5">
    <div role="group" aria-label="Content by stage" className="grid grid-cols-4 gap-2 sm:gap-6">{stages.map(({ key, label, color, Icon }) => {
      const value = summary?.[key].count, active = stage === key;
      return <button key={key} type="button" aria-pressed={active} aria-label={`${label}: ${value ?? "loading"}`} title={`${label}: ${value?.toLocaleString() ?? "…"}`} onClick={() => onStage(active ? null : key)} className={`group flex min-w-0 flex-col items-center rounded-lg px-1 py-2 transition hover:bg-white/[.04] ${active ? "bg-white/[.06]" : stage ? "opacity-50 hover:opacity-100" : ""} ${focusRing}`}>
        <span className="flex h-36 w-full flex-col items-center justify-end border-b border-white/15 sm:h-48">
          <b className="mb-1.5 text-sm font-black tabular-nums text-white sm:text-xl">{value?.toLocaleString() ?? "—"}</b>
          {/* Small stages keep a visible sliver beside a very large one. */}
          <span className="w-full max-w-[4rem] rounded-t transition-[height] duration-500 group-hover:brightness-125 motion-reduce:transition-none" style={{ height: value ? `max(.35rem, ${(value / highest) * 78}%)` : 0, backgroundColor: color }}/>
        </span>
        <span className="mt-2 flex min-w-0 flex-col items-center gap-1 text-[.6rem] font-bold uppercase text-white/75 sm:flex-row sm:gap-2 sm:text-sm sm:tracking-[.1em]"><Icon aria-hidden="true" className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" style={{ color }}/>{label}</span>
      </button>;
    })}</div>
    {selected && <div className="mt-4 border-t border-white/[.08] pt-4">
      <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-white/75"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: selected.color }}/>{selected.label} by type</h2>
      {types.length ? <div role="group" aria-label={`${selected.label} content by type`} className="grid gap-0.5">{types.map(item => {
        const active = type === item.name;
        return <button key={item.name} type="button" aria-pressed={active} title={`${item.name}: ${item.count.toLocaleString()}`} onClick={() => onType(active ? null : item.name)} className={`grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] items-center gap-3 rounded-md px-2 py-1.5 text-left transition hover:bg-white/[.05] sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] ${active ? "bg-white/[.07]" : type ? "opacity-50 hover:opacity-100" : ""} ${focusRing}`}>
          <span className="truncate text-xs font-semibold text-white/80">{item.name}</span>
          <span className="flex min-w-0 items-center gap-2"><span className="h-3.5 rounded-r transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `max(.25rem, calc(${item.count / highestType} * (100% - 3.5rem)))`, backgroundColor: selected.color }}/><span className="text-xs font-bold tabular-nums text-white/70">{item.count.toLocaleString()}</span></span>
        </button>;
      })}</div> : <p className="py-3 text-sm text-white/40">Nothing in this stage.</p>}
    </div>}
  </div>;
}
