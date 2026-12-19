"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { songCoverPath } from "@/lib/songCover";

type ScheduleSong = { id: string; title: string; slug: string; is_released: boolean; release_date?: string | null };

type Move = { song: ScheduleSong; date: string | null };

const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FRIDAY = 5;
const EXTRA_OPEN_DATES = 3;
const TOUCH_HOLD_MS = 300;
const EDGE_PX = 80;

// Dates are plain YYYY-MM-DD values, so all math stays in UTC to avoid shifting a day.
const toDay = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
const fromDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const dateLabel = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
const songDate = (song: ScheduleSong) => song.release_date?.slice(0, 10) || "";

/** Every Friday after today without a release, continuing a few weeks past the last one. */
function openDates(songs: ScheduleSong[], today: string): string[] {
  const todayDay = toDay(today);
  const taken = new Set(songs.map(songDate).filter(Boolean).map(toDay));
  const last = Math.max(todayDay, ...taken);
  let friday = todayDay + 1;
  while (new Date(friday * DAY_MS).getUTCDay() !== FRIDAY) friday += 1;
  const open: string[] = [];
  for (let extra = 0; extra < EXTRA_OPEN_DATES; friday += WEEK_DAYS) {
    if (taken.has(friday)) continue;
    open.push(fromDay(friday));
    if (friday > last) extra += 1;
  }
  return open;
}

const filterSelect = (active: boolean) => `min-h-11 max-w-[7.5rem] appearance-none rounded-lg border px-3 text-center text-base font-bold text-[#FD52AF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:text-sm ${active ? "border-[#FD52AF] bg-[#2a1120]" : "border-white/15 bg-[#17171c]"}`;
const card = "flex w-36 shrink-0 snap-start flex-col rounded-xl border p-2 text-left sm:w-44";

function Cover({ song, dim }: { song: ScheduleSong; dim?: boolean }) {
  return <span className="block aspect-square w-full overflow-hidden rounded-lg bg-[#271323]"><img src={songCoverPath(song.slug, song.title)} alt="" draggable={false} loading="lazy" onError={event => { event.currentTarget.style.visibility = "hidden"; }} className={`h-full w-full object-cover ${dim ? "opacity-70" : ""}`}/></span>;
}

