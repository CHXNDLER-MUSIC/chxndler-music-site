"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Clapperboard, Cloud, Lightbulb, Rocket } from "lucide-react";
import SongPractice from "@/components/admin/SongPractice";
import SongContent from "@/components/admin/SongContent";
import OutreachWorkspace from "@/components/admin/OutreachWorkspace";
import SongWorkspaceOverview from "@/components/admin/SongWorkspaceOverview";
import MusicVideoWorkspace from "@/components/admin/MusicVideoWorkspace";
import { type PostReleaseKey, type PostReleaseState } from "@/components/admin/PostReleaseIconRow";
import { songProductionLabel } from "@/lib/songWorkflow";

type SongProfile = {
  id: string; title: string; slug: string; is_released: boolean; release_date: string | null;
  spotify_url: string | null; apple_music_url: string | null; youtube_music_video_url: string | null;
  karaoke_url: string | null; sky_video_url: string | null; production_stages: Record<string, boolean> | null;
  production_tracking_started: boolean; production_progress_verified: boolean; audio_status: string | null;
  workflow_stage: string | null; ready_for_collab: boolean; collab_interests: string[];
  collaboration_description: string; practice_notes: string; next_action: string | null;
  category: string; submit_hub: string; genre: string; sub_genre: string; sub_genre_2: string;
  lyrics: string; bpm: number | null; musical_key: string; capo_fret: number | null; chord_shape: string;
  metadata_provenance?: Record<string, string>;
};
type MusicVideoProject = {
  id: string; status: string; visibility: string; public_concept: string; workspace: Record<string, unknown>;
  next_action: string; assigned_videographer: Record<string, unknown>;
};
type Profile = {
  song: SongProfile; postRelease: PostReleaseState; meaning: string; lyricUrl: string; coverUrl: string;
  musicVideo: MusicVideoProject | null;
  requests: Array<{ id: string; status: string; submitted_at: string; contribution_type: string; artist_name: string; message: string | null }>;
};
type Tab = "Overview" | "Practice" | "Content" | "Outreach";

const links: Array<[string, keyof SongProfile]> = [
  ["Spotify", "spotify_url"], ["Apple Music", "apple_music_url"],
  ["Music video", "youtube_music_video_url"], ["Sky video", "sky_video_url"], ["Karaoke", "karaoke_url"],
];
const baseTabs: Tab[] = ["Overview", "Practice", "Content", "Outreach"];
const postReleaseStage: Record<PostReleaseKey, string> = {
  spotifyCanvas: "spotify_canvas", sky: "sky", chxndlerCard: "chxndler_card", musicVideo: "music_video_released",
  contentReleased: "content_released", playlistPitched: "playlist_pitch", syncPlacement: "sync_placement",
};
function musicVideoStages(project: MusicVideoProject) {
  const workspace = project.workspace || {};
  const creative = (workspace.creative || {}) as Record<string, any>;
  const concepts = Array.isArray(creative.concepts) ? creative.concepts : [];
  const concept = concepts.find((item: Record<string, any>) => item.id === creative.selectedConceptId) || concepts.find((item: Record<string, any>) => !item.archived) || concepts[0];
  const readiness = (workspace.readiness || {}) as Record<string, string>;
  const release = (workspace.release || {}) as Record<string, any>;
  const creativeComplete = Boolean(concept && (concept.developmentStatus === "developed" || concept.synopsis?.trim() || concept.story?.trim()));
  const productionComplete = (Object.keys(readiness).length > 0 && Object.values(readiness).every(value => value === "ready")) || ["filming", "editing", "delivered", "complete"].includes(project.status);
  const releaseComplete = release.publicationConfirmed === true || release.publicationStatus === "Published";
  return [
    { label: "Creative", Icon: Lightbulb, complete: creativeComplete },
    { label: "Production", Icon: Clapperboard, complete: productionComplete },
    { label: "Release", Icon: Rocket, complete: releaseComplete },
  ];
}

