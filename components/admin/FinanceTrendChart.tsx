"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { TrendCharge, TrendPoint } from "@/lib/financeTrend";

const HEIGHT = 200, TOP = 14, BOTTOM = 24, LEFT = 46, RIGHT = 12;
const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
const shortMoney = (value: number) => `$${value.toLocaleString("en-US")}`;
const monthName = (month: string, year = false) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC", ...(year ? { year: "numeric" } : {}) });

/** A round step (1, 2, 2.5 or 5 times a power of ten) giving about four gridlines. */
function tickStep(highest: number) {
  const rough = Math.max(highest, 4) / 4, power = 10 ** Math.floor(Math.log10(rough));
  return ([1, 2, 2.5, 5, 10].find(size => size * power >= rough) || 10) * power;
}

/** A dot for each month: filled for what was paid, hollow for what is expected from this month on. The values for a month show above the plot. */
export default function FinanceTrendChart({ label, color, points, now, undated, charges, colorOf }: { label: string; color: string; points: TrendPoint[]; now: string; undated: number; charges: TrendCharge[]; colorOf: (category: string) => string }) {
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
  const nowIndex = Math.max(0, points.findIndex(point => point.month === now));
  const index = picked ?? nowIndex, shown = points[index];
  const past = charges.filter(charge => !charge.upcoming).reverse(), upcoming = charges.filter(charge => charge.upcoming);
  const pastMonths = new Set(past.map(charge => charge.month)), upcomingMonths = new Set(upcoming.map(charge => charge.month));
  const chargeDate = (charge: TrendCharge) => !charge.date ? monthName(charge.month, true)
    : `${charge.estimated ? "~" : ""}${new Date(`${charge.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC", ...(charge.date.slice(0, 4) === now.slice(0, 4) ? {} : { year: "numeric" }) })}`;
  const dot = (filled: boolean) => <svg aria-hidden="true" width="10" height="10" className="shrink-0"><circle cx="5" cy="5" r="4" fill={filled ? color : "#111114"} stroke={color} strokeWidth="1.5"/></svg>;
  const chargeList = (title: string, rows: TrendCharge[], none: string) => <div className="min-w-0">
    <h4 className="flex items-center gap-1.5 text-xs font-bold text-white/80">{dot(rows === past)}{title}<span className="font-normal tabular-nums text-white/50">{rows.length}</span></h4>
    {rows.length ? <ul tabIndex={0} aria-label={title} className="mt-1 max-h-44 overflow-y-auto overscroll-contain pr-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF]">{rows.map((charge, row) => <li key={`${charge.month}-${charge.date}-${charge.name}-${row}`} className={`grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-2 border-t border-white/[.06] px-1 py-1 text-xs ${picked !== null && charge.month === shown.month ? "bg-white/10" : ""}`}><span className="whitespace-nowrap tabular-nums text-white/60" title={charge.estimated ? "Expected around this day, based on the last payment" : undefined}>{chargeDate(charge)}</span><span className="break-words font-semibold" style={{ color: colorOf(charge.category) }}>{charge.name}</span><b className="tabular-nums text-white">{money(charge.amount)}</b></li>)}</ul> : <p className="mt-1 text-xs text-white/50">{none}</p>}
  </div>;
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

  return <div ref={box} className="min-w-0">
    {empty ? <p className="grid min-h-24 place-items-center px-4 text-center text-sm text-white/55">No dated {label === "Total" ? "" : `${label} `}payments, past or upcoming.</p> : <>
      <div aria-live="polite" className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/60">
        <span className="min-w-[4.5rem] font-semibold text-white/80">{monthName(shown.month, true)}</span>
        <span className="flex items-center gap-1.5">{dot(true)}<b className="tabular-nums text-white">{shown.actual === null ? "—" : money(shown.actual)}</b>Actual{shown.month === now ? " so far" : ""}</span>
        <span className="flex items-center gap-1.5">{dot(false)}<b className="tabular-nums text-white">{shown.expected === null ? "—" : money(shown.expected)}</b>Expected</span>
      </div>
      <svg role="img" tabIndex={0} aria-label={`${label}: actual and expected spend by month. Use the left and right arrow keys to read each month.`} width="100%" height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} onPointerMove={pick} onPointerDown={pick} onPointerLeave={event => { if (event.pointerType === "mouse") setPicked(null); }} onKeyDown={onKeyDown} className="block touch-pan-y rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF]">
        {ticks.map(tick => <g key={tick}><line x1={LEFT} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} stroke="rgba(255,255,255,.1)"/><text x={LEFT - 8} y={y(tick)} dy=".32em" textAnchor="end" fontSize="11" fill="rgba(255,255,255,.55)" className="tabular-nums">{shortMoney(tick)}</text></g>)}
        {points.map((point, position) => (position - nowIndex) % every === 0 && <text key={point.month} x={x(position)} y={HEIGHT - 6} textAnchor={position === points.length - 1 ? "end" : "middle"} fontSize="11" fontWeight={point.month === now ? 700 : 400} fill={point.month === now ? "#fff" : "rgba(255,255,255,.55)"}>{monthName(point.month)}</text>)}
        <line x1={x(index)} x2={x(index)} y1={TOP} y2={HEIGHT - BOTTOM} stroke="rgba(255,255,255,.35)"/>
        {points.map((point, position) => <g key={point.month}>
          {point.expected !== null && upcomingMonths.has(point.month) && <circle cx={x(position)} cy={y(point.expected)} r="5" fill="#111114" stroke={color} strokeWidth="1.5"/>}
          {point.actual !== null && pastMonths.has(point.month) && <circle cx={x(position)} cy={y(point.actual)} r="5" fill={color}/>}
        </g>)}
        {shown.expected !== null && upcomingMonths.has(shown.month) && <circle cx={x(index)} cy={y(shown.expected)} r="7" fill="#111114" stroke={color} strokeWidth="2"/>}
        {shown.actual !== null && pastMonths.has(shown.month) && <circle cx={x(index)} cy={y(shown.actual)} r="7" fill={color} stroke="#111114" strokeWidth="2"/>}
      </svg>
    </>}
    {charges.length > 0 && <div className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {chargeList("Past charges", past, "Nothing in the last 12 months.")}
      {chargeList("Upcoming charges", upcoming, "Nothing in the next 6 months.")}
    </div>}
    {undated > 0 && <p className="mt-1 text-xs text-white/55">{money(undated)} more is planned with no date, so it isn&apos;t on the chart.</p>}
    {!empty && <details className="mt-1 text-xs text-white/60"><summary className="w-fit cursor-pointer py-1 font-semibold hover:text-white">See the numbers</summary>
      <table className="mt-1 w-full tabular-nums"><thead><tr className="text-left text-white/45"><th className="py-1 font-semibold">Month</th><th className="py-1 text-right font-semibold">Actual</th><th className="py-1 text-right font-semibold">Expected</th></tr></thead>
        <tbody>{points.map(point => <tr key={point.month} className="border-t border-white/[.06]"><td className="py-1">{monthName(point.month, true)}</td><td className="py-1 text-right text-white/85">{point.actual === null ? "—" : money(point.actual)}</td><td className="py-1 text-right text-white/85">{point.expected === null ? "—" : money(point.expected)}</td></tr>)}</tbody></table>
    </details>}
  </div>;
}
