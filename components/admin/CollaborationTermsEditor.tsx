"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const fields = ["contribution", "compensation_songwriting", "recording_release", "creative_credits", "general_terms"] as const;
const labels: Record<typeof fields[number], string> = { contribution: "01 · Contribution", compensation_songwriting: "02 · Compensation & Songwriting", recording_release: "03 · Recording & Release", creative_credits: "04 · Creative Use & Credits", general_terms: "05 · General Terms" };
type Terms = Record<string, string>;
const standardTerms: Terms = {
  contribution: "Both parties agree to the specified contributions, recording arrangements, delivery requirements and reasonable revisions.",
  compensation_songwriting: "Recording royalties are calculated from master revenue received after applicable third-party fees, refunds, chargebacks and transaction taxes.\n\nRoyalties are paid through automated distributor splits where available. Any remaining recording royalties received directly by CHXNDLER are paid according to the agreed split at least annually.\n\nRecording royalties do not grant master ownership. Each songwriter retains their agreed composition ownership and collects songwriting royalties through their respective royalty organizations or publishing administrators. Applicable statutory royalty rights remain unaffected.",
  recording_release: "The collaborator hereby assigns their copyright interest in the master recording to CHXNDLER, excluding songwriting ownership and nonwaivable statutory rights.\n\nCHXNDLER retains exclusive master ownership and control over editing, distribution, promotion, licensing and release, subject to applicable composition rights.\n\nThe collaborator may not upload, distribute, release or license the recording without CHXNDLER's written permission. CHXNDLER decides whether and when the recording is released.",
  creative_credits: "Both parties agree to the specified credits and permit reasonable promotional use of their names and approved likenesses.\n\nCHXNDLER may use the recording in music videos, promotional content, edits and remixes, subject to applicable composition rights. Music video participation is optional.",
  general_terms: "Both parties confirm they have the necessary rights to their contributions and will disclose any third-party material or restrictions.\n\nThis agreement applies only to the specified song. Changes require mutual written approval.\n\nNew York law governs this agreement. Electronic signatures are accepted.",
};

export default function CollaborationTermsEditor() {
  const [draft, setDraft] = useState<Terms>({});
  const [message, setMessage] = useState("");
  const savedTerms = useRef<Terms | null>(null);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRef = useRef<Terms>({});
  draftRef.current = draft;

  const save = useCallback(async (terms: Terms) => {
    if (saving.current) return;
    saving.current = true;
    let didSave = false;
    setMessage("Saving changes…");
    try {
      const response = await fetch("/api/admin/collaboration-terms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ terms }) });
      const data = await response.json();
      if (!response.ok) { setMessage(data.error || "Could not save terms."); return; }
      savedTerms.current = terms;
      didSave = true;
      setMessage("Changes saved.");
    } catch {
      setMessage("Could not save terms. Changes will retry when you edit again.");
    } finally {
      saving.current = false;
      const latestDraft = draftRef.current;
      if (didSave && savedTerms.current && fields.every(field => (latestDraft[field] || "").trim()) && fields.some(field => (latestDraft[field] || "").trim() !== (savedTerms.current?.[field] || "").trim())) {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => { void save(draftRef.current); }, 800);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void fetch("/api/admin/collaboration-terms", { cache: "no-store" })
      .then(async response => ({ response, data: await response.json() }))
      .then(({ response, data }) => {
        if (!mounted) return;
        if (!response.ok) { setMessage(data.error || "Could not load agreement terms."); return; }
        const active = (data.versions || []).find((item: { active: boolean }) => item.active) || data.versions?.[0];
        const terms = { ...standardTerms, ...(active?.terms || {}) };
        savedTerms.current = terms;
        setDraft(terms);
      })
      .catch(() => { if (mounted) setMessage("Could not load agreement terms."); });
    return () => { mounted = false; if (timer.current) clearTimeout(timer.current); };
  }, []);

  useEffect(() => {
    const saved = savedTerms.current;
    if (!saved || fields.every(field => (draft[field] || "").trim() === (saved[field] || "").trim())) return;
    if (fields.some(field => !(draft[field] || "").trim())) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void save(draft); }, 800);
  }, [draft, save]);

  return <details className="group mb-5 rounded-2xl border border-[#ff3ea5]/20 bg-white/[.025] p-4 sm:p-6">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden"><span><span className="block text-xs font-bold uppercase tracking-[.2em] text-[#ff3ea5]">Agreement templates</span><span className="mt-1 block text-xl font-bold">Standard agreement terms</span></span><span aria-hidden="true" className="shrink-0 text-lg text-[#ff80c4] transition-transform group-open:rotate-180">⌄</span></summary>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {fields.map(field => <label key={field} className="text-xs text-white/55">{labels[field]}<textarea value={draft[field] || ""} onChange={event => setDraft(current => ({ ...current, [field]: event.target.value }))} rows={field === "compensation_songwriting" || field === "recording_release" ? 6 : 4} className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm text-white"/></label>)}
    </div>
    {message && <p role="status" className="mt-2 text-xs text-white/60">{message}</p>}
  </details>;
}
