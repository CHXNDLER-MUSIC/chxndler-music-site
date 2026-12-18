"use client";

import { useRef, useState } from "react";
import { ImageUp } from "lucide-react";

const MAX_SIZE = 1500;

/** Shrink large artwork before sending, since the host limits upload size. */
async function prepareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIZE / Math.min(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error();
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error()), "image/jpeg", 0.93));
}

/** The song's cover in its workspace header. Choosing a new image replaces it across the site. */
export default function SongCoverArt({ songId, title, coverUrl, onChanged }: { songId: string; title: string; coverUrl: string; onChanged: (coverUrl: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function upload(file: File) {
    setSaving(true); setMessage(null);
    try {
      const image = await prepareImage(file).catch(() => { throw new Error("That image could not be opened. Use a JPG, PNG or WebP."); });
      const form = new FormData();
      form.set("songId", songId);
      form.set("file", new File([image], "cover.jpg", { type: image.type }));
      const response = await fetch("/api/admin/cover-art", { method: "POST", body: form });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to change the cover art.");
      onChanged(result.coverUrl);
      setMessage({ text: "Cover updated across the site.", error: false });
    } catch (reason) { setMessage({ text: reason instanceof Error ? reason.message : "Unable to change the cover art.", error: true }); }
    finally { setSaving(false); if (input.current) input.current.value = ""; }
  }

  return <div className="flex min-w-0 flex-col items-center gap-1.5">
    <button type="button" disabled={saving} onClick={() => input.current?.click()} aria-label={`Change cover art for ${title}`} title="Change cover art" className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 shadow-[0_10px_32px_rgba(0,0,0,.3)] transition hover:border-[#EF43A3]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EF43A3] disabled:cursor-wait disabled:opacity-60 sm:h-24 sm:w-24"><img src={coverUrl} alt={`${title} artwork`} className="h-full w-full object-cover"/></button>
    <button type="button" disabled={saving} onClick={() => input.current?.click()} className="inline-flex items-center gap-1 text-[.65rem] font-semibold text-[#EF43A3] transition hover:text-white disabled:opacity-60"><ImageUp aria-hidden="true" className="h-3.5 w-3.5"/>{saving ? "Saving…" : "Change"}</button>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); }}/>
    {message && <p role={message.error ? "alert" : "status"} className={`break-words text-center text-[.65rem] leading-tight ${message.error ? "text-rose-200" : "text-emerald-300"}`}>{message.text}</p>}
  </div>;
}
