"use client";

import { useState } from "react";

type Bucket = { key: string; label: string; name: string; value: number; future: boolean; practiced: boolean };
const toDate = (value: string) => { const [year, month, day] = value.split("-").map(Number); return new Date(year, month - 1, day || 1); };
const toValue = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Practice over time: a bar per day for a week or month, and a bar per month for all time. Choosing a day filters the list below. */
export default function PracticeTimeline({ view, period, days, entries, today, color, selectedDay, onSelectDay }: {
  view: "days" | "songs";
  period: "all" | "week" | "month";
  days: string[];
  entries: Array<{ date: string; title: string }>;
  today: string;
  color: string;
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  const now = toDate(today);
  const byMonth = period === "all";
  const songsIn = (prefix: string) => new Set(entries.filter(entry => entry.date.startsWith(prefix)).map(entry => entry.title)).size;
  const daysIn = (prefix: string) => days.filter(day => day.startsWith(prefix)).length;
  const bucket = (key: string, label: string, name: string): Bucket => ({ key, label, name, value: view === "songs" ? songsIn(key) : daysIn(key), future: key > today, practiced: daysIn(key) > 0 });

  const buckets: Bucket[] = [];
  if (byMonth) {
    // Every month since the first practice, and at least six so a short history still reads as a timeline.
    const first = days.length ? toDate([...days].sort()[0]) : now;
    const count = Math.max(6, (now.getFullYear() - first.getFullYear()) * 12 + now.getMonth() - first.getMonth() + 1);
    const every = Math.ceil(count / 8);
    for (let index = 0; index < count; index++) {
      const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1);
      // Counted back from this month, so the current one is always labelled.
      buckets.push(bucket(toValue(date).slice(0, 7), (count - 1 - index) % every ? "" : date.toLocaleDateString("en-US", { month: "short" }), date.toLocaleDateString("en-US", { month: "long", year: "numeric" })));
    }
  } else {
    const start = period === "week" ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7) : new Date(now.getFullYear(), now.getMonth(), 1);
    const count = period === "week" ? 7 : new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (let index = 0; index < count; index++) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
      const label = period === "week" ? date.toLocaleDateString("en-US", { weekday: "short" }) : index % 7 ? "" : String(index + 1);
      buckets.push(bucket(toValue(date), label, date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })));
    }
  }

  const highest = Math.max(1, ...buckets.map(item => item.value));
  const describe = (item: Bucket) => {
    if (view === "days" && !byMonth) return item.future ? "Upcoming" : item.practiced ? "Practiced" : "No practice";
    if (view === "songs" && !item.value && item.practiced) return "Practiced, no songs logged";
    return `${item.value} ${view === "songs" ? "song" : "day"}${item.value === 1 ? "" : "s"}`;
  };
  const shown = buckets.find(item => item.key === (pointed ?? selectedDay));
  // A single day is either practiced or not, so those bars need no number.
  const numbered = period !== "month" && !(view === "days" && !byMonth);

  return <section aria-label="Practice timeline" className="mb-6 rounded-xl border border-white/[.08] bg-white/[.03] p-3 sm:p-4">
    <div className="mb-3 flex min-h-5 flex-wrap items-baseline justify-between gap-x-3 text-xs">
      <h3 className="font-bold uppercase tracking-[.16em] text-white/45">Timeline</h3>
      <p className="font-semibold tabular-nums text-white/75">{shown ? `${shown.name} · ${describe(shown)}` : view === "songs" ? `Songs per ${byMonth ? "month" : "day"}` : byMonth ? "Days per month" : "Days practiced"}</p>
    </div>
    <div className="flex" onPointerLeave={() => setPointed(null)}>{buckets.map(item => {
      const selected = selectedDay === item.key;
      const selectable = !byMonth && item.practiced;
      return <button key={item.key} type="button" aria-label={`${item.name}: ${describe(item)}`} aria-pressed={selectable ? selected : undefined} aria-disabled={!selectable || undefined}
        onPointerEnter={() => setPointed(item.key)} onFocus={() => setPointed(item.key)} onBlur={() => setPointed(null)} onClick={() => { if (selectable) onSelectDay(selected ? null : item.key); else setPointed(item.key); }}
        className={`group flex min-w-0 flex-1 flex-col items-center rounded-md transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${selectable ? "" : "cursor-default"} ${selectedDay && !selected ? "opacity-45 hover:opacity-100" : ""}`}>
        <span className={`flex w-full flex-col items-center justify-end border-b border-white/15 px-px ${view === "days" && !byMonth ? "h-12" : "h-28"}`}>
          {numbered && item.value > 0 && <span className="mb-1 text-xs font-bold tabular-nums text-white/85">{item.value}</span>}
          <span className="w-full max-w-[2rem] rounded-t transition-[height] group-hover:brightness-125 motion-reduce:transition-none" style={item.value ? { height: `${item.value / highest * 78}%`, backgroundColor: color } : { height: "2px", backgroundColor: item.future ? "transparent" : "rgba(255,255,255,.18)" }}/>
        </span>
        {/* Zero-width, so a label wider than its bar stays centred without pushing the bars apart. */}
        <span className={`mt-1.5 flex h-4 w-0 justify-center whitespace-nowrap text-[.65rem] font-semibold ${today.startsWith(item.key) ? "text-white" : "text-white/50"}`}>{item.label}</span>
      </button>;
    })}</div>
  </section>;
}
