"use client";

import { useEffect, useMemo, useState } from "react";
import { songCoverPath } from "@/lib/songCover";

type SongIntroRow = { id: string; title: string; slug: string; live_one_liner: string | null; live_intro: string | null; source: { title: string; oneLiner: string; fullIntro: string } | null };
type ReviewEntry = { title: string; artist: string; oneLiner: string; fullIntro: string; reason: string };
type Filter = "all" | "one-liner" | "full-intro";
const fieldClass = "mt-1 w-full rounded-lg border border-white/10 bg-[#101014] px-3 py-2.5 text-sm leading-6 text-white outline-none focus:border-[#FD52AF]/60";

export default function SongIntrosPage() {
  const [rows, setRows] = useState<SongIntroRow[]>([]);
  const [reviews, setReviews] = useState<ReviewEntry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { oneLiner: string; fullIntro: string }>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    async function load() {
      setBusy(true); setError("");
      try {
        const imported = await fetch("/api/admin/song-intros", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "import-empty" }) });
        const importResult = await imported.json();
        if (!imported.ok && imported.status !== 207) throw new Error(importResult.error || "The intro library could not be imported.");
        const response = await fetch("/api/admin/song-intros", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Song intros could not be loaded.");
        if (!current) return;
        const nextRows = data.rows as SongIntroRow[];
        setRows(nextRows); setReviews(data.needsReview || []);
        setDrafts(Object.fromEntries(nextRows.map(row => [row.id, { oneLiner: row.live_one_liner || "", fullIntro: row.live_intro || "" }])));
        const changed = importResult.updatedRecords || 0;
        setNotice(changed ? `Filled ${importResult.updatedOneLiners || 0} one-liners and ${importResult.updatedFullIntros || 0} full intros across ${changed} catalog ${changed === 1 ? "record" : "records"}. Existing text was left as-is.` : data.schemaMissing ? data.schemaMessage : "Catalog intro fields are up to date. Existing text was left as-is.");
        if (importResult.failures?.length) setError(importResult.failures.join(" · "));
      } catch (reason) { if (current) setError(reason instanceof Error ? reason.message : "Song intros could not be loaded."); }
      finally { if (current) setBusy(false); }
    }
    void load();
    return () => { current = false; };
  }, []);

  const visibleRows = useMemo(() => rows.filter(row => {
    const draft = drafts[row.id] || { oneLiner: row.live_one_liner || "", fullIntro: row.live_intro || "" };
    if (filter === "one-liner" && draft.oneLiner.trim()) return false;
    if (filter === "full-intro" && draft.fullIntro.trim()) return false;
    return `${row.title} ${row.slug}`.toLowerCase().includes(search.toLowerCase().trim());
  }), [rows, drafts, filter, search]);

  async function save(row: SongIntroRow) {
    const draft = drafts[row.id]; if (!draft) return;
    setSaving(row.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/song-intros", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "save", songId: row.id, live_one_liner: draft.oneLiner, live_intro: draft.fullIntro }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Song intros could not be saved.");
      setRows(current => current.map(item => item.id === row.id ? { ...item, live_one_liner: data.song.live_one_liner, live_intro: data.song.live_intro } : item));
      setNotice(`${row.title} saved to the catalog. Its source copy remains available below.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Song intros could not be saved."); }
    finally { setSaving(null); }
  }

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setNotice("Intro copied."); }
    catch { setError("Clipboard access was unavailable."); }
  }

  return <section className="space-y-4 text-white">
    <header className="rounded-xl border border-[#FD52AF]/20 bg-[#FD52AF]/[.035] p-4 sm:p-5"><p className="text-xs font-bold uppercase tracking-[.2em] text-[#FD52AF]">Website · Templates</p><h2 className="mt-1 text-2xl font-black">Song Intros</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-white/55">Manage the artist’s live copy in the song catalog. New imports fill blank fields only; existing intros stay in place until you choose to use the source text.</p><p className="mt-2 text-xs text-white/40">{rows.length} catalog records · {rows.filter(row => row.source).length} matched to the intro library · {reviews.length} entries need review</p></header>
    {notice && <p role="status" className="rounded-lg border border-emerald-300/15 bg-emerald-300/[.04] px-3 py-2 text-xs text-emerald-100">{notice}</p>}
    {error && <p role="alert" className="rounded-lg border border-rose-300/20 bg-rose-300/[.05] px-3 py-2 text-xs text-rose-100">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"><label className="text-xs font-semibold text-white/50">Search songs<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Song title…" className={fieldClass}/></label><div className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-[#101014] p-1" role="group" aria-label="Filter songs">{([["all", "All Songs"], ["one-liner", "Missing One-Liner"], ["full-intro", "Missing Full Intro"]] as const).map(([key, label]) => <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)} className={`min-h-10 rounded-md px-3 text-xs font-semibold ${filter === key ? "bg-[#FD52AF]/15 text-[#ff9dcd]" : "text-white/55 hover:bg-white/[.05]"}`}>{label}</button>)}</div></div>
    {busy ? <p className="rounded-xl border border-white/10 p-8 text-center text-sm text-white/45">Loading catalog and filling empty fields…</p> : <div className="space-y-2">{visibleRows.map(row => {
      const draft = drafts[row.id] || { oneLiner: "", fullIntro: "" };
      const sourceOneConflict = !!row.source?.oneLiner && !!row.live_one_liner?.trim() && row.live_one_liner !== row.source.oneLiner;
      const sourceFullConflict = !!row.source?.fullIntro && !!row.live_intro?.trim() && row.live_intro !== row.source.fullIntro;
      return <article key={row.id} className="overflow-hidden rounded-xl border border-white/[.09] bg-[#101014]">
        <button type="button" aria-expanded={expanded === row.id} onClick={() => setExpanded(value => value === row.id ? null : row.id)} className="flex min-h-[4.5rem] w-full items-center gap-3 p-3 text-left sm:p-4"><img src={songCoverPath(row.slug, row.title)} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-white/10 object-cover"/><span className="min-w-0 flex-1"><span className="block truncate font-bold">{row.title}</span><span className="mt-1 block text-xs text-white/40">{row.live_one_liner?.trim() ? "One-Liner ready" : "Missing One-Liner"} · {row.live_intro?.trim() ? "Full Intro ready" : "Missing Full Intro"}{(sourceOneConflict || sourceFullConflict) ? " · Source version available" : ""}</span></span><span aria-hidden="true" className={`text-white/45 transition-transform ${expanded === row.id ? "rotate-180" : ""}`}>⌄</span></button>
        {expanded === row.id && <div className="space-y-4 border-t border-white/[.08] p-3 sm:p-5">
          <div><div className="flex flex-wrap items-center gap-2"><label htmlFor={`one-${row.id}`} className="mr-auto text-xs font-bold uppercase tracking-wider text-[#ff9dcd]">One-Liner</label><button type="button" onClick={() => void copy(draft.oneLiner)} disabled={!draft.oneLiner} className="min-h-9 rounded-md border border-white/10 px-3 text-xs disabled:opacity-35">Copy</button>{sourceOneConflict && <button type="button" onClick={() => setDrafts(current => ({ ...current, [row.id]: { ...draft, oneLiner: row.source!.oneLiner } }))} className="min-h-9 rounded-md border border-[#FD52AF]/30 px-3 text-xs text-[#ff9dcd]">Use source text</button>}</div><textarea id={`one-${row.id}`} rows={2} maxLength={700} value={draft.oneLiner} onChange={event => setDrafts(current => ({ ...current, [row.id]: { ...draft, oneLiner: event.target.value } }))} className={fieldClass}/>{sourceOneConflict && <p className="mt-2 rounded-lg border border-amber-200/15 bg-amber-200/[.035] p-3 text-xs leading-5 text-amber-100"><b className="block text-amber-200">Existing catalog value</b>{row.live_one_liner}<b className="mt-2 block text-amber-200">Source value · not applied</b>{row.source?.oneLiner}</p>}</div>
          <div><div className="flex flex-wrap items-center gap-2"><label htmlFor={`full-${row.id}`} className="mr-auto text-xs font-bold uppercase tracking-wider text-[#ff9dcd]">Full Intro</label><button type="button" onClick={() => void copy(draft.fullIntro)} disabled={!draft.fullIntro} className="min-h-9 rounded-md border border-white/10 px-3 text-xs disabled:opacity-35">Copy</button>{sourceFullConflict && <button type="button" onClick={() => setDrafts(current => ({ ...current, [row.id]: { ...draft, fullIntro: row.source!.fullIntro } }))} className="min-h-9 rounded-md border border-[#FD52AF]/30 px-3 text-xs text-[#ff9dcd]">Use source text</button>}</div><textarea id={`full-${row.id}`} rows={5} maxLength={6000} value={draft.fullIntro} onChange={event => setDrafts(current => ({ ...current, [row.id]: { ...draft, fullIntro: event.target.value } }))} className={fieldClass}/>{sourceFullConflict && <p className="mt-2 rounded-lg border border-amber-200/15 bg-amber-200/[.035] p-3 text-xs leading-5 text-amber-100"><b className="block text-amber-200">Existing catalog value</b>{row.live_intro}<b className="mt-2 block text-amber-200">Source value · not applied</b>{row.source?.fullIntro}</p>}</div>
          <div className="flex flex-wrap items-center gap-2"><span className="mr-auto text-[.68rem] text-white/35">These fields are shared across catalog recordings; show edits stay on the show.</span><button type="button" onClick={() => void save(row)} disabled={saving === row.id} className="min-h-11 rounded-lg bg-[#FD52AF] px-4 text-sm font-bold text-black disabled:opacity-50">{saving === row.id ? "Saving…" : "Save song intros"}</button></div>
        </div>}
      </article>;
    })}{!visibleRows.length && <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-white/40">No songs match this filter.</p>}</div>}
    <section className="rounded-xl border border-amber-200/15 bg-amber-200/[.025] p-4"><h3 className="font-bold text-amber-100">Needs Review · {reviews.length}</h3><p className="mt-1 text-xs text-white/45">Unmatched titles and recent drafts remain here. No song records were created.</p><div className="mt-3 space-y-2">{reviews.map(item => <details key={item.title} className="rounded-lg border border-white/[.08] bg-black/15 p-3"><summary className="cursor-pointer text-sm font-semibold">{item.title} <span className="font-normal text-white/40">· {item.artist}</span></summary><p className="mt-2 text-xs leading-5 text-amber-100/75">{item.reason}</p><div className="mt-2 grid gap-2 sm:grid-cols-2"><p className="text-xs leading-5 text-white/65"><b className="block text-[#ff9dcd]">One-Liner</b>{item.oneLiner}</p><p className="text-xs leading-5 text-white/65"><b className="block text-[#ff9dcd]">Full Intro</b>{item.fullIntro}</p></div></details>)}</div></section>
  </section>;
}
