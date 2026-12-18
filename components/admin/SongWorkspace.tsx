"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Circle, Clapperboard, Lightbulb, Rocket } from "lucide-react";
import SongPractice from "@/components/admin/SongPractice";
import SongContent from "@/components/admin/SongContent";
import OutreachWorkspace from "@/components/admin/OutreachWorkspace";
import SongWorkspaceOverview from "@/components/admin/SongWorkspaceOverview";
import MusicVideoWorkspace from "@/components/admin/MusicVideoWorkspace";
import type { CardCopyTask, ChxndlerCard } from "@/lib/chxndlerCard";
import SongCoverArt from "@/components/admin/SongCoverArt";
import SongDetailsEditor from "@/components/admin/SongDetailsEditor";
import { songSectionFrom, type SongSection } from "@/lib/songTaskLink";
import { type PostReleaseKey, type PostReleaseState } from "@/components/admin/PostReleaseIconRow";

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
  song: SongProfile; postRelease: PostReleaseState; meaning: string; lyricUrl: string; coverUrl: string; card: ChxndlerCard | null; copyTask: CardCopyTask | null; element: string;
  recordingDetails: Array<{ recording_key: string; song_details: Record<string, any>; profile?: Record<string, any>; subgenres?: string[]; similar_artists?: string[]; moods?: string[]; lyrical_themes?: string[]; production_style?: string | null; energy_level?: string | null; vocal_characteristics?: string[]; listening_occasions?: string[] }>;
  compositionDetails: Record<string, any>;
  musicVideo: MusicVideoProject | null;
  requests: Array<{ id: string; status: string; submitted_at: string; contribution_type: string; artist_name: string; message: string | null; agreement_status?: string; agreement_terms?: Record<string, any> }>;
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
  const [performanceSource, setPerformanceSource] = useState({ oneLiner: "", intro: "" });
  const [tab, setTab] = useState<Tab>("Overview");
  const [focusSection, setFocusSection] = useState<SongSection | null>(null);
  const [showMusicVideoProject, setShowMusicVideoProject] = useState(false);
  const [musicVideoExpanded, setMusicVideoExpanded] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [workspaceProgress, setWorkspaceProgress] = useState({ production: 0, productionTotal: 4, assets: 0, assetsTotal: 6, nextAsset: null as string | null });
  const updateWorkspaceProgress = useCallback((progress: { production: number; productionTotal: number; assets: number; assetsTotal: number; nextAsset: string | null }) => {
    setWorkspaceProgress(current => current.production === progress.production && current.productionTotal === progress.productionTotal && current.assets === progress.assets && current.assetsTotal === progress.assetsTotal && current.nextAsset === progress.nextAsset ? current : progress);
  }, []);

  async function load(): Promise<Profile | null> {
    setLoading(true); setProfile(null); setError("");
    const response = await fetch(`/api/admin/song-profile?id=${id}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to load song workspace."); setLoading(false); return null; }
    setProfile(data);
    setLoading(false);
    const [lyricsResult, introResult] = await Promise.allSettled([
      fetch(data.lyricUrl, { cache: "no-store" }).then(async response => ({ response, data: await response.json() })),
      fetch("/api/admin/song-intros", { cache: "no-store" }).then(async response => ({ response, data: await response.json() })),
    ]);
    if (lyricsResult.status === "fulfilled") setLyrics(data.song.lyrics || (lyricsResult.value.response.ok ? lyricsResult.value.data.content || "" : ""));
    else setLyrics(data.song.lyrics || "");
    if (introResult.status === "fulfilled" && introResult.value.response.ok) {
      const row = (introResult.value.data.rows || []).find((item: { id?: string; slug?: string }) => item.id === data.song.id || item.slug === data.song.slug);
      setPerformanceSource({ oneLiner: row?.live_one_liner || "", intro: row?.live_intro || "" });
    } else setPerformanceSource({ oneLiner: "", intro: "" });
    return data as Profile;
  }

  useEffect(() => {
    void load().then(data => {
      if (!data) return;
      const params = new URLSearchParams(window.location.search);
      setFocusSection(songSectionFrom(params.get("section")));
      const requested = (params.get("tab") || "").replaceAll("-", " ").toLowerCase();
      const legacyMusicVideoTab = requested === "music video";
      setTab(legacyMusicVideoTab ? "Content" : requested === "details" ? "Practice" : baseTabs.find(item => item.toLowerCase() === requested) || "Overview");
      setShowMusicVideoProject(legacyMusicVideoTab && !!data.musicVideo);
    });
  // The song id identifies the workspace loaded above.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Scroll to the part of the workspace a task linked to, and outline it briefly.
  useEffect(() => {
    if (loading || !focusSection) return;
    let timer = 0;
    const frame = window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`[data-song-section="${focusSection}"]`);
      if (!target) return;
      target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      target.dataset.linked = "true";
      timer = window.setTimeout(() => { delete target.dataset.linked; }, 2400);
    });
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [loading, focusSection, tab]);

  function selectTab(next: Tab) {
    setTab(next);
    setFocusSection(null);
    if (next !== "Content") setShowMusicVideoProject(false);
    if (!embedded) {
      const params = new URLSearchParams(window.location.search);
      params.set("tab", next.toLowerCase().replace(" ", "-"));
      params.delete("section");
      window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    }
  }

  async function savePracticeSetup(values: { bpm: number | null; musical_key: string; capo_fret: number | null; chord_shape: string }) {
    const primary = profile?.recordingDetails.find(row => row.recording_key === "primary");
    const currentDetails = primary?.song_details || {};
    const response = await fetch("/api/admin/song-profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: id, ...values, recordingKey: "primary", details: { ...currentDetails, music: { ...(currentDetails.music || {}), bpm: values.bpm, musical_key: values.musical_key } } }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to save song setup."); return false; }
    setProfile(current => current ? { ...current, song: { ...current.song, ...values }, recordingDetails: [...current.recordingDetails.filter(row => row.recording_key !== "primary"), { recording_key: "primary", song_details: { ...currentDetails, music: { ...(currentDetails.music || {}), bpm: values.bpm, musical_key: values.musical_key } } }] } : current);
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

  async function saveComprehensiveSongDetails(payload: Record<string, any>) {
    setError("");
    const songFields = payload.song || {};
    const response = await fetch("/api/admin/song-profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ songId: id, recordingKey: payload.recordingKey, details: payload.details, compositionDetails: payload.compositionDetails, ...songFields, links: Object.fromEntries(links.map(([, key]) => [key, songFields[key] || ""])) }) });
    const result = await response.json();
    if (!response.ok) { setError(result.error || "Unable to save Song Details. Your edits are still here."); throw new Error(result.error || "Unable to save Song Details. Your edits are still here."); }
    setProfile(current => current ? { ...current, song: { ...current.song, ...songFields }, recordingDetails: [...(current.recordingDetails || []).filter(row => row.recording_key !== payload.recordingKey), { recording_key: payload.recordingKey || "primary", song_details: payload.details }], compositionDetails: payload.compositionDetails } : current);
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

  if (loading) return <main style={{ background: embedded ? "#0b0b0f" : "transparent" }} className={`admin-dashboard flex ${embedded ? "min-h-full" : "min-h-screen"} items-center justify-center p-6 text-sm text-white/55`}><span className="inline-flex items-center gap-3"><span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/15 border-t-[#EF43A3]"/>Loading song workspace…</span></main>;
  if (!profile) return <main style={{ background: embedded ? "#0b0b0f" : "transparent" }} className={`${embedded ? "min-h-full" : "min-h-screen"} p-6 text-sm text-rose-200`}>{error || "Song unavailable."}</main>;

  const song = profile.song;
  const tabs: Tab[] = baseTabs;

  return <main style={{ background: embedded ? "#0b0b0f" : "transparent", minWidth: embedded ? 0 : "100vw", width: embedded ? "100%" : undefined }} className={`admin-dashboard relative isolate ${embedded ? "min-h-full" : "min-h-screen"} p-4 text-white sm:p-6`}>
    <div className="relative z-10 mx-auto max-w-6xl">
      {embedded && onBack ? <button type="button" onClick={onBack} className="mb-4 inline-flex min-h-10 items-center rounded-lg border border-white/10 px-3.5 text-sm font-semibold text-white/65 transition hover:border-[#EF43A3]/40 hover:text-white">← Back to Songs</button> : !embedded && <Link href="/admin?view=songs" className="mb-4 inline-flex min-h-10 items-center rounded-lg border border-white/10 px-3.5 text-sm font-semibold text-white/65 transition hover:border-[#EF43A3]/40 hover:text-white">← Back to Songs</Link>}

      <header className="mb-5 grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-5">
        <SongCoverArt songId={song.id} title={song.title} coverUrl={profile.coverUrl} onChanged={coverUrl => setProfile(current => current ? { ...current, coverUrl } : current)}/>
        <div className="min-w-0"><p className="text-[.62rem] font-bold uppercase tracking-[.18em] text-[#EF43A3]">Song workspace</p><h1 className="mt-1 break-words text-2xl font-black tracking-tight sm:text-3xl">{song.title}</h1><div className="mt-3 flex flex-wrap gap-2.5"><span className="inline-flex flex-col rounded-lg border border-[#FACC15]/30 bg-[#FACC15]/[.08] px-3 py-2"><span className="text-[.58rem] font-extrabold uppercase tracking-[.14em] text-[#FDE047]">Release date</span><strong className="mt-0.5 text-sm font-extrabold text-[#FACC15]">{song.release_date || "Not set"}</strong></span></div></div>
      </header>

      <nav aria-label="Song workspace" className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-white/[.07] bg-[#111116]/70 p-1">{tabs.map(item => <button key={item} type="button" onClick={() => selectTab(item)} aria-current={tab === item ? "page" : undefined} className={`shrink-0 rounded-lg px-3.5 py-2.5 text-xs font-semibold uppercase transition sm:flex-1 sm:text-sm ${tab === item ? "bg-[#EF43A3]/12 text-white shadow-[inset_0_0_0_1px_rgba(239,67,163,.28)]" : "text-white/45 hover:bg-white/[.04] hover:text-white/80"}`}>{item === "Practice" ? "Details" : item}</button>)}</nav>
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-300/20 bg-red-300/[.06] px-3 py-2.5 text-sm text-red-200">{error}</p>}

      {tab === "Overview" && <div className="space-y-4">
        <SongWorkspaceOverview song={song} otherReleaseStatus={{ contentReleased: profile.postRelease.contentReleased, playlistPitched: profile.postRelease.playlistPitched, syncPlacement: profile.postRelease.syncPlacement }} onToggleOtherRelease={(key, complete) => void toggleOtherRelease(key, complete)} onOpen={destination => selectTab(destination === "Music Video" ? "Content" : destination)} onProgress={updateWorkspaceProgress} />

        <section className="rounded-xl border border-white/[.08] bg-[#111116]/70 p-4 sm:p-5" aria-labelledby="song-music-video">
          <div className="flex flex-wrap items-start gap-3"><div className="mr-auto"><h2 id="song-music-video" className="text-sm font-bold uppercase tracking-[.08em]">MUSIC VIDEO</h2><p className={`mt-1 text-xs ${profile.postRelease.musicVideo ? "text-emerald-300" : "text-white/45"}`}>{profile.postRelease.musicVideo ? "Completed" : profile.musicVideo ? "Project in progress" : "No project started."}</p></div>{profile.musicVideo && <button type="button" onClick={openMusicVideoProject} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/70 transition hover:border-[#EF43A3]/40 hover:text-white">Open Project</button>}<button type="button" aria-label={`${musicVideoExpanded ? "Collapse" : "Expand"} Music Video tile`} aria-expanded={musicVideoExpanded} aria-controls="song-music-video-details" onClick={() => setMusicVideoExpanded(expanded => !expanded)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-white/55 transition hover:border-[#EF43A3]/40 hover:text-white"><ChevronDown size={18} className={`transition-transform duration-200 ${musicVideoExpanded ? "rotate-180" : ""}`}/></button></div>
          {musicVideoExpanded && <div id="song-music-video-details">{profile.musicVideo && <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/[.07] bg-black/15 p-3">{musicVideoStages(profile.musicVideo).map(({ label, Icon, complete }) => <div key={label} className={`flex flex-col items-center gap-1.5 rounded-lg px-2 py-2 text-center ${complete ? "text-emerald-300" : "text-rose-300"}`}><span className="flex items-center gap-1.5"><Icon size={20}/>{complete ? <CheckCircle2 size={15} aria-label="Complete"/> : <Circle size={15} aria-label="Incomplete"/>}</span><span className="text-xs font-bold">{label}</span></div>)}</div>}</div>}
        </section>

        <details className="rounded-xl border border-white/[.08] bg-[#111116]/70">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 text-sm font-semibold text-white/75 marker:hidden sm:px-5"><span className="mr-auto">Song Details</span><span className="text-[.65rem] font-normal text-white/35">Metadata, release links &amp; promotion</span><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="m5 7.5 5 5 5-5"/></svg></summary>
          <div className="border-t border-white/[.07] px-4 py-4 sm:px-5"><SongDetailsEditor song={song} recordingDetails={profile.recordingDetails || []} compositionDetails={profile.compositionDetails || {}} agreements={profile.requests || []} onSave={saveComprehensiveSongDetails} /></div>
        </details>
      </div>}

      {tab === "Practice" && <SongPractice openLyrics={focusSection === "lyrics"} card={profile.card} copyTask={profile.copyTask} element={profile.element} onCardSaved={(card, copyTask) => setProfile(current => current ? { ...current, card, copyTask, element: card.element } : current)} songId={song.id} title={song.title} slug={song.slug} bpm={song.bpm} musicalKey={song.musical_key || ""} capoFret={song.capo_fret} chordShape={song.chord_shape || ""} initialLyrics={song.lyrics || lyrics} initialNotes={song.practice_notes || ""} initialOneLiner={performanceSource.oneLiner} initialIntro={performanceSource.intro} onSaveSetup={savePracticeSetup} onSaveLyrics={savePracticeLyrics} onSaveNotes={savePracticeNotes} />}
      {tab === "Content" && showMusicVideoProject && profile.musicVideo ? <div><button type="button" onClick={() => setShowMusicVideoProject(false)} className="mb-3 rounded-lg border border-white/10 px-3.5 py-2 text-xs font-semibold text-white/65 transition hover:border-[#EF43A3]/40 hover:text-white">← Back to Content</button><MusicVideoWorkspace id={profile.musicVideo.id} embedded /></div> : tab === "Content" && <SongContent songId={song.id} songTitle={song.title} artworkUrl={profile.coverUrl} musicVideo={profile.musicVideo} musicVideoComplete={profile.postRelease.musicVideo} onCreateMusicVideo={() => void createVideo("Content")} onOpenMusicVideo={openMusicVideoProject} />}
      {tab === "Outreach" && <OutreachWorkspace initialSection="pitches" initialSongId={song.id} />}
      {busy && <p role="status" className="mt-3 text-xs text-white/40">Saving…</p>}
    </div>
  </main>;
}
