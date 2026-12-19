"use client";

import type { LucideIcon } from "lucide-react";

export type OutreachBar<Key extends string> = { key: Key; label: string; value: number; color: string; Icon: LucideIcon };

/** Vertical bars matching Content's stage chart. Choosing a bar filters the list below; choosing it again shows everything. */
export default function OutreachBarChart<Key extends string>({ label, bars, selected, ready = true, onSelect }: {
  label: string;
  bars: OutreachBar<Key>[];
  selected: Key | null;
  ready?: boolean;
  onSelect: (key: Key | null) => void;
}) {
  const highest = Math.max(1, ...bars.map(bar => bar.value));
  return <div className="mb-4 rounded-xl border border-white/[.08] bg-[#111116]/70 p-3 sm:p-5">
    <div role="group" aria-label={`${label}; select a bar to filter the list`} className="grid auto-cols-fr grid-flow-col gap-2 sm:gap-6">{bars.map(({ key, label: name, value, color, Icon }) => {
      const active = selected === key;
      return <button key={key} type="button" aria-pressed={active} aria-label={`${name}: ${ready ? value : "loading"}`} title={active ? "Show all" : `Show ${name.toLowerCase()}`} onClick={() => onSelect(active ? null : key)} className={`group flex min-w-0 flex-col items-center rounded-lg px-1 py-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${active ? "brightness-125" : selected ? "opacity-50 hover:opacity-100" : "hover:bg-white/[.04]"}`}>
        <span className="flex h-36 w-full flex-col items-center justify-end border-b border-white/15 sm:h-48">
          <b className="mb-1.5 text-sm font-black tabular-nums sm:text-xl" style={{ color }}>{ready ? value.toLocaleString() : "—"}</b>
          {/* Small counts keep a visible sliver beside a very large one. */}
          <span className="w-full max-w-[4rem] rounded-t transition-[height] duration-500 group-hover:brightness-125 motion-reduce:transition-none" style={{ height: ready && value ? `max(.35rem, ${value / highest * 78}%)` : 0, backgroundColor: color }}/>
        </span>
        <span className="mt-2 flex w-full min-w-0 flex-col items-center justify-center gap-1 text-center text-[.6rem] font-bold uppercase leading-tight sm:text-xs lg:flex-row lg:gap-2 lg:text-sm lg:tracking-[.06em]" style={{ color }}><Icon aria-hidden="true" className="h-4 w-4 shrink-0 sm:h-5 sm:w-5"/><span className="min-w-0 max-w-full">{name}</span></span>
      </button>;
    })}</div>
  </div>;
}