export default function ReleaseSchedule({ songs, today, loading, onSaved, onClose }: { songs: ScheduleSong[]; today: string; loading: boolean; onSaved: (songId: string, releaseDate: string | null) => void; onClose: () => void }) {
  const [editing, setEditing] = useState<{ id: string; date: string } | null>(null);
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState<{ text: string; error: boolean; undo?: Move[] } | null>(null);
  const [drag, setDrag] = useState<{ song: ScheduleSong; over: string } | null>(null);
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [headerBottom, setHeaderBottom] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const pointRef = useRef({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const suppressClickRef = useRef(false);
  const cancelDragRef = useRef<(() => void) | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const todayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const unscheduled = useMemo(() => songs.filter(song => !song.is_released && !songDate(song)).sort((a, b) => a.title.localeCompare(b.title)), [songs]);
  const open = useMemo(() => openDates(songs, today), [songs, today]);
  const entries = useMemo(() => [
    ...songs.filter(songDate).map(song => ({ date: songDate(song), song: song as ScheduleSong | null })),
    ...open.map(date => ({ date, song: null as ScheduleSong | null })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.song?.title || "").localeCompare(b.song?.title || "")), [songs, open]);
  const years = useMemo(() => [...new Set([...entries.map(entry => entry.date.slice(0, 4)), ...(year ? [year] : [])])].sort(), [entries, year]);
  const inFilter = (date: string) => (!year || date.slice(0, 4) === year) && (!month || date.slice(5, 7) === month);
  const visible = entries.filter(entry => inFilter(entry.date));
  const previous = visible.filter(entry => entry.date < today);
  const upcoming = visible.filter(entry => entry.date >= today);
  // The first card of each month carries its label; the year shows on the first one and whenever it changes.
  const monthLabels = new Map<string, string>();
  visible.forEach(({ date, song }, index) => {
    const before = visible[index - 1]?.date || "";
    if (before.slice(0, 7) === date.slice(0, 7)) return;
    const name = MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3).toUpperCase();
    monthLabels.set(song?.id || date, before.slice(0, 4) === date.slice(0, 4) ? name : `${name} ${date.slice(0, 4)}`);
  });
  const songCount = visible.filter(entry => entry.song).length;
  const suggestedDates = open.filter(inFilter).slice(0, 4);
  const editingSong = editing ? songs.find(song => song.id === editing.id) : undefined;
  const hasSongs = songs.length > 0;

  // The admin header stays above every popup, so start below wherever it currently sits.
  useLayoutEffect(() => {
    const measure = () => setHeaderBottom(Math.max(0, document.querySelector("[data-admin-header]")?.getBoundingClientRect().bottom ?? 0));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key !== "Escape") return; if (draggingRef.current) cancelDragRef.current?.(); else onCloseRef.current(); };
    // Registered up front and non-passive so a touch drag can stop the page from scrolling.
    const onTouchMove = (event: TouchEvent) => { if (draggingRef.current) event.preventDefault(); };
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("touchmove", onTouchMove);
      cancelDragRef.current?.();
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  // Open at today, or at the start of a filtered range that doesn't include it.
  useEffect(() => {
    const row = rowRef.current, marker = todayRef.current;
    if (!row) return;
    if (!marker) { row.scrollLeft = 0; return; }
    // Leave the latest release or two visible to the left of today.
    row.scrollLeft += marker.getBoundingClientRect().left - row.getBoundingClientRect().left - row.clientWidth * 0.4;
  }, [hasSongs, year, month]);

  async function patchDate({ song, date }: Move) {
    const response = await fetch("/api/admin/song-tracker", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: song.id, release_date: date }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Unable to save the release date.");
    onSaved(song.id, date);
  }

  async function applyMoves(moves: Move[], text: string, canUndo = true) {
    if (busyId) return;
    setBusyId(moves[0].song.id); setNotice(null);
    const undo: Move[] = [];
    try {
      for (const move of moves) {
        const before = songDate(move.song) || null;
        await patchDate(move);
        undo.unshift({ song: { ...move.song, release_date: move.date }, date: before });
      }
      setEditing(null);
      setNotice({ text, error: false, undo: canUndo ? undo : undefined });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unable to save the release date.";
      // A swap is two saves. If the second fails, put the first song back.
      let restored = true;
      for (const move of undo) { try { await patchDate(move); } catch { restored = false; } }
      setNotice({ text: restored ? reason : `${reason} Only part of the swap was saved, so check both dates.`, error: true });
    } finally { setBusyId(""); }
  }

  const save = (song: ScheduleSong, date: string | null) => applyMoves([{ song, date }], date ? `${song.title} is set for ${dateLabel(date)}.` : `${song.title} no longer has a release date.`);

  /** What dropping a song on a target would do, or null when it can't go there. */
  function dropAction(song: ScheduleSong, target: string): { moves: Move[]; text: string } | null {
    if (target.startsWith("open:")) { const date = target.slice(5); return { moves: [{ song, date }], text: `${song.title} is set for ${dateLabel(date)}.` }; }
    if (target === "undated") return songDate(song) ? { moves: [{ song, date: null }], text: `${song.title} no longer has a release date.` } : null;
    const other = songs.find(item => `song:${item.id}` === target);
    if (!other || other.id === song.id || other.is_released) return null;
    const from = songDate(song), to = songDate(other);
    // Swapping must never leave either song without a date or on a past one.
    if (!from || !to || from < today || to < today || from === to) return null;
    return { moves: [{ song, date: to }, { song: other, date: from }], text: `Swapped: ${song.title} is ${dateLabel(to)}, ${other.title} is ${dateLabel(from)}.` };
  }

  function startDrag(event: ReactPointerEvent, song: ScheduleSong) {
    suppressClickRef.current = false;
    if (busyId || event.button !== 0 || !event.isPrimary || cancelDragRef.current) return;
    const touch = event.pointerType !== "mouse";
    const pointerId = event.pointerId, startX = event.clientX, startY = event.clientY;
    let frame = 0, over = "";
    pointRef.current = { x: startX, y: startY };

    const targetAt = () => {
      const target = document.elementFromPoint(pointRef.current.x, pointRef.current.y)?.closest<HTMLElement>("[data-drop]")?.dataset.drop || "";
      return target && dropAction(song, target) ? target : "";
    };
    const tick = () => {
      const { x, y } = pointRef.current, row = rowRef.current, content = contentRef.current;
      if (ghostRef.current) ghostRef.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -60%) rotate(3deg)`;
      const speed = (position: number, start: number, end: number) => position < start + EDGE_PX ? -Math.min(1, (start + EDGE_PX - position) / EDGE_PX) * 20 : position > end - EDGE_PX ? Math.min(1, (position - end + EDGE_PX) / EDGE_PX) * 20 : 0;
      if (row) { const rect = row.getBoundingClientRect(); if (y >= rect.top && y <= rect.bottom) row.scrollLeft += speed(x, rect.left, rect.right); }
      if (content && content.scrollHeight > content.clientHeight) { const rect = content.getBoundingClientRect(); content.scrollTop += speed(y, rect.top, rect.bottom) / 2; }
      const next = targetAt();
      if (next !== over) { over = next; setDrag({ song, over }); }
      frame = requestAnimationFrame(tick);
    };
    const begin = () => {
      draggingRef.current = true; suppressClickRef.current = true;
      setEditing(null); setNotice(null); setDrag({ song, over: "" });
      frame = requestAnimationFrame(tick);
    };
    const hold = touch ? window.setTimeout(begin, TOUCH_HOLD_MS) : 0;
    const stop = () => {
      window.clearTimeout(hold); cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel);
      draggingRef.current = false; cancelDragRef.current = null; setDrag(null);
    };
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      pointRef.current = { x: next.clientX, y: next.clientY };
      if (draggingRef.current) { next.preventDefault(); return; }
      const distance = Math.hypot(next.clientX - startX, next.clientY - startY);
      if (touch) { if (distance > 10) stop(); } else if (distance > 6) begin();
    };
    const up = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      pointRef.current = { x: next.clientX, y: next.clientY };
      const target = draggingRef.current ? targetAt() : "";
      const action = target ? dropAction(song, target) : null;
      stop();
      if (action) void applyMoves(action.moves, action.text);
    };
    const cancel = (next: PointerEvent) => { if (next.pointerId === pointerId) stop(); };
    cancelDragRef.current = stop;
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancel);
  }

  function songCard(song: ScheduleSong) {
    const date = songDate(song);
    const details = (status: string, tone: string) => <>
      <Cover song={song} dim={song.is_released}/>
      <span className="mt-2 line-clamp-2 min-h-[2.5em] text-xs font-bold leading-tight text-white sm:text-sm">{song.title}</span>
      <span className="mt-1 text-[.7rem] tabular-nums text-white/60">{date ? dateLabel(date) : "No date yet"}</span>
      <span className={`mt-1 text-[.7rem] font-bold ${tone}`}>{status}</span>
    </>;
    if (song.is_released) return <div className={`${card} border-[#34D399] bg-white/[.02]`}>{details("Released", "text-emerald-300")}</div>;
    const selected = editing?.id === song.id;
    const overdue = !!date && date < today;
    return <div data-drop={date ? `song:${song.id}` : undefined} className="flex shrink-0"><button type="button" onPointerDown={event => startDrag(event, song)} onContextMenu={event => { if (draggingRef.current) event.preventDefault(); }} aria-pressed={selected} aria-label={`${date ? `Change release date for ${song.title}, ${dateLabel(date)}` : `Set release date for ${song.title}`}`} disabled={!!busyId} onClick={() => { if (suppressClickRef.current) { suppressClickRef.current = false; return; } setEditing(selected ? null : { id: song.id, date: date || suggestedDates[0] || open[0] || "" }); }} className={`${card} cursor-grab select-none transition [-webkit-touch-callout:none] hover:bg-white/[.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60 ${drag?.song.id === song.id ? "opacity-40" : ""} ${drag?.over === `song:${song.id}` ? "border-[#FD52AF] bg-[#FD52AF]/25 ring-2 ring-[#FD52AF]" : selected ? "border-[#FD52AF] bg-[#FD52AF]/10" : overdue ? "border-amber-200/40 bg-white/[.03]" : "border-white/[.12] bg-white/[.03]"}`}>{details(overdue ? "Not released yet" : date ? "Change date" : "Set date", overdue ? "text-amber-200" : "text-[#ff8bc4]")}</button></div>;
  }

  const openCard = (date: string) => <div data-drop={`open:${date}`} className={`${card} border-dashed ${drag?.over === `open:${date}` ? "border-[#FD52AF] bg-[#FD52AF]/25 ring-2 ring-[#FD52AF]" : "border-[#FD52AF]/50 bg-[#FD52AF]/[.04]"}`}>
    <span className="grid aspect-square w-full place-items-center rounded-lg bg-[#FD52AF]/[.06] text-5xl font-extrabold text-[#FD52AF]" aria-hidden="true">+</span>
    <span className="mt-2 text-xs font-bold text-[#ff9dcd] sm:text-sm">Open</span>
    <span className="mt-1 text-[.7rem] tabular-nums text-white/60">{dateLabel(date)}</span>
    {unscheduled.length > 0 && <select aria-label={`Choose a song for ${dateLabel(date)}`} value="" disabled={!!busyId} onChange={event => { const picked = unscheduled.find(item => item.id === event.target.value); if (picked) void save(picked, date); }} className="mt-auto min-h-11 w-full appearance-none rounded-lg border border-[#FD52AF]/40 bg-[#17171c] px-2 text-center text-base font-bold text-[#ff9dcd] disabled:opacity-50 sm:text-xs"><option value="">Pick a song</option>{unscheduled.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>}
  </div>;

  /** A release on the timeline: its dot on the line, with the card below. Side padding instead of a gap keeps the line unbroken. */
  function timelineItem({ date, song }: { date: string; song: ScheduleSong | null }) {
    const past = date < today;
    const target = !!drag?.over && drag.over === (song ? `song:${song.id}` : `open:${date}`);
    const month = monthLabels.get(song?.id || date);
    const dot = target ? "scale-[1.75] bg-white shadow-[0_0_.4rem_#fff,0_0_1rem_#FD52AF,0_0_1.75rem_#FD52AF]"
      : !song ? "border-2 border-dashed border-[#FD52AF] bg-[#09090c]"
      : song.is_released ? "bg-[#34D399] shadow-[0_0_.6rem_#34D399]"
      : past ? "bg-amber-200 shadow-[0_0_.6rem_#fde68a]"
      : "bg-[#FD52AF] shadow-[0_0_.6rem_#FD52AF]";
    const line = `h-0.5 flex-1 ${past ? "bg-[#34D399]/50" : "bg-[#FD52AF]/50"}`;
    return <li key={song?.id || `open-${date}`} className="flex shrink-0 snap-start flex-col">
      <span aria-hidden="true" className={`h-4 text-center text-xs font-extrabold leading-4 tracking-[.12em] ${past ? "text-[#34D399]" : "text-[#FD52AF]"}`}>{month}</span>
      <span aria-hidden="true" className="mb-2 flex h-7 items-center"><i className={line}/><i className={`h-3.5 w-3.5 shrink-0 rounded-full transition duration-150 motion-reduce:transition-none ${dot}`}/><i className={line}/></span>
      <div className="flex flex-1 px-1.5">{song ? songCard(song) : openCard(date)}</div>
    </li>;
  }

  return createPortal(<div className="fixed inset-0 z-[900] flex flex-col items-center bg-black/80 p-3 backdrop-blur-sm sm:px-6" style={{ paddingTop: `calc(${headerBottom}px + 0.75rem)` }} onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-label="Releases" onClick={event => event.stopPropagation()} className="flex max-h-full min-h-0 w-full min-w-0 max-w-[1500px] flex-col overflow-hidden rounded-2xl border border-[#FD52AF]/25 bg-[#09090c] text-white shadow-2xl">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2 sm:px-6"><h2 className="order-1 mr-auto text-xl font-black tracking-tight sm:text-2xl">RELEASES</h2><div className="order-3 flex w-full items-center gap-2 sm:order-2 sm:w-auto"><p aria-live="polite" className="mr-auto flex items-baseline gap-1.5 sm:mr-4"><b className="text-2xl font-black tabular-nums text-white">{loading && !hasSongs ? "—" : songCount}</b><span className="text-xs font-bold text-white/60">{songCount === 1 ? "SONG" : "SONGS"}</span></p><select aria-label="Filter releases by year" value={year} onChange={event => setYear(event.target.value)} className={filterSelect(!!year)}><option value="">Year</option>{years.map(value => <option key={value} value={value}>{value}</option>)}</select><select aria-label="Filter releases by month" value={month} onChange={event => setMonth(event.target.value)} className={filterSelect(!!month)}><option value="">Month</option>{MONTHS.map((name, index) => <option key={name} value={String(index + 1).padStart(2, "0")}>{name}</option>)}</select></div><button ref={closeRef} type="button" aria-label="Close releases" onClick={onClose} className="order-2 grid h-11 w-11 place-items-center rounded-lg text-3xl leading-none text-white/70 sm:order-3 hover:bg-white/[.06] hover:text-white">×</button></header>
      <div ref={contentRef} className="min-h-0 overflow-y-auto overscroll-contain py-4">
        {notice && <p role={notice.error ? "alert" : "status"} className={`mb-3 px-4 text-sm sm:px-6 ${notice.error ? "text-red-200" : "text-emerald-200"}`}>{notice.text}{notice.undo && <button type="button" disabled={!!busyId} onClick={() => void applyMoves(notice.undo!, "Change undone.", false)} className="ml-1 min-h-11 rounded-lg px-3 font-bold text-[#FD52AF] hover:bg-white/[.06]">Undo</button>}</p>}
        {!hasSongs ? <p className="px-4 py-8 text-sm text-white/50 sm:px-6">{loading ? "Loading releases…" : "No songs to show."}</p> : <>
          <p className="mb-3 px-4 text-xs text-white/60 sm:px-6">Drag a song to an open date, or onto another song to swap dates. Drop it in No date yet to remove its date. On a phone, press and hold first.</p>
          <div ref={rowRef} tabIndex={0} role="group" aria-label="Previous and upcoming releases" className="flex overflow-x-auto overscroll-x-contain px-4 pb-4 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/40 sm:px-6">
            {!visible.length && <p className="py-8 text-sm text-white/60">No releases or open Fridays here.</p>}
            <ul aria-label="Previous releases" className="flex shrink-0 empty:hidden">{previous.map(timelineItem)}</ul>
            {inFilter(today) && <div ref={todayRef} className="flex shrink-0 flex-col items-center gap-2 pt-4"><span className="flex h-7 w-full items-center"><i aria-hidden="true" className="h-0.5 w-3 bg-[#34D399]/50"/><span className="rounded-full bg-[#FD52AF] px-3 py-1 text-[.7rem] font-extrabold text-black">TODAY</span><i aria-hidden="true" className="h-0.5 w-3 bg-[#FD52AF]/50"/></span><span className="w-0.5 flex-1 rounded-full bg-[#FD52AF]"/></div>}
            <ul aria-label="Upcoming releases" className="flex shrink-0 empty:hidden">{upcoming.map(timelineItem)}</ul>
          </div>
          {editing && editingSong && <form onSubmit={event => { event.preventDefault(); if (editing.date) void save(editingSong, editing.date); }} className="mx-4 mb-4 space-y-3 rounded-xl border border-[#FD52AF]/30 bg-[#111116]/70 p-4 sm:mx-6">
            <p className="text-sm font-bold">{editingSong.title}</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Open dates">{suggestedDates.map(value => <button key={value} type="button" disabled={!!busyId} onClick={() => void save(editingSong, value)} className="min-h-11 rounded-lg border border-[#FD52AF]/30 px-3 text-xs font-semibold tabular-nums text-[#ff9dcd] transition hover:bg-[#FD52AF]/10 disabled:opacity-50">{dateLabel(value)}</button>)}</div>
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" required min={today} aria-label={`Release date for ${editingSong.title}`} value={editing.date} onChange={event => setEditing({ id: editingSong.id, date: event.target.value })} className="min-h-11 min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 text-base text-white [color-scheme:dark] sm:flex-none sm:text-sm"/>
              <button disabled={!!busyId || !editing.date} className="min-h-11 rounded-lg bg-[#FD52AF] px-4 text-sm font-bold text-black disabled:opacity-50">{busyId ? "Saving…" : "Save"}</button>
              {songDate(editingSong) && <button type="button" disabled={!!busyId} onClick={() => void save(editingSong, null)} className="min-h-11 rounded-lg px-3 text-xs font-semibold text-white/60 hover:text-white disabled:opacity-50">Remove date</button>}
              <button type="button" onClick={() => setEditing(null)} className="min-h-11 rounded-lg px-3 text-xs font-semibold text-white/60 hover:text-white">Cancel</button>
            </div>
          </form>}
          <section data-drop="undated" aria-label="Songs with no release date" className={`mx-2 rounded-xl border border-dashed py-3 transition sm:mx-4 ${drag?.over === "undated" ? "border-[#FD52AF] bg-[#FD52AF]/15" : drag && songDate(drag.song) ? "border-[#FD52AF]/50" : "border-transparent"}`}>
            <h3 className="mb-3 px-2 text-xs font-bold uppercase tracking-[.12em] text-white/60">No date yet · {unscheduled.length}</h3>
            {unscheduled.length ? <ul className="flex gap-3 overflow-x-auto overscroll-x-contain px-2 pb-1">{unscheduled.map(song => <li key={song.id} className="flex shrink-0">{songCard(song)}</li>)}</ul> : <p className="px-2 py-6 text-sm text-white/60">Every song has a date. Drag one here to remove its date.</p>}
          </section>
        </>}
      </div>
    </section>
    {drag && <div ref={ghostRef} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-10 w-28 rounded-xl border-2 border-[#FD52AF] bg-[#17171c] p-1.5 shadow-2xl" style={{ transform: `translate(${pointRef.current.x}px, ${pointRef.current.y}px) translate(-50%, -60%) rotate(3deg)` }}><Cover song={drag.song}/></div>}
  </div>, document.body);
}
