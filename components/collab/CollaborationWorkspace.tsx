"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabaseClient } from "@/lib/supabaseClient";
import { FileText, MessageCircle, Mic2, Music2, SlidersHorizontal, type LucideIcon } from "lucide-react";

type Note = { id: string; request_id: string; demo_version_id: string; author_role: string; author_name: string; category: string; categories?: string[]; comment: string; scope: string; start_seconds: number | null; end_seconds: number | null; status: string; created_at: string; deleted_at?: string | null; edited_at?: string | null; collab_demo_versions?: { version: number }; collab_feedback_replies?: Array<{ id: string; author_name: string; author_role: string; comment: string; created_at: string }> };
type Selection = { start: number; end: number } | null;
type Tab = "Demo & Feedback";
const CATEGORIES = [
  { name: "Lyrics", color: "#A78BFA", Icon: FileText }, { name: "Vocals", color: "#FD52AF", Icon: Mic2 },
  { name: "Music", color: "#22D3EE", Icon: Music2 }, { name: "Production", color: "#FBBF24", Icon: SlidersHorizontal }, { name: "General", color: "#94A3B8", Icon: MessageCircle },
];
const classes = { panel: "rounded-2xl border border-white/[.09] bg-white/[.025]", button: "rounded-lg border border-white/10 px-3 py-2 text-sm text-white/75 transition hover:border-white/20 hover:bg-white/[.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD52AF]" };
function clock(value?: number | null) { if (value == null || !Number.isFinite(Number(value))) return "Whole song"; const s = Math.max(0, Math.floor(Number(value))); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }
function date(value?: string | null) { return value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""; }
function titleCase(value: string) { return (value || "").replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase()); }
function formatBytes(size: number) { return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`; }
function categoryIcon(name: string): LucideIcon { return CATEGORIES.find(category => category.name === name)?.Icon || MessageCircle; }

function AudioPlayer({ src, hasDemo, notes, seekTo, seekKey, selection, onSelection, onMarkerClick }: { src: string | null; hasDemo: boolean; notes: Note[]; seekTo: number | null; seekKey: number; selection: Selection; onSelection: (selection: Selection) => void; onMarkerClick: (id: string) => void }) {
  const element = useRef<HTMLDivElement>(null), waveform = useRef<HTMLDivElement>(null), player = useRef<any>(null), regions = useRef<any>(null), gesture = useRef<{ mode: "point" | "new" | "start" | "end" | "move"; pointerX: number; start: number; end: number; moved: boolean } | null>(null);
  const [playing, setPlaying] = useState(false), [time, setTime] = useState(0), [duration, setTotal] = useState(0), [volume, setVolume] = useState(.85), [loadError, setLoadError] = useState(false);
  const categoryColor = (note: Note) => CATEGORIES.find(tag => tag.name === (note.categories?.[0] || note.category))?.color || "#94A3B8";
  useEffect(() => {
    if (!element.current || !src) return;
    let alive = true;
    (async () => {
      const WaveSurfer = (await import("wavesurfer.js")).default;
      const Regions = (await import("wavesurfer.js/dist/plugins/regions.esm.js")).default;
      if (!alive || !element.current) return;
      const wave: any = WaveSurfer.create({ container: element.current, height: 128, barWidth: 2, barGap: 2, barRadius: 2, waveColor: "rgba(255,255,255,.42)", progressColor: "#FD52AF", cursorColor: "#fff", cursorWidth: 2, normalize: true, url: src });
      player.current = wave;
      const plugin = wave.registerPlugin(Regions.create()); regions.current = plugin;
      wave.on("ready", () => { if (alive) { setLoadError(false); setTotal(wave.getDuration()); wave.setVolume(volume); } });
      wave.on("error", () => alive && setLoadError(true));
      wave.on("timeupdate", (value: number) => { if (!alive) return; setTime(value); });
      wave.on("play", () => alive && setPlaying(true)); wave.on("pause", () => alive && setPlaying(false));
      plugin.on("region-clicked", (region: any, event: MouseEvent) => { event.stopPropagation(); if (String(region.id).startsWith("feedback-")) onMarkerClick(String(region.id).slice(9)); });
      notes.forEach(note => { if (note.start_seconds == null) return; const end = note.end_seconds == null ? Math.min(wave.getDuration() || Number(note.start_seconds) + .2, Number(note.start_seconds) + .2) : Number(note.end_seconds); plugin.addRegion({ id: `feedback-${note.id}`, start: Number(note.start_seconds), end: Math.max(Number(note.start_seconds) + .05, end), color: note.status === "resolved" ? "rgba(255,255,255,.08)" : `${categoryColor(note)}30`, drag: false, resize: false }); });
    })().catch(error => { console.error("[collab-player] WaveSurfer failed", error); if (alive) setLoadError(true); });
    return () => { alive = false; player.current?.destroy(); player.current = null; regions.current = null; };
  }, [src]);
  useEffect(() => { const plugin = regions.current; if (!plugin) return; for (const region of plugin.getRegions()) if (String(region.id).startsWith("feedback-")) region.remove(); notes.forEach(note => { if (note.start_seconds == null) return; const end = note.end_seconds == null ? Math.min(duration || Number(note.start_seconds) + .2, Number(note.start_seconds) + .2) : Number(note.end_seconds); plugin.addRegion({ id: `feedback-${note.id}`, start: Number(note.start_seconds), end: Math.max(Number(note.start_seconds) + .05, end), color: note.status === "resolved" ? "rgba(255,255,255,.08)" : `${categoryColor(note)}30`, drag: false, resize: false }); }); }, [notes, duration]);
  useEffect(() => { if (seekTo != null && player.current && Number.isFinite(seekTo)) player.current.setTime(Math.min(seekTo, duration || seekTo)); }, [seekTo, seekKey, duration]);
  useEffect(() => { player.current?.setVolume(volume); }, [volume]);
  const timeAtX = (clientX: number) => { const rect = waveform.current?.getBoundingClientRect(); if (!rect || !duration) return 0; return Math.max(0, Math.min(duration, ((clientX - rect.left) / rect.width) * duration)); };
  const pointerTime = (event: React.PointerEvent) => timeAtX(event.clientX);
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!src || !duration) return;
    const marker = (event.target as HTMLElement).closest<HTMLElement>(".wavesurfer-region[id^='feedback-']");
    if (marker?.id) { event.preventDefault(); event.stopPropagation(); onMarkerClick(marker.id.slice(9)); return; }
    event.preventDefault(); event.stopPropagation();
    const at = pointerTime(event), rect = waveform.current?.getBoundingClientRect(); if (!rect) return;
    const threshold = Math.max(.012, duration * (14 / rect.width));
    let mode: "point" | "new" | "start" | "end" | "move" = "new";
    if (selection) {
      const hasRange = selection.end - selection.start > .04;
      if (hasRange && Math.abs(at - selection.start) <= threshold) mode = "start";
      else if (hasRange && Math.abs(at - selection.end) <= threshold) mode = "end";
      else if (!hasRange && Math.abs(at - selection.start) <= threshold) mode = "point";
      else if (hasRange && at > selection.start + threshold && at < selection.end - threshold) mode = "move";
    }
    gesture.current = { mode, pointerX: event.clientX, start: selection?.start ?? at, end: selection?.end ?? at, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mode === "point") onSelection({ start: at, end: at });
    if (mode === "new") onSelection({ start: at, end: at });
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const active = gesture.current; if (!active) return;
    event.preventDefault(); event.stopPropagation();
    const at = pointerTime(event), threshold = 4;
    if (Math.abs(event.clientX - active.pointerX) >= threshold) active.moved = true;
    if (!active.moved) return;
    if (active.mode === "point") onSelection({ start: at, end: at });
    else if (active.mode === "start") onSelection({ start: Math.min(at, active.end - .05), end: active.end });
    else if (active.mode === "end") onSelection({ start: active.start, end: Math.max(at, active.start + .05) });
    else if (active.mode === "move") { const delta = at - timeAtX(active.pointerX); const length = active.end - active.start; const start = Math.max(0, Math.min(duration - length, active.start + delta)); onSelection({ start, end: start + length }); }
    else { const anchor = timeAtX(active.pointerX); onSelection({ start: Math.min(anchor, at), end: Math.max(anchor, at) }); }
  };
  const finishPointer = (event: React.PointerEvent<HTMLDivElement>) => { if (!gesture.current) return; event.preventDefault(); event.stopPropagation(); gesture.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); };
  const left = selection && duration ? (selection.start / duration) * 100 : null, right = selection && duration && selection.end - selection.start > .04 ? (selection.end / duration) * 100 : null;
  return <div className="px-1 py-2 sm:px-2">
    {src ? <div ref={waveform} className="relative touch-none select-none" onPointerDownCapture={handlePointerDown} onPointerMoveCapture={handlePointerMove} onPointerUpCapture={finishPointer} onPointerCancelCapture={finishPointer}>
      <div ref={element} className="min-h-28 w-full" aria-label="Audio waveform" />
      {selection && duration > 0 && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
        {left != null && right != null && <div className="absolute bottom-0 top-0 bg-[#FD52AF]/15" style={{ left: `${left}%`, width: `${Math.max(0, right - left)}%` }} />}
        {left != null && <><div className="absolute bottom-0 top-0 w-px bg-[#FD52AF] shadow-[0_0_5px_rgba(253,82,175,.45)]" style={{ left: `${left}%` }} /><div className="absolute top-0 h-full w-7 -translate-x-1/2 cursor-ew-resize" style={{ left: `${left}%`, pointerEvents: "auto" }} data-boundary="start" /><span className="absolute top-0 -translate-x-1/2 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[10px] text-pink-200" style={{ left: `${left}%` }}>{clock(selection.start)}</span></>}
        {right != null && <><div className="absolute bottom-0 top-0 w-px bg-[#FD52AF] shadow-[0_0_5px_rgba(253,82,175,.45)]" style={{ left: `${right}%` }} /><div className="absolute top-0 h-full w-7 -translate-x-1/2 cursor-ew-resize" style={{ left: `${right}%`, pointerEvents: "auto" }} data-boundary="end" /><span className="absolute top-0 -translate-x-1/2 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[10px] text-pink-200" style={{ left: `${right}%` }}>{clock(selection.end)}</span></>}
      </div>}
    </div> : <div className="grid min-h-28 place-items-center text-sm text-white/45">{hasDemo ? "Audio is unavailable for this version. Ask CHXNDLER to upload it again." : "No demo audio has been shared yet."}</div>}
    {src && duration > 0 && <div aria-hidden="true" className="mt-1 grid grid-cols-5 font-mono text-[10px] text-white/55">{[0, .25, .5, .75, 1].map((point, index) => <span key={point} className={index === 0 ? "text-left" : index === 4 ? "text-right" : "text-center"}>{clock(duration * point)}</span>)}</div>}
    {src && <p className="mt-1 text-[11px] text-white/40">{selection && selection.end - selection.start > .04 ? "Drag the pink lines to adjust your selection." : "Click to select a moment, or drag to select a section."}</p>}
    {loadError && src && <p role="alert" className="mt-2 text-sm text-amber-200">This audio could not be loaded. Refresh or ask CHXNDLER to upload it again.</p>}
    <div className="mt-2 flex flex-wrap items-center gap-2 sm:gap-3">
      <button type="button" disabled={!src || loadError} aria-label={playing ? "Pause" : "Play"} onClick={() => player.current?.playPause()} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FD52AF] text-base font-bold text-black disabled:opacity-40">{playing ? "Ⅱ" : "▶"}</button>
      <span className="min-w-[5.5rem] font-mono text-xs text-white/65"><span className="text-[#FD52AF]">{clock(time)}</span> <span className="text-white/45">/</span> {clock(duration)}</span>
      <label className="ml-auto flex items-center gap-2 text-xs text-white/40"><span className="sr-only">Volume</span><span aria-hidden="true">◖</span><input aria-label="Volume" type="range" min="0" max="1" step=".01" value={volume} onChange={event => setVolume(Number(event.target.value))} className="w-16 accent-[#FD52AF]" /></label>
    </div>
  </div>;
}

export default function CollaborationWorkspace({ requestId, admin, embedded = false, onClose }: { requestId: string; admin: boolean; embedded?: boolean; onClose?: () => void }) {
  const [tab] = useState<Tab>("Demo & Feedback"), [data, setData] = useState<any>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [versionId, setVersionId] = useState(""), [seekTo, setSeekTo] = useState<number | null>(null), [seekKey, setSeekKey] = useState(0), [selection, setSelection] = useState<Selection>(null);
  const [categories, setCategories] = useState<string[]>(["General"]), [scope, setScope] = useState("moment"), [comment, setComment] = useState(""), [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingNotes, setEditingNotes] = useState<Record<string, boolean>>({}), [editDrafts, setEditDrafts] = useState<Record<string, string>>({}), [editCategoryDrafts, setEditCategoryDrafts] = useState<Record<string, string[]>>({});
  const [filterStatus, setFilterStatus] = useState("All");
  const [selectedRequests, setSelectedRequests] = useState<string[]>([requestId]);
  const [uploadOpen, setUploadOpen] = useState(false), [uploadKind, setUploadKind] = useState<"demo" | "file" | null>(null), [uploadFile, setUploadFile] = useState<File | null>(null), [uploadNotes, setUploadNotes] = useState(""), [fileDescription, setFileDescription] = useState(""), [uploadProgress, setUploadProgress] = useState(0), [uploadStage, setUploadStage] = useState("");
  const [sharedFilesOpen, setSharedFilesOpen] = useState(false), [versionMenuOpen, setVersionMenuOpen] = useState(false), [optionsOpen, setOptionsOpen] = useState(false), [agreement, setAgreement] = useState<any>(null), [agreementOpen, setAgreementOpen] = useState(false);
  const [deadline, setDeadline] = useState(""), [deadlineReason, setDeadlineReason] = useState("");
  const [terminationNotice, setTerminationNotice] = useState(""), [terminationConfirm, setTerminationConfirm] = useState(false);
  const [workspaceLink, setWorkspaceLink] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const currentDemo = useMemo(() => (data?.demos || []).find((demo: any) => demo.id === versionId) || data?.demos?.[0], [data, versionId]);
  const notes: Note[] = ((data?.feedback || []) as Note[]).filter(note => !admin || selectedRequests.includes(note.request_id));
  const currentNotes = useMemo(() => notes.filter(note => note.demo_version_id === currentDemo?.id), [notes, currentDemo?.id]);
  const openCount = notes.filter(note => note.status !== "resolved").length;
  const resolvedCount = notes.filter(note => note.status === "resolved").length;

  const load = useCallback(async (selectedVersion?: string) => {
    setError("");
    try {
      const params = new URLSearchParams({ requestId }); if (selectedVersion) params.set("version", selectedVersion);
      const response = await fetch(`/api/collab/workspace?${params}`, { cache: "no-store" }), result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load this workspace.");
      setData(result);
      const chosen = result.demos?.find((demo: any) => demo.id === (selectedVersion || versionId));
      if (chosen) setVersionId(chosen.id); else if (result.demos?.length) setVersionId((result.demos.find((demo: any) => demo.status === "shared") || result.demos[0]).id);
      if (result.collaborators?.length) setSelectedRequests((prior: string[]) => prior.length ? prior : [requestId]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load this workspace."); }
  }, [requestId, versionId]);
  useEffect(() => { void load(); }, []);
  useEffect(() => { try { const saved = localStorage.getItem(`collab-draft-${requestId}`); if (saved) { const draft = JSON.parse(saved); const restored = draft.selection || null; setComment(draft.comment || ""); setCategories(draft.categories?.length ? [draft.categories[0]] : ["General"]); setScope(draft.scope === "song" ? "song" : restored && restored.end - restored.start > .04 ? "section" : "moment"); setSelection(restored); } } catch {} }, [requestId]);
  useEffect(() => { try { localStorage.setItem(`collab-draft-${requestId}`, JSON.stringify({ comment, categories, scope, selection })); } catch {} }, [requestId, comment, categories, scope, selection]);
  useEffect(() => { if (versionId) void load(versionId); }, [versionId]);

  async function action(body: Record<string, unknown>) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/collab/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId, ...body }) }), result = await response.json();
      if (!response.ok) throw new Error(result.error || "That action could not be completed.");
      if (body.action === "feedback") {
        const createdAt = new Date().toISOString();
        const note: Note = {
          id: result.id,
          request_id: requestId,
          demo_version_id: String(body.demoId),
          author_role: admin ? "admin" : "collaborator",
          author_name: admin ? "CHXNDLER" : data?.workspace?.artist_name || "Collaborator",
          category: String(body.category || "General"),
          categories: Array.isArray(body.categories) ? body.categories as string[] : [String(body.category || "General")],
          comment: String(body.comment || ""),
          scope: String(body.scope || "song"),
          start_seconds: typeof body.startSeconds === "number" ? body.startSeconds : null,
          end_seconds: typeof body.endSeconds === "number" ? body.endSeconds : null,
          status: "open",
          created_at: createdAt,
          collab_demo_versions: { version: currentDemo?.version || 1 },
          collab_feedback_replies: [],
        };
        setData((previous: any) => previous ? { ...previous, feedback: [note, ...(previous.feedback || [])] } : previous);
        return result;
      }
      if (body.action === "submit-for-feedback") {
        setWorkspaceLink(String(result.workspaceUrl || ""));
        setData((previous: any) => previous ? { ...previous, workspace: { ...previous.workspace, status: "awaiting_review" } } : previous);
        return result;
      }
      await load(versionId); return result;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "That action could not be completed."); return null; }
    finally { setBusy(false); }
  }
  async function uploadDemo(file: File, shareNow: boolean) {
    setBusy(true); setUploadProgress(0); setUploadStage("Uploading securely…"); setError("");
    try {
      const mimeType = file.type || (file.name.toLowerCase().endsWith(".mp3") ? "audio/mpeg" : file.name.toLowerCase().endsWith(".wav") ? "audio/wav" : "audio/mp4");
      let result: any;
      if (file.size <= 4 * 1024 * 1024) {
        const form = new FormData();
        form.set("action", "upload-demo"); form.set("requestId", requestId); form.set("file", file); form.set("notes", uploadNotes); form.set("shareNow", String(shareNow)); form.set("requestIds", (selectedRequests.length ? selectedRequests : [requestId]).join(","));
        result = await new Promise<any>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/collab/workspace");
          xhr.upload.onprogress = event => { if (event.lengthComputable) { setUploadProgress(Math.max(1, Math.round((event.loaded / event.total) * 88))); setUploadStage("Uploading audio securely…"); } };
          xhr.upload.onload = () => { setUploadProgress(90); setUploadStage("Saving version…"); };
          xhr.onerror = () => reject(new Error("Audio upload failed. Check your connection and retry."));
          xhr.onabort = () => reject(new Error("Audio upload was cancelled."));
          xhr.onload = () => {
            let payload: any = {};
            try { payload = JSON.parse(xhr.responseText || "{}"); } catch {}
            if (xhr.status < 200 || xhr.status >= 300) reject(new Error(payload.error || "The audio version could not be saved."));
            else resolve(payload);
          };
          xhr.send(form);
        });
      } else {
        const reserve = await fetch("/api/collab/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reserve-demo-upload", requestId, filename: file.name, mimeType, fileSize: file.size, notes: uploadNotes }) });
        const reserved = await reserve.json(); if (!reserve.ok) throw new Error(reserved.error || "Could not prepare the upload.");
        setUploadProgress(12); setUploadStage("Uploading audio to secure storage…");
        const { error: uploadError } = await supabaseClient.storage.from("collaboration-workspace").uploadToSignedUrl(reserved.path, reserved.token, file, { contentType: mimeType, upsert: false });
        if (uploadError) throw new Error(uploadError.message || "The audio upload failed.");
        setUploadProgress(88); setUploadStage("Saving version…");
        const finish = await fetch("/api/collab/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "finish-demo-upload", requestId, demoId: reserved.id, shareNow, requestIds: selectedRequests.length ? selectedRequests : [requestId] }) });
        result = await finish.json(); if (!finish.ok) throw new Error(result.error || "The version could not be finalized.");
        result.id ||= reserved.id;
      }
      if (!result.id) throw new Error("The upload finished, but the version record was not returned. Refresh the workspace before retrying.");
      setUploadProgress(100); setUploadStage("Upload complete.");
      setVersionId(result.id); setUploadOpen(false); setUploadFile(null); setUploadNotes("");
      await load(result.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Upload failed. Your selected file and version note are still here."); }
    finally { setBusy(false); setUploadProgress(0); setUploadStage(""); }
  }
  async function uploadSharedFile(file: File) {
    setBusy(true); setUploadProgress(15); setUploadStage("Preparing secure upload…"); setError("");
    try {
      const mimeType = file.type || "application/octet-stream";
      // Small files use the same-origin server upload route. This avoids
      // browser-side Supabase signed-upload failures while staying below
      // Vercel's request body limit; larger files use direct signed uploads.
      if (file.size <= 4 * 1024 * 1024) {
        setUploadProgress(12); setUploadStage("Uploading file securely…");
        await new Promise<void>((resolve, reject) => {
          const form = new FormData();
          form.set("action", "upload-supporting-file");
          form.set("requestId", requestId);
          form.set("file", file);
          form.set("description", fileDescription);
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/collab/workspace");
          xhr.upload.onprogress = event => {
            if (event.lengthComputable) setUploadProgress(Math.min(84, Math.max(12, Math.round((event.loaded / event.total) * 84))));
          };
          xhr.onerror = () => reject(new Error("File upload failed. Check your connection and retry."));
          xhr.onabort = () => reject(new Error("File upload was cancelled."));
          xhr.onload = () => {
            let payload: any = {};
            try { payload = JSON.parse(xhr.responseText || "{}"); } catch {}
            if (xhr.status < 200 || xhr.status >= 300) reject(new Error(payload.error || "The file could not be added to the workspace."));
            else resolve();
          };
          xhr.send(form);
        });
        setUploadProgress(100); setUploadStage("Upload complete.");
        setUploadOpen(false); setUploadFile(null); setFileDescription(""); await load(versionId);
        return;
      }
      const reserveResponse = await fetch("/api/collab/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reserve-supporting-file", requestId, filename: file.name, mimeType, fileSize: file.size }) });
      const reserved = await reserveResponse.json();
      if (!reserveResponse.ok) throw new Error(reserved.error || "Could not prepare the upload.");
      setUploadProgress(12); setUploadStage("Uploading file to secure storage…");
      const { error: uploadError } = await supabaseClient.storage.from("collaboration-workspace").uploadToSignedUrl(reserved.path, reserved.token, file, { contentType: mimeType, upsert: false });
      if (uploadError) throw new Error(uploadError.message || "The file upload failed.");
      setUploadProgress(85); setUploadStage("Adding file to the workspace…");
      const finishResponse = await fetch("/api/collab/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "finish-supporting-file", requestId, id: reserved.id, path: reserved.path, filename: file.name, mimeType, fileSize: file.size, description: fileDescription }) });
      const uploaded = await finishResponse.json();
      if (!finishResponse.ok) throw new Error(uploaded.error || "The file could not be added to the workspace.");
      setUploadProgress(100); setUploadStage("Upload complete.");
      setUploadOpen(false); setUploadFile(null); setFileDescription(""); await load(versionId);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "File upload failed."); }
    finally { setBusy(false); setUploadProgress(0); setUploadStage(""); }
  }
  async function showAgreement() { setAgreementOpen(true); setOptionsOpen(false); try { const response = await fetch(`/api/collab/workspace?requestId=${encodeURIComponent(requestId)}&tab=agreement`, { cache: "no-store" }); const result = await response.json(); if (response.ok) setAgreement(result.agreement); else setError(result.error || "Agreement unavailable."); } catch { setError("Agreement unavailable."); } }
  const statusLabel = (value: string) => titleCase(value || "in_progress");
  const threadNotes = useMemo(() => notes.filter(note => filterStatus === "All" || (filterStatus === "Resolved" ? note.status === "resolved" : note.status !== "resolved")).sort((a, b) => (a.start_seconds ?? -1) - (b.start_seconds ?? -1)), [notes, filterStatus]);

  const focusThread = (note: Note) => { setVersionId(note.demo_version_id); setSeekTo(note.start_seconds); setSeekKey(value => value + 1); setScope(note.scope === "song" ? "song" : note.end_seconds != null ? "section" : "moment"); setSelection(note.start_seconds == null ? null : { start: Number(note.start_seconds), end: Number(note.end_seconds ?? note.start_seconds) }); document.getElementById(`feedback-${note.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }); };
  const categoriesFor = (note: Note) => note.categories !== undefined ? note.categories : [note.category || "General"];
  const comments = (data?.feedback || []) as Note[];

  return <main style={{ backgroundColor: admin && !embedded ? "transparent" : "#000", backgroundImage: "none", color: "#fff", isolation: "isolate" }} className={embedded ? "min-h-full w-full min-w-0 rounded-2xl border border-white/[.08] p-3 text-white sm:p-5" : "min-h-screen px-3 py-5 text-white sm:px-6 sm:py-8"}>
    <div className={embedded ? "w-full min-w-0" : "mx-auto w-full max-w-[1440px]"}>
      <header className="flex flex-wrap items-center gap-3 border-b border-white/[.08] pb-4">
        {embedded && onClose && <button type="button" aria-label="Back to request" onClick={onClose} className="mr-1 rounded-full p-2 text-white/50 hover:bg-white/10 hover:text-white">←</button>}
        {data?.workspace?.artwork_url ? <img src={data.workspace.artwork_url} alt={`${data.workspace.song_title} cover art`} className="h-12 w-12 shrink-0 rounded-xl border border-white/10 object-cover" /> : <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-white/10 bg-[#131116] text-xl text-[#FD52AF]">♫</div>}
        <div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-white">CHXNDLER × {admin ? ((data?.collaborators || []).filter((person: any) => selectedRequests.includes(person.id)).map((person: any) => person.artist_name).join(", ") || data?.workspace?.artist_name || "COLLABORATOR") : data?.workspace?.artist_name || "COLLABORATOR"}</p><h1 className="truncate text-xl font-bold tracking-tight text-[#FD52AF] sm:text-2xl">{data?.workspace?.song_title || "Collaboration"}</h1><p className="mt-0.5 text-xs text-white/50">{statusLabel(data?.workspace?.status || "in_progress")}{data?.workspace?.deadline && <span className="ml-2 text-white/35">Due {date(data.workspace.deadline)}</span>}</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setSharedFilesOpen(true)} className={classes.button}>Files <span className="ml-1 text-white/55">{data?.shared_files?.length || 0}</span></button>
          {data?.workspace?.status !== "terminated" && <button type="button" onClick={() => { setUploadKind(null); setUploadOpen(true); }} className="rounded-lg bg-[#FD52AF] px-4 py-2 text-sm font-bold text-black transition hover:bg-[#ff79be]">＋ Upload version</button>}
        <div className="relative"><button type="button" aria-label="Workspace options" aria-expanded={optionsOpen} onClick={() => setOptionsOpen(value => !value)} className={`${classes.button} px-3 text-lg`}>···</button>{optionsOpen && <div className="absolute right-0 z-30 mt-2 max-h-[75vh] w-72 overflow-y-auto rounded-xl border border-white/10 bg-[#15151b] p-2 shadow-2xl"><button type="button" onClick={showAgreement} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-white/75 hover:bg-white/[.06]">Collaboration details & agreement</button>{admin ? <><button type="button" onClick={() => void action({ action: "reminder" })} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-white/75 hover:bg-white/[.06]">Send collaborator reminder</button><div className="border-y border-white/[.08] px-3 py-2"><p className="mb-1 text-xs text-white/45">Collaboration status</p>{["in_progress", "awaiting_review", "approved", "completed"].map(status => <button type="button" key={status} onClick={() => void action({ action: "status", status })} className={`mr-1 mt-1 rounded-full px-2 py-1 text-[10px] ${data?.workspace?.status === status ? "bg-[#FD52AF]/15 text-pink-200" : "bg-white/[.05] text-white/45 hover:text-white"}`}>{statusLabel(status)}</button>)}</div><div className="px-3 py-2"><p className="text-xs text-white/45">Extend recording deadline</p><input aria-label="New deadline" type="date" value={deadline} onChange={event => setDeadline(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#101014] px-2 py-2 text-sm text-white"/><input aria-label="Deadline reason" value={deadlineReason} onChange={event => setDeadlineReason(event.target.value)} placeholder="Reason (optional)" className="mt-2 w-full rounded-lg border border-white/10 bg-[#101014] px-2 py-2 text-sm text-white placeholder:text-white/30"/><button type="button" disabled={!deadline || busy} onClick={async () => { const result = await action({ action: "deadline-propose", proposedDeadline: deadline, reason: deadlineReason }); if (result) { setDeadline(""); setDeadlineReason(""); } }} className="mt-2 text-xs font-semibold text-pink-300">Send extension request</button></div><details className="border-t border-white/[.08] px-3 py-2"><summary className="cursor-pointer text-xs text-red-200">Terminate collaboration</summary><p className="mt-2 text-[11px] leading-5 text-white/45">This ends workspace access. The signed agreement remains available.</p><textarea value={terminationNotice} onChange={event => setTerminationNotice(event.target.value)} placeholder="Written notice to the collaborator" rows={2} className="mt-2 w-full rounded-lg border border-white/10 bg-black/25 p-2 text-xs text-white"/><label className="mt-2 flex items-center gap-2 text-[11px] text-white/60"><input type="checkbox" checked={terminationConfirm} onChange={event => setTerminationConfirm(event.target.checked)} className="accent-[#FD52AF]"/>I confirm termination</label><button type="button" disabled={busy || !terminationConfirm || terminationNotice.trim().length < 10} onClick={async () => { const result = await action({ action: "terminate", confirmed: true, notice: terminationNotice }); if (result) { setTerminationConfirm(false); setTerminationNotice(""); } }} className="mt-2 rounded-md bg-red-500/80 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">Terminate & notify</button></details></> : (data?.extensions || []).filter((extension: any) => extension.status === "pending").map((extension: any) => <div key={extension.id} className="border-t border-white/[.08] px-3 py-3 text-xs"><p className="text-white/65">Deadline extension request: {date(extension.proposed_deadline)}</p>{extension.reason && <p className="mt-1 text-white/40">{extension.reason}</p>}<div className="mt-2 flex gap-3"><button type="button" onClick={() => void action({ action: "deadline-respond", extensionId: extension.id, accepted: true })} className="text-pink-300">Accept</button><button type="button" onClick={() => void action({ action: "deadline-respond", extensionId: extension.id, accepted: false })} className="text-white/45">Decline</button></div></div>)}</div>}</div>
        </div>
      </header>

      {error && <div role="alert" className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-[#FD52AF]/25 bg-[#FD52AF]/[.07] px-4 py-3 text-sm text-pink-100"><span>{error}</span><button type="button" aria-label="Dismiss" onClick={() => setError("")} className="text-white/50">×</button></div>}
      {data?.workspace?.status === "terminated" && !admin ? <p className="mt-8 rounded-xl border border-white/10 p-5 text-sm text-white/60">This collaboration workspace is no longer available. Contact CHXNDLER if you need help accessing your agreement.</p> : <>
        {currentDemo && <div className="relative mt-3 flex flex-wrap items-center gap-2"><span className="text-[10px] font-semibold uppercase tracking-[.16em] text-white/50">Version</span><div className="relative"><button type="button" aria-expanded={versionMenuOpen} onClick={() => setVersionMenuOpen(value => !value)} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[.035] px-3.5 py-2 text-sm font-semibold text-white/90 hover:border-white/20">Version {currentDemo.version}{currentDemo.id === data?.demos?.[0]?.id && <span className="text-[10px] font-medium uppercase tracking-wider text-[#FD52AF]/90">Latest</span>}<span className="text-xs text-white/45">⌄</span></button>{versionMenuOpen && <div className="absolute left-0 top-full z-20 mt-2 min-w-64 overflow-hidden rounded-xl border border-white/10 bg-[#15151b] p-1 shadow-2xl">{(data?.demos || []).map((demo: any) => <button key={demo.id} type="button" onClick={() => { if (demo.id !== currentDemo.id) { setVersionId(demo.id); setSeekTo(null); setScope(comment ? "song" : "moment"); setSelection(null); } setVersionMenuOpen(false); }} className={`block w-full rounded-lg px-3 py-2.5 text-left hover:bg-white/[.06] ${demo.id === currentDemo.id ? "bg-white/[.06]" : ""}`}><span className="text-sm font-semibold">Version {demo.version}</span>{demo.id === data?.demos?.[0]?.id && <span className="ml-2 text-[10px] font-medium uppercase tracking-wider text-[#FD52AF]/90">Latest</span>}{admin && demo.status === "draft" && <span className="ml-2 rounded-full bg-amber-300/10 px-2 py-0.5 text-[10px] text-amber-200">Draft</span>}<span className="mt-0.5 block text-[11px] text-white/55">{demo.notes || "Original demo"} · {date(demo.uploaded_at)}</span></button>)}</div>}</div><span className="text-xs text-white/55">{date(currentDemo.uploaded_at)}{currentDemo.notes ? ` · ${currentDemo.notes}` : ""}</span></div>}

        <div className="mt-4 grid min-w-0 gap-4">
          <section className="min-w-0 space-y-4">
            <div className={`${classes.panel} overflow-hidden`}>
              <div className="p-3 sm:p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] font-semibold uppercase tracking-[.17em] text-[#FD52AF]">Listen & comment</p>{currentDemo?.download_url && <a href={currentDemo.download_url} className="text-xs text-pink-300 hover:text-pink-200">Download audio</a>}</div>
              <AudioPlayer key={currentDemo?.id || "empty"} src={currentDemo?.audio_url || null} hasDemo={!!currentDemo} notes={currentNotes} seekTo={seekTo} seekKey={seekKey} selection={scope === "song" ? null : selection} onSelection={value => { setSelection(value); setScope(value && value.end - value.start > .04 ? "section" : "moment"); }} onMarkerClick={id => { const note = currentNotes.find(item => item.id === id); if (note) focusThread(note); }} />
              {currentDemo && <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] text-white/60"><span>Version {currentDemo.version} · uploaded by {currentDemo.uploaded_by || "CHXNDLER"}</span><span>{notes.length} comments · {openCount} open</span></div>}
              </div>

          <div className="border-t border-white/[.08] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><p className="text-sm font-semibold">Add comment</p>{scope === "song" ? <span className="rounded-full border border-[#FD52AF]/25 bg-[#FD52AF]/[.07] px-2.5 py-1 font-mono text-xs text-[#FD52AF]">Whole song</span> : selection && <span className="rounded-full border border-[#FD52AF]/30 bg-[#FD52AF]/[.08] px-2.5 py-1 font-mono text-xs font-semibold text-[#FD52AF]">{selection.end - selection.start > .04 ? `${clock(selection.start)}–${clock(selection.end)}` : clock(selection.start)}</span>}</div><div className="flex items-center gap-2">{scope !== "song" && selection && <button type="button" aria-label="Clear time selection" onClick={() => { setSelection(null); setScope("song"); }} className="grid h-7 w-7 place-items-center rounded-full text-sm text-white/55 hover:bg-white/10 hover:text-white">×</button>}<button type="button" aria-pressed={scope === "song"} onClick={() => { setScope(scope === "song" ? "moment" : "song"); setSelection(null); }} className={`rounded-full px-2.5 py-1 text-[11px] ${scope === "song" ? "bg-white/10 text-white/90" : "text-white/60 hover:text-white"}`}>Whole song</button></div></div>
            <div className="mt-3 flex flex-wrap gap-2">{CATEGORIES.map(tag => { const active = categories[0] === tag.name; const Icon = tag.Icon; return <button type="button" key={tag.name} aria-pressed={active} onClick={() => setCategories([tag.name])} style={{ borderColor: active ? `${tag.color}90` : "rgba(255,255,255,.1)", background: active ? `${tag.color}18` : "transparent", color: active ? tag.color : "rgba(255,255,255,.52)" }} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD52AF]"><Icon aria-hidden="true" className="h-3.5 w-3.5"/>{tag.name}</button>; })}</div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-stretch">
              <textarea value={comment} onChange={event => setComment(event.target.value)} placeholder="Share your thoughts..." rows={3} maxLength={5000} className="min-w-0 flex-1 resize-y rounded-xl border border-white/10 bg-black/25 px-3.5 py-3 text-sm text-white placeholder:text-white/30 focus:border-[#FD52AF]/50 focus:outline-none focus:ring-1 focus:ring-[#FD52AF]/30" />
              <button type="button" disabled={busy || !comment.trim() || !currentDemo || (scope !== "song" && !selection)} onClick={async () => { const category = categories[0] || "General"; const startSeconds = scope === "song" ? null : selection?.start ?? null; const endSeconds = scope === "section" ? selection?.end : null; const actualScope = scope === "song" ? "song" : endSeconds != null ? "section" : "moment"; const result = await action({ action: "feedback", demoId: currentDemo?.id, categories: [category], category, scope: actualScope, comment, startSeconds, endSeconds }); if (result) { setComment(""); setCategories(["General"]); setSelection(null); setScope("song"); } }} className="shrink-0 self-end rounded-lg bg-[#FD52AF] px-5 py-2.5 text-sm font-bold text-black shadow-[0_6px_20px_rgba(253,82,175,.15)] transition hover:bg-[#ff79be] disabled:opacity-40 sm:self-stretch">{busy ? "Posting…" : "Post comment"}</button>
            </div>
          </div>
          </div>


          </section>

          <aside className={`${classes.panel} min-w-0 p-4 sm:p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">COMMENTS <span className="ml-1 text-sm font-medium text-white/65">{notes.length}</span></h2><div className="flex gap-1 rounded-full bg-black/25 p-1">{(["All", "Open", "Resolved"] as const).map(value => { const count = value === "All" ? notes.length : value === "Open" ? openCount : resolvedCount; return <button type="button" key={value} onClick={() => setFilterStatus(value)} aria-pressed={filterStatus === value} className={`rounded-full px-2.5 py-1 text-[11px] ${filterStatus === value ? "bg-white/10 text-white/95" : "text-white/60 hover:text-white"}`}>{value} <span className="text-white/45">{count}</span></button>; })}</div></div>
            <div className="mt-2 max-h-[72vh] min-h-56 overflow-y-auto pr-1">
              {threadNotes.map(note => {
                return <article key={note.id} id={`feedback-${note.id}`} className="border-t border-white/[.08] py-4 first:border-t-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/[.08] font-semibold text-white/85">{(note.author_name || "?").trim().slice(0,1).toUpperCase()}</span><b className="text-white/90">{note.author_name}</b><span className="text-white/35">·</span><span className="text-white/65">Version {note.collab_demo_versions?.version || "?"}</span>{note.start_seconds !== null && <button type="button" onClick={() => focusThread(note)} className="rounded-full border border-[#FD52AF]/20 px-2 py-1 font-mono text-[10px] text-pink-200 hover:bg-[#FD52AF]/10">{clock(note.start_seconds)}{note.end_seconds !== null ? `–${clock(note.end_seconds)}` : ""}</button>}{note.scope === "song" && <button type="button" onClick={() => focusThread(note)} className="rounded-full border border-white/10 px-2 py-1 text-[10px] text-white/60">Whole song</button>}{categoriesFor(note).map(value => { const tag = CATEGORIES.find(item => item.name === value); const Icon = categoryIcon(value); return <span key={value} style={{ color: tag?.color || "#94A3B8", borderColor: `${tag?.color || "#94A3B8"}40`, background: `${tag?.color || "#94A3B8"}12` }} className="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px]"><Icon aria-hidden="true" className="h-3 w-3"/>{value}</span>; })}<span className="ml-auto text-[11px] text-white/55">{date(note.created_at)}</span></div>
                  <div className="mt-2 flex justify-end"><span className={`rounded-full px-2 py-1 text-[10px] ${note.status !== "resolved" ? "bg-pink-400/10 text-pink-200" : "bg-white/[.06] text-white/55"}`}>{note.status === "resolved" ? "Resolved" : "Open"}</span></div>
                  {note.deleted_at ? <p className="mt-2 text-sm italic text-white/35">Comment removed by its author.</p> : editingNotes[note.id] ? <div className="mt-2"><textarea value={editDrafts[note.id] ?? note.comment} onChange={event => setEditDrafts(value => ({ ...value, [note.id]: event.target.value }))} rows={3} className="w-full rounded-lg border border-white/10 bg-black/25 p-3 text-sm text-white"/><div className="mt-3 flex flex-wrap gap-2">{CATEGORIES.map(tag => { const Icon = tag.Icon; const selected = (editCategoryDrafts[note.id] ?? categoriesFor(note)).includes(tag.name); return <button key={tag.name} type="button" aria-pressed={selected} onClick={() => setEditCategoryDrafts(value => { const current = value[note.id] ?? categoriesFor(note); return { ...value, [note.id]: selected ? current.filter(item => item !== tag.name) : [...current, tag.name] }; })} style={{ color: selected ? tag.color : "rgba(255,255,255,.5)", borderColor: selected ? `${tag.color}90` : "rgba(255,255,255,.12)", background: selected ? `${tag.color}18` : "transparent" }} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] transition"><Icon aria-hidden="true" className="h-3.5 w-3.5"/>{tag.name}</button>; })}</div><div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => setEditingNotes(value => ({ ...value, [note.id]: false }))} className="text-xs text-white/45">Cancel</button><button type="button" disabled={busy || !(editDrafts[note.id] ?? note.comment).trim()} onClick={async () => { const selectedCategories = editCategoryDrafts[note.id] ?? categoriesFor(note); const result = await action({ action: "feedback-edit", feedbackId: note.id, comment: editDrafts[note.id] ?? note.comment, categories: selectedCategories }); if (result) { setEditingNotes(value => ({ ...value, [note.id]: false })); setEditCategoryDrafts(value => { const next = { ...value }; delete next[note.id]; return next; }); } }} className="rounded-md bg-[#FD52AF] px-3 py-1.5 text-xs font-bold text-black">Save edit</button></div></div> : <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/85">{note.comment}{note.edited_at && <span className="ml-2 text-[10px] text-white/30">edited</span>}</p>}
                  <div className="mt-3 space-y-2 border-l border-white/10 pl-3">{(note.collab_feedback_replies || []).map(reply => <p key={reply.id} className="text-xs leading-5 text-white/55"><b className="text-white/75">{reply.author_name}</b><span className="text-white/25"> · </span>{reply.comment}</p>)}</div>
                  <div className="mt-3 flex items-center gap-2">{note.status !== "resolved" && <button type="button" aria-label="Resolve comment" title="Resolve" onClick={() => void action({ action: "feedback-status", feedbackId: note.id, status: "resolved" })} className="grid h-7 w-7 place-items-center rounded-full border border-emerald-300/40 text-emerald-300 hover:bg-emerald-300/10">✓</button>}{note.status === "resolved" && <button type="button" onClick={() => void action({ action: "feedback-status", feedbackId: note.id, status: "open" })} className="text-[11px] text-white/60 hover:text-pink-200">Reopen</button>}{note.author_role === (admin ? "admin" : "collaborator") && !note.deleted_at && <><button type="button" onClick={() => { setEditDrafts(value => ({ ...value, [note.id]: note.comment })); setEditCategoryDrafts(value => ({ ...value, [note.id]: categoriesFor(note) })); setEditingNotes(value => ({ ...value, [note.id]: true })); }} className="text-[11px] text-white/55 hover:text-white">Edit</button><button type="button" onClick={() => void action({ action: "feedback-delete", feedbackId: note.id })} className="text-[11px] text-white/55 hover:text-pink-200">Remove</button></>}</div>
                  {!note.deleted_at && <div className="mt-3 flex gap-2"><input value={replyDrafts[note.id] || ""} onChange={event => setReplyDrafts(value => ({ ...value, [note.id]: event.target.value }))} placeholder="Reply in this thread…" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-xs text-white placeholder:text-white/30 focus:border-[#FD52AF]/40 focus:outline-none"/><button type="button" disabled={busy || !replyDrafts[note.id]?.trim()} onClick={async () => { const result = await action({ action: "reply", feedbackId: note.id, comment: replyDrafts[note.id] }); if (result) setReplyDrafts(value => ({ ...value, [note.id]: "" })); }} className="rounded-lg border border-white/10 px-3 text-xs text-white/65 disabled:opacity-35">Reply</button></div>}
                </article>;
              })}
              {!threadNotes.length && <div className="py-6 text-center text-sm text-white/60">No comments yet.</div>}
            </div>
          </aside>
        </div>
        {admin && <section className={`${classes.panel} mt-4 p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-sm font-semibold">Ready for collaborator feedback?</h2><p className="mt-1 text-xs text-white/50">Email the collaborator a direct link to this workspace.</p></div>
            <button type="button" disabled={busy || !currentDemo || !data?.workspace?.collaborator_email} onClick={() => void action({ action: "submit-for-feedback" })} className="rounded-lg bg-[#FD52AF] px-5 py-3 text-sm font-bold text-black disabled:opacity-40">Submit for feedback</button>
          </div>
          {!data?.workspace?.collaborator_email && <p className="mt-2 text-xs text-amber-200/70">Add an email address to the collaboration request before sending.</p>}
          {workspaceLink && <div className="mt-4 flex flex-col gap-2 sm:flex-row"><input aria-label="Collaborator workspace link" readOnly value={workspaceLink} onFocus={event => event.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-xs text-white/75"/><button type="button" onClick={() => void navigator.clipboard.writeText(workspaceLink)} className={classes.button}>Copy workspace link</button></div>}
        </section>}
      </>}
    </div>

    {uploadOpen && <div className="fixed inset-0 z-[200] grid place-items-center bg-black/75 p-3 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setUploadOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="studio-upload-title" className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#111116] p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#FD52AF]">Studio files</p><h2 id="studio-upload-title" className="mt-1 text-xl font-bold">{uploadKind === "demo" ? "New demo version" : uploadKind === "file" ? "Share a supporting file" : "Upload"}</h2></div><button type="button" disabled={busy} aria-label="Close upload" onClick={() => setUploadOpen(false)} className="text-xl text-white/45">×</button></div>
      {!uploadKind ? <div className="mt-5 grid gap-3 sm:grid-cols-2"><button type="button" disabled={!admin} onClick={() => setUploadKind("demo")} className={`${classes.panel} p-5 text-left transition hover:border-[#FD52AF]/40 disabled:opacity-40`}><span className="text-2xl text-[#FD52AF]">♫</span><b className="mt-3 block text-sm">New Demo Version</b><span className="mt-1 block text-xs text-white/45">Publish a new revision for collaborators to hear.</span></button><button type="button" onClick={() => setUploadKind("file")} className={`${classes.panel} p-5 text-left transition hover:border-[#FD52AF]/40`}><span className="text-2xl text-cyan-200">＋</span><b className="mt-3 block text-sm">Supporting File</b><span className="mt-1 block text-xs text-white/45">Share vocals, stems, lyrics, instrumentals or references.</span></button></div> : <>
      <button type="button" onClick={() => { setUploadKind(null); setUploadFile(null); }} className="mt-4 text-xs text-white/45 hover:text-white">← Upload options</button>
      <label onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const file = event.dataTransfer.files?.[0]; if (file) setUploadFile(file); }} className="mt-4 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-white/[.02] px-4 text-center hover:border-[#FD52AF]/50"><input ref={fileRef} type="file" accept={uploadKind === "demo" ? ".mp3,.wav,.m4a,audio/*" : undefined} onChange={event => setUploadFile(event.target.files?.[0] || null)} className="sr-only"/><span className="text-sm font-medium">{uploadFile ? uploadFile.name : "Choose a file or drag it here"}</span><span className="mt-1 text-xs text-white/40">{uploadFile ? formatBytes(uploadFile.size) : "Up to 150 MB"}</span></label>
      {uploadKind === "demo" ? <><label className="mt-4 block text-xs text-white/45">Version notes (optional)<textarea value={uploadNotes} onChange={event => setUploadNotes(event.target.value)} placeholder="Updated the intro and adjusted the mix…" rows={2} maxLength={280} className="mt-1 w-full rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-sm text-white placeholder:text-white/30"/></label><div className="mt-3"><p className="text-xs text-white/45">This upload will be <b className="text-white">Version {(data?.demos?.[0]?.version || 0) + 1}</b></p></div><div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" disabled={busy || !uploadFile} onClick={() => { if (uploadFile) void uploadDemo(uploadFile, false); }} className={classes.button}>Save as Draft</button><button type="button" disabled={busy || !uploadFile || !selectedRequests.length} onClick={() => { if (uploadFile) void uploadDemo(uploadFile, true); }} className="rounded-lg bg-[#FD52AF] px-4 py-2 text-sm font-bold text-black disabled:opacity-40">Upload</button></div></> : <><label className="mt-4 block text-xs text-white/45">Description (optional)<input value={fileDescription} onChange={event => setFileDescription(event.target.value)} placeholder="Lead vocal take, lyric sheet…" maxLength={1000} className="mt-1 w-full rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-sm text-white placeholder:text-white/30"/></label><div className="mt-5 flex justify-end"><button type="button" disabled={busy || !uploadFile} onClick={() => { if (uploadFile) void uploadSharedFile(uploadFile); }} className="rounded-lg bg-[#FD52AF] px-4 py-2 text-sm font-bold text-black disabled:opacity-40">Upload</button></div></>}
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-300/20 bg-red-300/[.06] p-3 text-sm text-red-100">{error}</p>}{uploadProgress > 0 && <div className="mt-4 h-1 overflow-hidden rounded bg-white/10"><div className="h-full rounded bg-[#FD52AF] transition-[width] duration-300" style={{ width: `${uploadProgress}%` }}/></div>}{busy && <p role="status" className="mt-2 text-center text-xs text-white/45">{uploadStage}</p>}</>}
    </section></div>}

    {sharedFilesOpen && <div className="fixed inset-0 z-[190] bg-black/55" onMouseDown={event => { if (event.target === event.currentTarget) setSharedFilesOpen(false); }}><aside role="dialog" aria-modal="true" aria-labelledby="shared-files-title" className="absolute inset-y-0 right-0 flex w-full max-w-lg flex-col border-l border-white/10 bg-[#101014] shadow-2xl"><div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#FD52AF]">Collaboration assets</p><h2 id="shared-files-title" className="mt-1 text-lg font-bold">Files</h2></div><button type="button" aria-label="Close shared files" onClick={() => setSharedFilesOpen(false)} className="text-xl text-white/45">×</button></div><div className="flex-1 overflow-y-auto px-5">{(data?.shared_files || []).map((file: any) => <article key={file.id} className="border-b border-white/[.08] py-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-all text-sm font-semibold">{file.original_filename}</p><p className="mt-1 text-[11px] text-white/40">{formatBytes(Number(file.file_size))} · {file.uploaded_by} · {date(file.created_at)}</p>{file.description && <p className="mt-2 text-xs text-white/60">{file.description}</p>}</div>{file.file_url && !file.mime_type?.startsWith("audio/") && <a href={file.file_url} download={file.original_filename} className="shrink-0 text-xs text-pink-300">Download</a>}</div>{file.mime_type?.startsWith("audio/") && file.file_url && <audio controls preload="none" src={file.file_url} className="mt-3 h-9 w-full"/>}</article>)}{!(data?.shared_files || []).length && <div className="grid min-h-56 place-items-center text-sm text-white/40">No shared files yet.</div>}</div><div className="border-t border-white/10 p-4"><button type="button" onClick={() => { setSharedFilesOpen(false); setUploadKind("file"); setUploadOpen(true); }} className="w-full rounded-lg bg-[#FD52AF] px-4 py-2.5 text-sm font-bold text-black">＋ Share a file</button></div></aside></div>}

    {agreementOpen && <div className="fixed inset-0 z-[210] grid place-items-center bg-black/70 p-3" onMouseDown={event => { if (event.target === event.currentTarget) setAgreementOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="agreement-title" className="max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/10 bg-[#111116] p-5 shadow-2xl"><div className="flex justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#FD52AF]">Collaboration details</p><h2 id="agreement-title" className="mt-1 text-xl font-bold">Agreement</h2></div><button type="button" aria-label="Close agreement" onClick={() => setAgreementOpen(false)} className="text-xl text-white/45">×</button></div>{agreement ? <><p className="mt-4 text-sm text-white/65">Status: {titleCase(agreement.status)}{agreement.version ? ` · Version ${agreement.version}` : ""}</p>{agreement.signed_agreement_url && <a target="_blank" rel="noreferrer" href={agreement.signed_agreement_url} className="mt-4 inline-block text-sm font-semibold text-pink-300">View signed agreement ↗</a>}<div className="mt-4 space-y-2 text-sm text-white/60">{agreement.terms?.flat_fee !== undefined && <p>Fee: {agreement.terms.flat_fee_currency || "USD"} {agreement.terms.flat_fee}</p>}{agreement.terms?.master_royalty !== undefined && <p>Recording royalty: {agreement.terms.master_royalty}%</p>}{agreement.terms?.songwriting_status && <p>Songwriting: {titleCase(agreement.terms.songwriting_status)}</p>}{agreement.terms?.delivery_deadline && <p>Recording deadline: {date(agreement.terms.delivery_deadline)}</p>}</div></> : <p className="mt-5 text-sm text-white/40">Loading agreement…</p>}</section></div>}
  </main>;
}
