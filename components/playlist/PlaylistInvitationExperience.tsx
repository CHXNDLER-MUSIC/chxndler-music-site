"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import ArtistReleaseDetail from "@/components/brand-pitch/ArtistReleaseDetail";
import SkyVideoBackground from "@/components/brand-pitch/SkyVideoBackground";
import { BrandAudioProvider, useBrandAudio } from "@/components/brand-pitch/BrandAudioContext";
import type { ArtistRelease } from "@/components/brand-pitch/artistRelease";

type Playlist = { id: string; playlist_name: string; playlist_url: string | null; playlist_artwork_url: string | null; curator_name?: string | null };
type Opportunity = { kind: string; platform: string | null; opportunityName: string | null; opportunityUrl: string; projectType?: string | null; genre?: string; subGenre?: string; bpm?: number | null; creativeIdea?: { reference_title?: string; reference_type?: string; core_emotion?: string; big_category?: string; text_hooks?: string; scenes_to_search?: string } | null } | null;
type Invitation = { id: string; opportunityId: string | null; recipientLabel: string; selectedPlaylists: Playlist[]; opportunity?: Opportunity };
type Release = ArtistRelease & { audioUrl: string; audioVersion: string; availableVersions?: Array<{ version: number; notes: string | null; original_filename: string | null }> };

export default function PlaylistInvitationExperience({ token, invitation, release }: { token: string; invitation: Invitation; release: Release }) {
  const nowPlaying = { title: release.title, artist: "CHXNDLER", artwork: release.coverArt };
  return <BrandAudioProvider nowPlaying={nowPlaying}><InvitationContent token={token} invitation={invitation} release={release} /></BrandAudioProvider>;
}

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) ? url.toString() : null; } catch { return null; }
}

