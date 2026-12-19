"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { TrendPoint } from "@/lib/financeTrend";

const HEIGHT = 200, TOP = 14, BOTTOM = 24, LEFT = 46, RIGHT = 12;
const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
const shortMoney = (value: number) => `$${value.toLocaleString("en-US")}`;
const monthName = (month: string, year = false) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC", ...(year ? { year: "numeric" } : {}) });

/** A round step (1, 2, 2.5 or 5 times a power of ten) giving about four gridlines. */
function tickStep(highest: number) {
  const rough = Math.max(highest, 4) / 4, power = 10 ** Math.floor(Math.log10(rough));
  return ([1, 2, 2.5, 5, 10].find(size => size * power >= rough) || 10) * power;
}

/** Actual spend as a solid line up to this month, then expected spend as a dashed one. The values for a month show above the plot. */
export default function FinanceTrendChart({ label, color, points, now, undated }: { label: string; color: string; points: TrendPoint[]; now: string; undated: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width) setWidth(entry.contentRect.width); });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const values = points.flatMap(point => [point.actual || 0, point.expected || 0]);
  const empty = values.every(value => value === 0);
  const step = tickStep(Math.max(...values)), top = Math.max(step, Math.ceil(Math.max(...values) / step) * step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step);
  const x = (index: number) => LEFT + index * (width - LEFT - RIGHT) / Math.max(1, points.length - 1);
  const y = (value: number) => TOP + (1 - value / top) * (HEIGHT - TOP - BOTTOM);
  const path = (key: "actual" | "expected") => points.flatMap((point, index) => point[key] === null ? [] : [`${x(index).toFixed(1)},${y(point[key]!).toFixed(1)}`]).join(" L");
  const nowIndex = Math.max(0, points.findIndex(point => point.month === now));
  const index = picked ?? nowIndex, shown = points[index];
  const every = Math.ceil(points.length / Math.max(2, Math.floor((width - LEFT - RIGHT) / 44)));

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const spot = (event.clientX - event.currentTarget.getBoundingClientRect().left - LEFT) / (width - LEFT - RIGHT) * (points.length - 1);
    setPicked(Math.min(points.length - 1, Math.max(0, Math.round(spot))));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const move = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!move) return;
    event.preventDefault();
    setPicked(Math.min(points.length - 1, Math.max(0, index + move)));
  };
  const lineKey = (dashed: boolean) => <svg aria-hidden="true" width="20" height="4" className="shrink-0"><line x1="1" x2="19" y1="2" y2="2" stroke={color} strokeWidth="2" strokeLinecap="round" strokeDasharray={dashed ? "4 4" : undefined}/></svg>;

  return <div ref={box} className="min-w-0">
    {empty ? <p className="grid min-h-24 place-items-center px-4 text-center text-sm text-white/55">No dated {label === "Total" ? "" : `${label} `}payments, past or upcoming.</p> : <>
      <div aria-live="polite" className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/60">
        <span className="min-w-[4.5rem] font-semibold text-white/80">{monthName(shown.month, true)}</span>
        <span className="flex items-center gap-1.5">{lineKey(false)}<b className="tabular-nums text-white">{shown.actual === null ? "—" : money(shown.actual)}</b>Actual{shown.month === now ? " so far" : ""}</span>
        <span className="flex items-center gap-1.5">{lineKey(true)}<b className="tabular-nums text-white">{shown.expected === null ? "—" : money(shown.expected)}</b>Expected</span>
      </div>
      <svg role="img" tabIndex={0} aria-label={`${label}: actual and expected spend by month. Use the left and right arrow keys to read each month.`} width="100%" height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} onPointerMove={pick} onPointerDown={pick} onPointerLeave={event => { if (event.pointerType === "mouse") setPicked(null); }} onKeyDown={onKeyDown} className="block touch-pan-y rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF]">
        {ticks.map(tick => <g key={tick}><line x1={LEFT} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} stroke="rgba(255,255,255,.1)"/><text x={LEFT - 8} y={y(tick)} dy=".32em" textAnchor="end" fontSize="11" fill="rgba(255,255,255,.55)" className="tabular-nums">{shortMoney(tick)}</text></g>)}
        {points.map((point, position) => (position - nowIndex) % every === 0 && <text key={point.month} x={x(position)} y={HEIGHT - 6} textAnchor={position === points.length - 1 ? "end" : "middle"} fontSize="11" fontWeight={point.month === now ? 700 : 400} fill={point.month === now ? "#fff" : "rgba(255,255,255,.55)"}>{monthName(point.month)}</text>)}
        <line x1={x(index)} x2={x(index)} y1={TOP} y2={HEIGHT - BOTTOM} stroke="rgba(255,255,255,.35)"/>
        <path d={`M${path("expected")}`} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 5"/>
        <path d={`M${path("actual")}`} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        {shown.expected !== null && <circle cx={x(index)} cy={y(shown.expected)} r="4" fill="#111114" stroke={color} strokeWidth="2"/>}
        {shown.actual !== null && <circle cx={x(index)} cy={y(shown.actual)} r="5" fill={color} stroke="#111114" strokeWidth="2"/>}
      </svg>
    </>}
    {undated > 0 && <p className="mt-1 text-xs text-white/55">{money(undated)} more is planned with no date, so it isn&apos;t on the line.</p>}
    {!empty && <details className="mt-1 text-xs text-white/60"><summary className="w-fit cursor-pointer py-1 font-semibold hover:text-white">See the numbers</summary>
      <table className="mt-1 w-full tabular-nums"><thead><tr className="text-left text-white/45"><th className="py-1 font-semibold">Month</th><th className="py-1 text-right font-semibold">Actual</th><th className="py-1 text-right font-semibold">Expected</th></tr></thead>
        <tbody>{points.map(point => <tr key={point.month} className="border-t border-white/[.06]"><td className="py-1">{monthName(point.month, true)}</td><td className="py-1 text-right text-white/85">{point.actual === null ? "—" : money(point.actual)}</td><td className="py-1 text-right text-white/85">{point.expected === null ? "—" : money(point.expected)}</td></tr>)}</tbody></table>
    </details>}
  </div>;
}
