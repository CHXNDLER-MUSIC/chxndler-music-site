"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Music2 } from "lucide-react";
import ArtistReleaseDetail from "@/components/brand-pitch/ArtistReleaseDetail";
import SkyVideoBackground from "@/components/brand-pitch/SkyVideoBackground";
import { BrandAudioProvider, useBrandAudio } from "@/components/brand-pitch/BrandAudioContext";
import type { ArtistRelease } from "@/components/brand-pitch/artistRelease";

type Playlist = { id: string; playlist_name: string; playlist_url: string | null; playlist_artwork_url: string | null; curator_name?: string | null };
type Opportunity = { kind: string; platform: string | null; opportunityName: string | null; opportunityUrl: string; pitch: string } | null;
type Invitation = { id: string; opportunityId: string | null; personalNote: string; recipientLabel: string; selectedPlaylists: Playlist[]; opportunity?: Opportunity };
type Release = ArtistRelease & { audioUrl: string; audioVersion: string };

export default function PlaylistInvitationExperience({ token, invitation, release }: { token: string; invitation: Invitation; release: Release }) {
  const nowPlaying = { title: release.title, artist: "CHXNDLER", artwork: release.coverArt };
  return <BrandAudioProvider nowPlaying={nowPlaying}><InvitationContent token={token} invitation={invitation} release={release} /></BrandAudioProvider>;
}

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) ? url.toString() : null; } catch { return null; }
}