function InvitationContent({ token, invitation, release }: { token: string; invitation: Invitation; release: Release }) {
  const { activeId, playing, currentTime, duration } = useBrandAudio();
  const [responding, setResponding] = useState(false);
  const [response, setResponse] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const reportedSeconds = useRef(0);
  const sessionKey = useRef("");
  const wasPlaying = useRef(false);
  const audioId = `release:${release.slug}`;

  useEffect(() => { sessionKey.current = crypto.randomUUID(); }, []);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("preview") === "admin") return;
    const key = `private-invitation-viewed:${token}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* Session storage can be unavailable in private browsing. */ }
    void fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "viewed" }) });
  }, [token]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("preview") === "admin") return;
    const isInvitationPlaying = playing && activeId === audioId;
    if (isInvitationPlaying && !wasPlaying.current) void fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "started" }) });
    wasPlaying.current = isInvitationPlaying;
  }, [activeId, audioId, playing, token]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("preview") === "admin") return;
    if (!playing || activeId !== audioId) return;
    const next = Math.floor(currentTime);
    if (next - reportedSeconds.current < 30) return;
    const delta = Math.min(30, next - reportedSeconds.current);
    reportedSeconds.current = next;
    void fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "listen", duration: delta, completed: duration > 0 && next >= duration }) });
  }, [activeId, audioId, currentTime, duration, playing, token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!response || sending || sent) return;
    if (new URLSearchParams(window.location.search).get("preview") === "admin") { setError("Admin preview mode · responses are not submitted."); return; }
    setSending(true); setError("");
    try {
      const result = await fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "respond", response, message, submissionKey: sessionKey.current || crypto.randomUUID() }) });
      const body = await result.json();
      if (!result.ok) throw new Error(body.error || "Your response could not be sent. Please try again.");
      setSent(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Your response could not be sent. Please try again."); }
    finally { setSending(false); }
  }

  const kind = invitation.opportunity?.kind || "opportunity";
  const playlist = invitation.selectedPlaylists[0];
  const playlistUrl = safeUrl(playlist?.playlist_url);
  const playlistName = playlist?.playlist_name?.trim();
  const note: Record<string, { heading: string; message: ReactNode }> = {
    playlist: { heading: "A SONG FOR YOUR PLAYLIST", message: <>I’d love for you to consider this track for {playlistName ? <>{playlistUrl ? <a href={playlistUrl} target="_blank" rel="noopener noreferrer" className="text-pink-200 underline decoration-pink-200/40 underline-offset-4 hover:text-white">{playlistName}</a> : playlistName}</> : "your playlist"}. Let me know what you think!</> },
    influencer: { heading: "LET’S CREATE SOMETHING", message: <>I’d love to see what you could create with this song. Let me know what you think!</> },
    collaboration: { heading: "LET’S CREATE SOMETHING", message: <>I’d love to see what you could create with this song. Let me know what you think!</> },
    sync: { heading: "LET’S BRING A STORY TO LIFE", message: <>I’d love to explore how “{invitation.opportunity?.opportunityName || "this song"}” could bring your project to life.</> },
    brand: { heading: "LET’S CREATE SOMETHING TOGETHER", message: <>I’d love to explore what we could create together.</> },
    press: { heading: "THANKS FOR LISTENING", message: <>I’d love to hear your thoughts and share more about the story behind this song.</> },
    radio: { heading: "A SONG FOR YOUR AIRWAVES", message: <>I’d love for you to consider this track for your station or show.</> },
    opportunity: { heading: "THANKS FOR LISTENING", message: <>I’d love to hear what you think!</> },
  };
  const selectedNote = note[kind] || note.opportunity;
  const pitchCard = <section className="mt-6 rounded-2xl bg-gradient-to-b from-black/25 to-transparent px-2 py-4 text-center sm:mt-7 sm:px-5" aria-label="A note from CHXNDLER">
    {kind === "sync" && <div className="mx-auto mb-4 max-w-xl rounded-xl border border-white/10 bg-black/25 p-4 text-left"><p className="text-[10px] font-black uppercase tracking-[.18em] text-cyan-200">Licensing opportunity</p><p className="mt-1 text-sm font-bold">{invitation.opportunity?.opportunityName || "Project"}</p>{invitation.opportunity?.projectType && <p className="mt-1 text-xs text-white/60">{invitation.opportunity.projectType}</p>}<p className="mt-2 text-xs text-white/60">{[invitation.opportunity?.genre, invitation.opportunity?.subGenre, invitation.opportunity?.bpm ? `${invitation.opportunity.bpm} BPM` : ""].filter(Boolean).join(" · ")}</p>{invitation.opportunity?.creativeIdea && <div className="mt-3 border-t border-white/10 pt-3"><p className="text-[10px] font-bold uppercase tracking-wide text-white/45">Creative positioning</p><p className="mt-1 text-xs text-white/70">{[invitation.opportunity.creativeIdea.reference_title, invitation.opportunity.creativeIdea.big_category, invitation.opportunity.creativeIdea.core_emotion].filter(Boolean).join(" · ")}</p>{invitation.opportunity.creativeIdea.text_hooks && <p className="mt-2 text-xs leading-5 text-white/65">{invitation.opportunity.creativeIdea.text_hooks}</p>}{invitation.opportunity.creativeIdea.scenes_to_search && <p className="mt-1 text-xs leading-5 text-white/55">Ideal placement: {invitation.opportunity.creativeIdea.scenes_to_search}</p>}</div>}{(release.availableVersions?.length || 0) > 1 && <div className="mt-3 border-t border-white/10 pt-3"><p className="text-[10px] font-bold uppercase tracking-wide text-white/45">Available approved versions</p><p className="mt-1 text-xs text-white/60">{release.availableVersions?.map(version => version.original_filename || version.notes || `Version ${version.version}`).join(" · ")}</p></div>}</div>}
    <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#ff3ea5]">{selectedNote.heading}</p>
    <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-white/90">{selectedNote.message}</p>
    <img src="/elements/PINK%20SIGNATURE.png" alt="CHXNDLER signature" className="mx-auto mt-1 block h-12 w-36 object-contain" />
    <div className="mt-3">
      {sent ? <p role="status" className="text-sm font-medium leading-6 text-pink-100">Thank you for listening and sharing your thoughts. I really appreciate it. — CHXNDLER ♡</p> : <>
        {!responding ? <button type="button" onClick={() => setResponding(true)} className="min-h-12 w-full rounded-full bg-[#ff3ea5] px-5 py-3 text-sm font-extrabold text-[#160b12] transition hover:bg-[#ff66b8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Respond to CHXNDLER</button> : <form onSubmit={submit} className="space-y-3">
          <div><h2 className="text-xs font-black uppercase tracking-[.18em] text-[#ff3ea5]">Respond to CHXNDLER</h2><p className="mt-1 text-sm text-white/75">I’d love to hear what you think.</p></div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a response">{["Interested", "Tell me more", "Not the right fit"].map(option => <button key={option} type="button" aria-pressed={response === option} onClick={() => setResponse(option)} className={`min-h-10 rounded-full border px-4 py-2 text-xs font-semibold transition ${response === option ? "border-[#ff3ea5] bg-[#ff3ea5]/15 text-pink-100" : "border-white/20 bg-black/20 text-white/75 hover:border-white/45"}`}>{option}</button>)}</div>
          <label className="sr-only" htmlFor="invitation-message">Leave a message...</label><textarea id="invitation-message" value={message} onChange={event => setMessage(event.target.value)} maxLength={3000} rows={3} placeholder="Leave a message..." className="w-full resize-y rounded-xl border border-white/15 bg-black/35 p-3 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#ff3ea5]/70" />
          {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
          <div className="flex items-center justify-between gap-3"><button type="button" onClick={() => { setResponding(false); setError(""); }} className="min-h-11 px-3 text-xs font-semibold text-white/65 hover:text-white">Cancel</button><button type="submit" disabled={!response || sending} className="min-h-11 rounded-full bg-[#ff3ea5] px-5 py-2.5 text-xs font-extrabold text-[#160b12] disabled:cursor-not-allowed disabled:opacity-45">{sending ? "Sending…" : "Send Response"}</button></div>
        </form>}
      </>}
    </div>
  </section>;

  const spotify = safeUrl(release.spotifyUrl);
  const appleMusic = safeUrl(release.appleMusicUrl);
  const streamingLinks = spotify || appleMusic ? <nav aria-label="Listen on streaming services" className="mt-4 flex justify-center gap-3">
    {spotify && <a href={spotify} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#1ed760]/40 bg-[#1ed760]/10 px-4 text-xs font-bold text-[#b5f7cb] hover:bg-[#1ed760]/20"><SpotifyMark/>Spotify <ArrowUpRight size={14}/></a>}
    {appleMusic && <a href={appleMusic} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#ff6680]/40 bg-[#ff6680]/10 px-4 text-xs font-bold text-[#ffd0d9] hover:bg-[#ff6680]/20"><AppleMusicMark/>Apple Music <ArrowUpRight size={14}/></a>}
  </nav> : null;

  return <main className="relative isolate min-h-screen overflow-hidden bg-black pb-8 text-white">
    <div className="pointer-events-none fixed inset-0 z-0 h-[100dvh] bg-black" aria-hidden="true">{release.skyVideoUrl && <SkyVideoBackground url={release.skyVideoUrl} posterUrl={release.coverArt} />}</div>
    <div className="relative z-10">
      <header className="mx-auto flex w-full max-w-[720px] flex-col items-center px-4 pb-2 pt-6 text-center sm:px-6 sm:pt-7">
        <img src="/elements/logo.webp" alt="CHXNDLER · Heartverse" className="h-12 w-auto object-contain sm:h-14" />
        <p className="mt-3 text-[10px] font-bold uppercase tracking-[.2em] text-white/75 sm:text-[11px]">A Private Invitation For</p>
        {invitation.recipientLabel && <p className="mt-1 max-w-full break-words text-xl font-extrabold leading-tight text-[#ff3ea5] sm:text-2xl">{invitation.recipientLabel.trim().split(/\s+/)[0]}</p>}
      </header>
      <ArtistReleaseDetail release={release} audioSrcOverride={release.audioUrl} audioIdOverride={audioId} showStreamingLinks={false} privateInvitation onlyAvailableTabs invitationContent={<>{pitchCard}{streamingLinks}</>} />
      <footer className="mx-auto mt-8 max-w-[720px] px-4 text-center sm:px-6">
        <p className="text-xs text-white/60">There’s a whole universe behind the music.</p>
        <a href="https://chxndler.world" className="mt-2 inline-flex min-h-10 items-center text-[10px] font-black uppercase tracking-[.2em] text-[#ff3ea5] hover:text-pink-200">Enter the Heartverse <ArrowUpRight size={13} className="ml-1"/></a>
      </footer>
    </div>
  </main>;
}

function SpotifyMark() { return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><circle cx="12" cy="12" r="10"/><path d="M6.2 9.2c4.3-1.2 8.6-.8 12 1.2M7.2 12.1c3.5-.9 6.8-.5 9.6 1M8.1 14.8c2.5-.6 4.9-.3 7 .7" fill="none" stroke="#09090c" strokeWidth="1.5" strokeLinecap="round"/></svg>; }
function AppleMusicMark() { return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d="M19 3v12.2a3.8 3.8 0 1 1-2-3.35V7.1l-7 1.55v9.05a3.8 3.8 0 1 1-2-3.35V6.95L19 3Z"/></svg>; }
