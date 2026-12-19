"use client";

import { useEffect, useState, type FormEvent } from "react";
import { getCardImageUrl } from "@/lib/supabaseCardUrl";
import { songCardText } from "@/lib/songCards";
import { CARD_ELEMENTS, isCardCopyComplete, type CardCopyTask, type ChxndlerCard } from "@/lib/chxndlerCard";

const elementStyles: Record<string, { color: string; icon: string }> = {
  HEART: { color: "#FC54AF", icon: "/elements/heart.webp" },
  WATER: { color: "#38B6FF", icon: "/elements/water.webp" },
  LIGHTNING: { color: "#F2EF1D", icon: "/elements/lightning.webp" },
  DARKNESS: { color: "#FFFFFF", icon: "/elements/darkness.webp" },
};

const labelClass = "text-[.65rem] font-bold uppercase tracking-[.08em] text-white/45";
const inputClass = "mt-1.5 block w-full rounded-lg border border-white/10 bg-black/25 px-3 py-2.5 text-sm font-normal normal-case leading-6 tracking-normal text-white outline-none placeholder:text-white/30 focus:border-[#EF43A3]/60";

type Draft = { element: string; oneLiner: string; power1Name: string; power1Description: string; power2Name: string; power2Description: string };
type Props = {
  songId: string; title: string; element: string; card: ChxndlerCard | null; copyTask: CardCopyTask | null;
  onSaved: (card: ChxndlerCard, copyTask: CardCopyTask | null) => void;
};