function platformFor(url: string | null) {
  if (!url) return "";
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes("spotify")) return "Spotify";
    if (host.includes("apple")) return "Apple Music";
    if (host.includes("youtube")) return "YouTube Music";
    if (host.includes("deezer")) return "Deezer";
    if (host.includes("soundcloud")) return "SoundCloud";
    return "Open playlist";
  } catch { return ""; }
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
    const key = `private-invitation-viewed:${token}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* Session storage can be unavailable in private browsing. */ }
    void fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "viewed" }) });
  }, [token]);
  useEffect(() => {
    const isInvitationPlaying = playing && activeId === audioId;
    if (isInvitationPlaying && !wasPlaying.current) void fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "started" }) });
    wasPlaying.current = isInvitationPlaying;
  }, [activeId, audioId, playing, token]);
  useEffect(() => {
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
    setSending(true); setError("");
    try {
      const result = await fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "respond", response, message, submissionKey: sessionKey.current || crypto.randomUUID() }) });
      const body = await result.json();
      if (!result.ok) throw new Error(body.error || "Your response could not be sent. Please try again.");
      setSent(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Your response could not be sent. Please try again."); }
    finally { setSending(false); }
  }

  const note = invitation.personalNote || invitation.opportunity?.pitch || "I wanted to share this song with you. Thanks for taking a listen.\n\n— CHXNDLER ♡";
  const hasSignature = /(?:^|\n)\s*(?:—|–|-)?\s*CHXNDLER(?:\s*[♡♥])?\s*$/i.test(note);
  const firstPlaylist = invitation.selectedPlaylists[0];
  const pitchCard = <section className="mt-5 rounded-2xl border border-white/10 bg-[#09090d]/75 p-4 shadow-sm backdrop-blur-md sm:p-5" aria-label="Personal note and response">
    <p className="text-[10px] font-black uppercase tracking-[.22em] text-[#ff3ea5]">A Personal Note</p>
    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-white/90 sm:text-[15px] sm:leading-7">{note}</p>
    {!hasSignature && <img src="/elements/PINK%20SIGNATURE.png" alt="CHXNDLER signature" className="mx-auto mt-2 block h-[88px] w-44 object-cover object-center" />}
    <OpportunityPreview invitation={invitation} playlist={firstPlaylist} />
    <div className="mt-5 border-t border-white/10 pt-4">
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
    {release.skyVideoUrl && <div className="pointer-events-none fixed inset-0 z-0 h-[100dvh] bg-black" aria-hidden="true"><SkyVideoBackground url={release.skyVideoUrl} /></div>}
    <div className="relative z-10">
      <header className="mx-auto flex w-full max-w-[640px] flex-col items-center px-4 pb-2 pt-6 text-center sm:px-6 sm:pt-7">
        <img src="/elements/logo.webp" alt="CHXNDLER · Heartverse" className="h-12 w-auto object-contain sm:h-14" />
        <p className="mt-3 text-[10px] font-bold uppercase tracking-[.2em] text-white/75 sm:text-[11px]">A Private Invitation For</p>
        {invitation.recipientLabel && <p className="mt-1 max-w-full break-words text-xl font-extrabold leading-tight text-[#ff3ea5] sm:text-2xl">{invitation.recipientLabel}</p>}
      </header>
      <ArtistReleaseDetail release={release} audioSrcOverride={release.audioUrl} audioIdOverride={audioId} showStreamingLinks={false} privateInvitation onlyAvailableTabs invitationContent={<>{pitchCard}{streamingLinks}</>} />
      <footer className="mx-auto mt-8 max-w-[640px] px-4 text-center sm:px-6">
        <p className="text-xs text-white/60">There’s a whole universe behind the music.</p>
        <a href="https://chxndler.world" className="mt-2 inline-flex min-h-10 items-center text-[10px] font-black uppercase tracking-[.2em] text-[#ff3ea5] hover:text-pink-200">Enter the Heartverse <ArrowUpRight size={13} className="ml-1"/></a>
      </footer>
    </div>
  </main>;
}

function OpportunityPreview({ invitation, playlist }: { invitation: Invitation; playlist?: Playlist }) {
  const opportunity = invitation.opportunity;
  const kind = playlist ? "playlist" : opportunity?.kind;
  if (!kind) return null;
  const titles: Record<string, string> = { playlist: "Suggested Playlist", influencer: "Collaboration", brand: "Proposed Partnership", press: "Suggested Feature", radio: "Suggested Airplay", sync: "Proposed Placement", opportunity: "Opportunity" };
  const title = titles[kind] || "Opportunity";
  const name = playlist?.playlist_name || opportunity?.opportunityName;
  if (!name || name.trim().toLowerCase() === invitation.recipientLabel.trim().toLowerCase()) return null;
  const url = safeUrl(playlist?.playlist_url || opportunity?.opportunityUrl);
  const artwork = safeUrl(playlist?.playlist_artwork_url);
  const creator = playlist?.curator_name;
  const platform = playlist ? (platformFor(url) || opportunity?.platform) : opportunity?.platform;
  const content = <>
    {kind === "playlist" ? artwork ? <img src={artwork} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover"/> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-white/[.08] text-white/65"><Music2 size={22}/></span> : null}
    <span className="min-w-0 flex-1"><span className="block text-[9px] font-bold uppercase tracking-[.18em] text-white/55">{title}</span><span className="mt-1 block break-words text-sm font-bold leading-5 text-white">{name}</span>{(creator || platform) && <span className="mt-1 block text-xs leading-5 text-white/65">{[creator, platform].filter(Boolean).join(" · ")}</span>}{url && <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-pink-200">{kind === "playlist" ? `View on ${platform || "platform"}` : "Explore opportunity"}<ArrowUpRight size={13}/></span>}</span>
  </>;
  return <div className="mt-5 border-t border-white/10 pt-4"><div className={`flex items-center gap-3 rounded-xl border border-white/10 bg-black/25 p-3 ${url ? "transition hover:border-white/25" : ""}`}>{url ? <a href={url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff3ea5]" aria-label={`${name}, opens in a new tab`}>{content}</a> : content}</div></div>;
}

function SpotifyMark() { return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><circle cx="12" cy="12" r="10"/><path d="M6.2 9.2c4.3-1.2 8.6-.8 12 1.2M7.2 12.1c3.5-.9 6.8-.5 9.6 1M8.1 14.8c2.5-.6 4.9-.3 7 .7" fill="none" stroke="#09090c" strokeWidth="1.5" strokeLinecap="round"/></svg>; }
function AppleMusicMark() { return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d="M19 3v12.2a3.8 3.8 0 1 1-2-3.35V7.1l-7 1.55v9.05a3.8 3.8 0 1 1-2-3.35V6.95L19 3Z"/></svg>; }
