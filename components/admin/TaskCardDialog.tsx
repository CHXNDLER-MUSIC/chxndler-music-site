"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ChxndlerCardSection from "@/components/admin/ChxndlerCardSection";
import type { CardCopyTask, ChxndlerCard } from "@/lib/chxndlerCard";

type CardProfile = { coverUrl: string; card: ChxndlerCard | null; copyTask: CardCopyTask | null; element: string };

/** A song's square cover art and CHXNDLER Card, opened from its task rows. Saving the card updates its tasks. */
export default function TaskCardDialog({ song, onClose }: { song: { id: string; title: string }; onClose: () => void }) {
  const [profile, setProfile] = useState<CardProfile | null>(null);
  const [error, setError] = useState("");
  const [coverMissing, setCoverMissing] = useState(false);
  const dialog = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/song-profile?id=${song.id}`, { cache: "no-store" }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load this song’s card.");
      if (active) setProfile(data);
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load this song’s card."); });
    return () => { active = false; };
  }, [song.id]);

  // The card form is only on the page while it is being edited.
  const close = useCallback(() => {
    if (dialog.current?.querySelector("form") && !window.confirm("Close without saving your card changes?")) return;
    onClose();
  }, [onClose]);
  useEffect(() => {
    const opener = document.activeElement;
    dialog.current?.focus();
    return () => { if (opener instanceof HTMLElement) opener.focus(); };
  }, []);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [close]);

  return createPortal(<div className="fixed inset-0 z-[900] grid place-items-center bg-black/80 p-3 backdrop-blur-sm sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${song.title} cover art and CHXNDLER card`} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#09090c] p-4 text-white shadow-2xl outline-none sm:p-5">
      <header className="mb-4 flex items-center gap-3"><h2 className="min-w-0 flex-1 break-words text-lg font-black">{song.title}</h2><button type="button" onClick={close} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-2xl leading-none text-white/60 hover:bg-white/[.08] hover:text-white">×</button></header>
      {error ? <p role="alert" className="text-sm text-red-200">{error}</p> : !profile ? <p role="status" className="py-8 text-center text-sm text-white/50">Loading…</p> : <div className="space-y-4">
        <section aria-labelledby="task-square-cover" className="rounded-2xl border border-white/[.08] bg-[#111116]/70 p-4 sm:p-5">
          <h3 id="task-square-cover" className="mb-4 text-sm font-bold uppercase tracking-[.08em] text-[#EF43A3]">Square Cover Art</h3>
          {coverMissing ? <div className="mx-auto grid aspect-square w-full max-w-[14rem] place-items-center rounded-xl border border-dashed border-white/15 p-4 text-center text-xs text-white/45 sm:mx-0">No square cover art yet.</div>
            : <a href={profile.coverUrl} target="_blank" rel="noreferrer" title="Open full size" className="mx-auto block w-full max-w-[14rem] sm:mx-0"><img src={profile.coverUrl} alt={`${song.title} square cover art`} onError={() => setCoverMissing(true)} className="aspect-square w-full rounded-xl object-cover"/></a>}
        </section>
        <ChxndlerCardSection songId={song.id} title={song.title} element={profile.element} card={profile.card} copyTask={profile.copyTask} onSaved={(card, copyTask) => setProfile(current => current && { ...current, card, copyTask, element: card.element })}/>
      </div>}
    </section>
  </div>, document.body);
}