/** The song's CHXNDLER card. `card` is null when none has been created yet. */
export default function ChxndlerCardSection({ songId, title, element, card, copyTask, onSaved }: Props) {
  const [open, setOpen] = useState(true);
  const [imageMissing, setImageMissing] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  // Until a card is saved, show the song's approved text and any art already uploaded for it.
  const approved = card ? null : songCardText(title);
  const shown = card || (approved && { oneLiner: approved.oneLiner, powers: approved.powers });
  const imageUrl = getCardImageUrl(card?.name || title);
  useEffect(() => setImageMissing(false), [imageUrl]);

  const elementName = (card?.element || element).trim().toUpperCase();
  const elementStyle = elementStyles[elementName];
  const copyDone = copyTask?.status === "done";

  function startEditing() {
    setMessage(null);
    setDraft({
      element: elementName, oneLiner: shown?.oneLiner || "",
      power1Name: shown?.powers[0]?.name || "", power1Description: shown?.powers[0]?.description || "",
      power2Name: shown?.powers[1]?.name || "", power2Description: shown?.powers[1]?.description || "",
    });
  }
  const set = (field: keyof Draft, value: string) => setDraft(current => current && { ...current, [field]: value });

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || saving) return;
    setSaving(true); setMessage(null);
    try {
      const response = await fetch("/api/admin/song-card", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId, ...draft }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save this card.");
      onSaved(data.card, data.copyTask);
      for (const task of [data.copyTask, data.cardTask]) if (task) window.dispatchEvent(new CustomEvent("admin-task-updated", { detail: task }));
      setDraft(null);
      const taskNote = data.copyTask && data.copyTask.status !== copyTask?.status ? (data.copyTask.status === "done" ? " Card task checked off." : " Card task reopened.") : "";
      setMessage(data.warning ? { text: data.warning, tone: "error" } : { text: `Card saved.${taskNote}`, tone: "ok" });
    } catch (cause) { setMessage({ text: cause instanceof Error ? cause.message : "Unable to save this card.", tone: "error" }); }
    finally { setSaving(false); }
  }

  const draftComplete = !!draft && isCardCopyComplete({ oneLiner: draft.oneLiner, powers: [{ name: draft.power1Name, description: draft.power1Description }, { name: draft.power2Name, description: draft.power2Description }] });

  return <section className="rounded-2xl border border-white/[.08] bg-[#111116]/70 p-4 sm:p-5" data-song-section="card" aria-labelledby="chxndler-card-heading">
    <button type="button" aria-expanded={open} aria-controls="chxndler-card-panel" onClick={() => setOpen(value => !value)} className="flex w-full items-center gap-2 text-left">
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={`h-4 w-4 shrink-0 text-[#EF43A3] transition-transform ${open ? "rotate-90" : ""}`}><path strokeLinecap="round" strokeLinejoin="round" d="m7 4 6 6-6 6"/></svg>
      <h2 id="chxndler-card-heading" className="min-w-0 flex-1 text-sm font-bold uppercase tracking-[.08em] text-[#EF43A3]">CHXNDLER Card</h2>
      {copyTask && !copyDone && <span title="Task: Create 1 liner + 2 powers" className="shrink-0 rounded-full border border-[#FACC15]/50 px-2.5 py-1 text-[.65rem] font-bold uppercase tracking-wide text-[#FACC15]">Task to do</span>}
    </button>
    {open && <div id="chxndler-card-panel" className="mt-4 grid gap-5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      {!imageMissing
        ? <img src={imageUrl} alt={`${title} CHXNDLER card`} onError={() => setImageMissing(true)} className="mx-auto h-auto w-full max-w-[14rem] self-start rounded-xl" />
        : <div className="mx-auto grid aspect-[5/7] w-full max-w-[14rem] place-items-center self-start rounded-xl border border-dashed border-white/15 p-4 text-center text-xs text-white/45">Card image not uploaded yet.</div>}
      {draft ? <form onSubmit={event => void save(event)} className="min-w-0 space-y-4">
        <label className={`block ${labelClass}`}>Element<select required value={draft.element} onChange={event => set("element", event.target.value)} className={inputClass}><option value="">Choose an element</option>{CARD_ELEMENTS.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className={`block ${labelClass}`}>1 Liner<textarea rows={2} maxLength={500} value={draft.oneLiner} onChange={event => set("oneLiner", event.target.value)} className={`${inputClass} resize-y`} /></label>
        {([1, 2] as const).map(number => <fieldset key={number} className="min-w-0"><legend className={labelClass}>Power {number}</legend>
          <input aria-label={`Power ${number} name`} placeholder="Name" maxLength={80} value={draft[`power${number}Name`]} onChange={event => set(`power${number}Name`, event.target.value)} className={inputClass} />
          <textarea aria-label={`Power ${number} description`} placeholder="Description" rows={2} maxLength={500} value={draft[`power${number}Description`]} onChange={event => set(`power${number}Description`, event.target.value)} className={`${inputClass} resize-y`} />
        </fieldset>)}
        {!card && <p className="text-xs leading-5 text-[#FACC15]">Saving creates this card. It will appear in the public card store as Unreleased.</p>}
        {copyTask && !copyDone && <p className="text-xs leading-5 text-white/45">{draftComplete ? "Saving will check off “Create 1 liner + 2 powers”." : "Fill in the 1 liner and both powers to check off “Create 1 liner + 2 powers”."}</p>}
        <div className="flex gap-2"><button type="submit" disabled={saving} className="rounded-lg bg-[#EF43A3] px-4 py-2.5 text-sm font-bold text-[#170d14] transition hover:brightness-110 disabled:opacity-50">{saving ? "Saving…" : card ? "Save card" : "Create card"}</button><button type="button" disabled={saving} onClick={() => { setDraft(null); setMessage(null); }} className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-semibold text-white/55 disabled:opacity-50">Cancel</button></div>
      </form> : <div className="min-w-0">
        <dl className="space-y-4">
          <div><dt className={labelClass}>Element</dt><dd className="mt-1 flex items-center gap-2 text-base font-bold" style={{ color: elementStyle?.color }}>{elementStyle && <img src={elementStyle.icon} alt="" className="h-6 w-6 object-contain" />}{elementName || "Not set"}</dd></div>
          <div><dt className={labelClass}>1 Liner</dt><dd className="mt-1 break-words text-base leading-6 text-white">{shown?.oneLiner || "Not set"}</dd></div>
          {[0, 1].map(index => {
            const power = shown?.powers[index];
            return <div key={index}><dt className={labelClass}>Power {index + 1}</dt><dd className="mt-1 break-words"><span className="block text-base font-bold text-white">{power?.name || "Not set"}</span>{power?.description && <span className="mt-1 block text-sm leading-6 text-white/65">{power.description}</span>}</dd></div>;
          })}
        </dl>
        {!card && <p className="mt-4 text-xs leading-5 text-white/55">{approved ? "This is the song's approved text. " : ""}The card hasn&apos;t been created yet.</p>}
        <button type="button" onClick={startEditing} className="mt-4 rounded-lg border border-white/15 px-4 py-2.5 text-sm font-semibold text-white/75 transition hover:border-white/30 hover:text-white">{card ? "Edit card" : "Create card"}</button>
      </div>}
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`text-sm sm:col-start-2 ${message.tone === "error" ? "text-red-200" : "text-emerald-300"}`}>{message.text}</p>}
    </div>}
  </section>;
}
