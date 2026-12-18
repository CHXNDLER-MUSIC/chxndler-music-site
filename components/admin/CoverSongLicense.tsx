"use client";

import { useEffect, useRef, useState } from "react";

type License = { original_artist?: string; original_title?: string; license_number?: string; url: string | null };

/** Shown only for cover songs. Renders nothing for originals. */
export default function CoverSongLicense({ songId }: { songId: string }) {
  const [isCover, setIsCover] = useState(false);
  const [license, setLicense] = useState<License | null>(null);
  const [open, setOpen] = useState(true);
  const [artist, setArtist] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setIsCover(false); setLicense(null); setArtist(""); setError("");
    fetch(`/api/admin/cover-license?songId=${songId}`, { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (active && data) { setIsCover(data.isCover); setLicense(data.license); } })
      .catch(() => {});
    return () => { active = false; };
  }, [songId]);

  async function upload(file?: File) {
    if (!file) return;
    setUploading(true); setError("");
    try {
      const form = new FormData();
      form.set("songId", songId); form.set("file", file); form.set("originalArtist", artist);
      const response = await fetch("/api/admin/cover-license", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to upload the license.");
      setLicense(data.license);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to upload the license."); }
    finally { setUploading(false); if (input.current) input.current.value = ""; }
  }

  if (!isCover) return null;
  return <section className="rounded-2xl border border-white/[.08] bg-[#111116]/70 p-4 sm:p-5" aria-labelledby="cover-license-heading">
    <button type="button" aria-expanded={open} aria-controls="cover-license-panel" onClick={() => setOpen(value => !value)} className="flex w-full items-center gap-2 text-left">
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={`h-4 w-4 shrink-0 text-[#EF43A3] transition-transform ${open ? "rotate-90" : ""}`}><path strokeLinecap="round" strokeLinejoin="round" d="m7 4 6 6-6 6"/></svg>
      <h2 id="cover-license-heading" className="min-w-0 flex-1 text-sm font-bold uppercase tracking-[.08em] text-[#EF43A3]">Cover Song License</h2>
      <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[.65rem] font-bold uppercase tracking-wide ${license ? "border-[#4ADE80]/50 text-[#4ADE80]" : "border-[#FF4D5E]/50 text-[#FF4D5E]"}`}>{license ? "On file" : "Missing"}</span>
    </button>
    {open && <div id="cover-license-panel" className="mt-4">
      {license ? <dl className="grid gap-4 sm:grid-cols-3">
        {([["Original artist", license.original_artist], ["Original song", license.original_title], ["License number", license.license_number]] as const).filter(([, value]) => value).map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[.65rem] font-bold uppercase tracking-[.08em] text-white/45">{label}</dt><dd className="mt-1 break-words text-base font-bold text-white">{value}</dd></div>)}
      </dl> : <div>
        <p className="text-sm text-white/65">No license on file for this cover.</p>
        <label className="mt-3 block max-w-sm text-xs font-medium text-white/50">Original artist<input value={artist} onChange={event => setArtist(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white outline-none focus:border-[#EF43A3]/60"/></label>
      </div>}
      <div className="mt-4 flex flex-wrap gap-2">
        {license?.url && <a href={license.url} target="_blank" rel="noreferrer" className="rounded-lg bg-[#EF43A3] px-4 py-2.5 text-sm font-bold text-[#170d14] transition hover:brightness-110">View license</a>}
        <input ref={input} type="file" accept="application/pdf" className="hidden" aria-label="Choose license PDF" onChange={event => void upload(event.currentTarget.files?.[0])}/>
        <button type="button" disabled={uploading} onClick={() => input.current?.click()} className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-semibold text-white/75 transition hover:border-white/30 hover:text-white disabled:opacity-50">{uploading ? "Uploading…" : license ? "Replace PDF" : "Upload license PDF"}</button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}
    </div>}
  </section>;
}