export default function SongWorkspace({ id, embedded = false, onBack }: { id: string; embedded?: boolean; onBack?: () => void }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [lyrics, setLyrics] = useState("");
  const [meaning, setMeaning] = useState("");
  const [linkValues, setLinkValues] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<Tab>("Overview");
  const [showMusicVideoProject, setShowMusicVideoProject] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [workspaceProgress, setWorkspaceProgress] = useState({ production: 0, productionTotal: 4, assets: 0, assetsTotal: 6, nextAsset: null as string | null });
  const updateWorkspaceProgress = useCallback((progress: { production: number; productionTotal: number; assets: number; assetsTotal: number; nextAsset: string | null }) => {
    setWorkspaceProgress(current => current.production === progress.production && current.productionTotal === progress.productionTotal && current.assets === progress.assets && current.assetsTotal === progress.assetsTotal && current.nextAsset === progress.nextAsset ? current : progress);
  }, []);
  const [editingReleaseDate, setEditingReleaseDate] = useState(false);
  const [releaseDateDraft, setReleaseDateDraft] = useState("");
  const [catalogReleaseDate, setCatalogReleaseDate] = useState("");
  const [savingReleaseDate, setSavingReleaseDate] = useState(false);

  async function load(): Promise<Profile | null> {
    setLoading(true); setProfile(null); setError("");
    const response = await fetch(`/api/admin/song-profile?id=${id}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to load song workspace."); setLoading(false); return null; }
    setProfile(data);
    setMeaning(data.meaning || "");
    setCatalogReleaseDate(data.song.release_date || "");
    setLinkValues(Object.fromEntries(links.map(([label, key]) => [key, data.song[key] || ""])));
    setLoading(false);
    try {
      const lyricsResponse = await fetch(data.lyricUrl, { cache: "no-store" });
      const lyricsData = await lyricsResponse.json();
      setLyrics(data.song.lyrics || (lyricsResponse.ok ? lyricsData.content || "" : ""));
    } catch {
      setLyrics(data.song.lyrics || "");
    }
    return data as Profile;
  }

  useEffect(() => {
    void load().then(data => {
      if (!data) return;
      const requested = (new URLSearchParams(window.location.search).get("tab") || "").replaceAll("-", " ").toLowerCase();
      const legacyMusicVideoTab = requested === "music video";
      setTab(legacyMusicVideoTab ? "Content" : baseTabs.find(item => item.toLowerCase() === requested) || "Overview");
      setShowMusicVideoProject(legacyMusicVideoTab && !!data.musicVideo);
    });
  // The song id identifies the workspace loaded above.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function selectTab(next: Tab) {
    setTab(next);
    if (next !== "Content") setShowMusicVideoProject(false);
    if (!embedded) {
      const params = new URLSearchParams(window.location.search);
      params.set("tab", next.toLowerCase().replace(" ", "-"));
      window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    }
  }

  async function saveCatalog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaved(false); setError("");
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = { songId: id };
    for (const key of ["meaning", "category", "genre", "sub_genre", "sub_genre_2", "musical_key"]) body[key] = String(form.get(key) || "");
    body.bpm = String(form.get("bpm") || "") ? Number(form.get("bpm")) : null;
    body.release_date = String(form.get("release_date") || "") || null;
    const response = await fetch("/api/admin/song-profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) { setError(result.error || "Unable to save song details."); return; }
    setProfile(current => current ? { ...current, song: { ...current.song, ...body, metadata_provenance: Object.fromEntries(Object.entries(current.song.metadata_provenance || {}).filter(([key]) => !(key in body))) } as SongProfile, meaning: String(body.meaning || "") } : current);
    setCatalogReleaseDate(String(body.release_date || ""));
    setMeaning(String(body.meaning || "")); setSaved(true);
  }

  async function saveReleaseDate() {
    setSavingReleaseDate(true); setError("");
    try {
      const response = await fetch("/api/admin/song-profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: id, release_date: releaseDateDraft || null }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save release date.");
      setProfile(current => current ? { ...current, song: { ...current.song, release_date: releaseDateDraft || null, metadata_provenance: Object.fromEntries(Object.entries(current.song.metadata_provenance || {}).filter(([key]) => key !== "release_date")) } } : current);
      setCatalogReleaseDate(releaseDateDraft);
      setEditingReleaseDate(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save release date.");
    } finally {
      setSavingReleaseDate(false);
    }
  }

  async function savePracticeSetup(values: { bpm: number | null; musical_key: string; capo_fret: number | null; chord_shape: string }) {
    const response = await fetch("/api/admin/song-profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: id, ...values }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to save song setup."); return false; }
    setProfile(current => current ? { ...current, song: { ...current.song, ...values } } : current);
    return true;
  }

  async function savePracticeLyrics(value: string) {
    const response = await fetch("/api/admin/song-profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: id, lyrics: value }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to save lyrics."); return false; }
    setLyrics(value);
    setProfile(current => current ? { ...current, song: { ...current.song, lyrics: value } } : current);
    return true;
  }

  async function savePracticeNotes(value: string) {
    const response = await fetch("/api/admin/song-profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: id, practice_notes: value }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to save performance notes."); return false; }
    setProfile(current => current ? { ...current, song: { ...current.song, practice_notes: value } } : current);
    return true;
  }

  async function toggleOtherRelease(key: "contentReleased" | "playlistPitched" | "syncPlacement", complete: boolean) {
    const stage = postReleaseStage[key];
    const response = await fetch("/api/admin/song-tracker", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: id, stage, complete }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to update release tracking."); return; }
    setProfile(current => current ? { ...current, song: { ...current.song, production_stages: data.song?.production_stages || { ...(current.song.production_stages || {}), [stage]: complete } }, postRelease: { ...current.postRelease, [key]: complete } } : current);
    setError("");
  }

  async function saveLinks() {
    const response = await fetch("/api/admin/song-profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: id, links: linkValues }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to save streaming links."); return; }
    setProfile(current => current ? { ...current, song: { ...current.song, ...linkValues } as SongProfile } : current);
    setSaved(true);
  }

  async function createVideo(destination: Tab = "Content") {
    setBusy(true); setError("");
    const response = await fetch("/api/music-video-projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: id }) });
    const data = await response.json(); setBusy(false);
    if (!response.ok || !data.id) { setError(data.error || "Unable to create the video workspace."); return; }
    await load();
    setShowMusicVideoProject(true);
    selectTab(destination);
  }

  function openMusicVideoProject() {
    setShowMusicVideoProject(true);
    selectTab("Content");
  }

  if (loading) return <main style={{ background: "#0b0b0f" }} className={`admin-dashboard flex ${embedded ? "min-h-full" : "min-h-screen"} items-center justify-center !bg-[#0b0b0f] p-6 text-sm text-white/55`}><span className="inline-flex items-center gap-3"><span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/15 border-t-[#EF43A3]"/>Loading song workspace…</span></main>;
  if (!profile) return <main className={`${embedded ? "min-h-full" : "min-h-screen"} bg-[#0b0b0f] p-6 text-sm text-rose-200`}>{error || "Song unavailable."}</main>;

  const song = profile.song;
  const tabs: Tab[] = baseTabs;

  return <main style={{ background: "#0b0b0f", minWidth: embedded ? 0 : "100vw", width: embedded ? "100%" : undefined }} className={`admin-dashboard relative isolate ${embedded ? "min-h-full" : "min-h-screen"} !bg-[#0b0b0f] p-4 text-white sm:p-6`}>
    <div className="relative z-10 mx-auto max-w-6xl">
      {embedded && onBack ? <button type="button" onClick={onBack} className="mb-4 inline-flex min-h-10 items-center rounded-lg border border-white/10 px-3.5 text-sm font-semibold text-white/65 transition hover:border-[#EF43A3]/40 hover:text-white">← Back to Songs</button> : !embedded && <Link href="/admin?view=songs" className="mb-4 inline-flex min-h-10 items-center rounded-lg border border-white/10 px-3.5 text-sm font-semibold text-white/65 transition hover:border-[#EF43A3]/40 hover:text-white">← Back to Songs</Link>}

      <header className="mb-5 flex flex-wrap items-center gap-4 sm:gap-5">
        <img src={profile.coverUrl} alt={`${song.title} artwork`} className="h-20 w-20 shrink-0 rounded-xl border border-white/10 object-cover shadow-[0_10px_32px_rgba(0,0,0,.3)] sm:h-24 sm:w-24" />
        <div className="min-w-0 flex-1"><p className="text-[.62rem] font-bold uppercase tracking-[.18em] text-[#EF43A3]">Song workspace</p><h1 className="mt-1 break-words text-2xl font-black tracking-tight sm:text-3xl">{song.title}</h1><div className="mt-3 flex flex-wrap gap-2.5"><span className={`inline-flex flex-col rounded-lg border px-3 py-2 ${song.is_released ? "border-[#34D399]/30 bg-[#34D399]/[.08]" : "border-[#FF4FA3]/30 bg-[#FF4FA3]/[.08]"}`}><span className={`text-[.58rem] font-extrabold uppercase tracking-[.14em] ${song.is_released ? "text-[#6EE7B7]" : "text-[#FF80B8]"}`}>Release status</span><strong className={`mt-0.5 text-sm font-extrabold ${song.is_released ? "text-[#34D399]" : "text-[#FF4FA3]"}`}>{song.is_released ? "Released" : "Unreleased"}</strong></span><span className="inline-flex flex-col rounded-lg border border-[#C084FC]/30 bg-[#C084FC]/[.08] px-3 py-2"><span className="text-[.58rem] font-extrabold uppercase tracking-[.14em] text-[#D8B4FE]">Stage</span><strong className="mt-0.5 text-sm font-extrabold text-[#C084FC]"><Lightbulb aria-hidden="true" className="mr-1 inline h-4 w-4"/>{songProductionLabel(song)}</strong></span><span className="inline-flex flex-col rounded-lg border border-[#22D3EE]/30 bg-[#22D3EE]/[.08] px-3 py-2"><span className="text-[.58rem] font-extrabold uppercase tracking-[.14em] text-[#67E8F9]">Release Assets</span><strong className="mt-0.5 text-sm font-extrabold text-[#22D3EE]">{workspaceProgress.nextAsset === "Sky" ? <Cloud aria-hidden="true" className="mr-1 inline h-4 w-4"/> : <Clapperboard aria-hidden="true" className="mr-1 inline h-4 w-4"/>}<Link href={`/admin/songs/${song.id}?tab=content`} className="hover:underline">{workspaceProgress.nextAsset || "Open content"}</Link></strong></span><span className="inline-flex flex-col rounded-lg border border-[#FACC15]/30 bg-[#FACC15]/[.08] px-3 py-2"><span className="text-[.58rem] font-extrabold uppercase tracking-[.14em] text-[#FDE047]">Release date</span>{editingReleaseDate ? <span className="mt-1 inline-flex items-center gap-1"><input autoFocus aria-label="Release date" type="date" value={releaseDateDraft} onChange={event => setReleaseDateDraft(event.target.value)} className="w-32 rounded border border-white/15 bg-[#111116] px-1 py-1 text-xs text-white focus:border-[#FACC15]/60 focus:outline-none"/><button type="button" disabled={savingReleaseDate} onClick={() => void saveReleaseDate()} className="rounded bg-[#FACC15] px-2 py-1 text-xs font-semibold text-black disabled:opacity-50">{savingReleaseDate ? "Saving…" : "Save"}</button><button type="button" disabled={savingReleaseDate} onClick={() => setEditingReleaseDate(false)} className="px-1 py-1 text-xs text-white/50 hover:text-white">Cancel</button></span> : <strong className="mt-0.5 text-sm font-extrabold text-[#FACC15]"><button type="button" title="Edit release date" onClick={() => { setReleaseDateDraft(song.release_date || ""); setEditingReleaseDate(true); }} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FACC15]">{song.release_date || "Set date"}</button></strong>}</span></div></div>
      </header>

      <nav aria-label="Song workspace" className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-white/[.07] bg-[#111116] p-1">{tabs.map(item => <button key={item} type="button" onClick={() => selectTab(item)} aria-current={tab === item ? "page" : undefined} className={`shrink-0 rounded-lg px-3.5 py-2.5 text-xs font-semibold uppercase transition sm:flex-1 sm:text-sm ${tab === item ? "bg-[#EF43A3]/12 text-white shadow-[inset_0_0_0_1px_rgba(239,67,163,.28)]" : "text-white/45 hover:bg-white/[.04] hover:text-white/80"}`}>{item}</button>)}</nav>
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-300/20 bg-red-300/[.06] px-3 py-2.5 text-sm text-red-200">{error}</p>}

      {tab === "Overview" && <div className="space-y-4">
        <SongWorkspaceOverview song={song} otherReleaseStatus={{ contentReleased: profile.postRelease.contentReleased, playlistPitched: profile.postRelease.playlistPitched, syncPlacement: profile.postRelease.syncPlacement }} onToggleOtherRelease={(key, complete) => void toggleOtherRelease(key, complete)} onOpen={selectTab} onProgress={updateWorkspaceProgress} />

        <section className="rounded-xl border border-white/[.08] bg-[#111116] p-4 sm:p-5" aria-labelledby="song-music-video">
          <div className="flex flex-wrap items-start gap-3"><div className="mr-auto"><h2 id="song-music-video" className="text-sm font-bold uppercase tracking-[.08em]">MUSIC VIDEO</h2><p className={`mt-1 text-xs ${profile.postRelease.musicVideo ? "text-emerald-300" : "text-white/45"}`}>{profile.postRelease.musicVideo ? "Completed" : profile.musicVideo ? "Project in progress" : "No project started."}</p></div>{profile.musicVideo && <button type="button" onClick={openMusicVideoProject} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/70 transition hover:border-[#EF43A3]/40 hover:text-white">Open Project</button>}</div>
          {profile.musicVideo && <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/[.07] bg-black/15 p-3">{musicVideoStages(profile.musicVideo).map(({ label, Icon, complete }) => <div key={label} className={`flex flex-col items-center gap-1.5 rounded-lg px-2 py-2 text-center ${complete ? "text-emerald-300" : "text-rose-300"}`}><span className="flex items-center gap-1.5"><Icon size={20}/>{complete ? <CheckCircle2 size={15} aria-label="Complete"/> : <Circle size={15} aria-label="Incomplete"/>}</span><span className="text-xs font-bold">{label}</span></div>)}</div>}
        </section>

        <details className="rounded-xl border border-white/[.08] bg-[#111116]">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 text-sm font-semibold text-white/75 marker:hidden sm:px-5"><span className="mr-auto">Song Details</span><span className="text-[.65rem] font-normal text-white/35">Metadata, release links &amp; promotion</span><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="m5 7.5 5 5 5-5"/></svg></summary>
          <div className="space-y-5 border-t border-white/[.07] px-4 py-4 sm:px-5">
            <form onSubmit={saveCatalog} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {([ ["Meaning", "meaning", meaning], ["Category", "category", song.category], ["Genre", "genre", song.genre], ["Sub-genre", "sub_genre", song.sub_genre], ["Sub-genre 2", "sub_genre_2", song.sub_genre_2] ] as const).map(([label, name, value]) => <label key={name} className="text-xs font-medium text-white/45">{label}{name === "meaning" ? <textarea name={name} defaultValue={value || ""} rows={4} className="mt-1.5 w-full resize-y rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-[#EF43A3]/45" /> : <input name={name} defaultValue={value || ""} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-[#EF43A3]/45" />}</label>)}
              <label className="text-xs font-medium text-white/45">BPM<input name="bpm" type="number" min="1" max="400" defaultValue={song.bpm ?? ""} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-[#EF43A3]/45" /></label>
              <label className="text-xs font-medium text-white/45">Release date<input name="release_date" type="date" value={catalogReleaseDate} onChange={event => setCatalogReleaseDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-[#EF43A3]/45" /></label>
              <button type="submit" className="self-end justify-self-start rounded-lg bg-[#EF43A3] px-4 py-2.5 text-xs font-bold text-[#170d14] transition hover:brightness-110">Save song details</button>{saved && <span role="status" className="self-center text-xs text-emerald-300">Saved</span>}
            </form>

            <div className="border-t border-white/[.07] pt-4"><p className="mb-3 text-xs font-semibold text-white/65">Streaming &amp; associated links</p><div className="grid gap-3 sm:grid-cols-2">{links.map(([label, key]) => <label key={key} className="text-xs font-medium text-white/45">{label}<input type="url" value={linkValues[key] || ""} onChange={event => setLinkValues(current => ({ ...current, [key]: event.target.value }))} placeholder="https://" className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-[#EF43A3]/45" /></label>)}</div><button type="button" onClick={() => void saveLinks()} className="mt-3 rounded-lg border border-white/10 px-3.5 py-2 text-xs font-semibold text-white/65 transition hover:border-[#EF43A3]/40 hover:text-white">Save links</button></div>

          </div>
        </details>
      </div>}

      {tab === "Practice" && <SongPractice songId={song.id} title={song.title} slug={song.slug} bpm={song.bpm} musicalKey={song.musical_key || ""} capoFret={song.capo_fret} chordShape={song.chord_shape || ""} initialLyrics={song.lyrics || lyrics} initialNotes={song.practice_notes || ""} onSaveSetup={savePracticeSetup} onSaveLyrics={savePracticeLyrics} onSaveNotes={savePracticeNotes} />}
      {tab === "Content" && showMusicVideoProject && profile.musicVideo ? <div><button type="button" onClick={() => setShowMusicVideoProject(false)} className="mb-3 rounded-lg border border-white/10 px-3.5 py-2 text-xs font-semibold text-white/65 transition hover:border-[#EF43A3]/40 hover:text-white">← Back to Content</button><MusicVideoWorkspace id={profile.musicVideo.id} embedded /></div> : tab === "Content" && <SongContent songId={song.id} songTitle={song.title} artworkUrl={profile.coverUrl} musicVideo={profile.musicVideo} musicVideoComplete={profile.postRelease.musicVideo} onCreateMusicVideo={() => void createVideo("Content")} onOpenMusicVideo={openMusicVideoProject} />}
      {tab === "Outreach" && <OutreachWorkspace initialSection="pitches" initialSongId={song.id} />}
      {busy && <p role="status" className="mt-3 text-xs text-white/40">Saving…</p>}
    </div>
  </main>;
}
