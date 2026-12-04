"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import ArtistReleaseDetail from "@/components/brand-pitch/ArtistReleaseDetail";
import SkyVideoBackground from "@/components/brand-pitch/SkyVideoBackground";
import { BrandAudioProvider, useBrandAudio } from "@/components/brand-pitch/BrandAudioContext";
import type { ArtistRelease } from "@/components/brand-pitch/artistRelease";

type Playlist = { id: string; playlist_name: string; playlist_url: string | null; playlist_artwork_url: string | null; match_reason: string | null };
type Invitation = { id: string; opportunityId: string | null; personalNote: string; recipientLabel: string; selectedPlaylists: Playlist[]; opportunity?: { category: string | null; platform: string | null; opportunityName: string | null; opportunityUrl: string; pitch: string } | null };

export default function PlaylistInvitationExperience({ token, invitation, release }: { token: string; invitation: Invitation; release: ArtistRelease & { audioUrl: string; audioVersion: string } }) {
  const nowPlaying = { title: release.title, artist: "CHXNDLER", artwork: release.coverArt };
  return <BrandAudioProvider nowPlaying={nowPlaying}><InvitationContent token={token} invitation={invitation} release={release} /></BrandAudioProvider>;
}

function InvitationContent({ token, invitation, release }: { token: string; invitation: Invitation; release: ArtistRelease & { audioUrl: string; audioVersion: string } }) {
  const { activeId, playing, currentTime, duration } = useBrandAudio();
  const [responding, setResponding] = useState(false), [response, setResponse] = useState("Interested"), [message, setMessage] = useState(""), [playlistIds, setPlaylistIds] = useState<string[]>([]), [sent, setSent] = useState(false), [error, setError] = useState(""), [sending, setSending] = useState(false);
  const reportedSeconds = useRef(0), sessionKey = useRef("");
  useEffect(() => { sessionKey.current = crypto.randomUUID(); }, []);
  useEffect(() => {
    const key = `private-invitation-viewed:${token}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    void fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "viewed" }) });
  }, [token]);
  const wasPlaying = useRef(false);
  useEffect(() => {
    const isInvitationPlaying = playing && activeId === `release:${release.slug}`;
    if (isInvitationPlaying && !wasPlaying.current) void fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "started" }) });
    wasPlaying.current = isInvitationPlaying;
  }, [activeId, playing, release.slug, token]);
  useEffect(() => {
    if (!playing || activeId !== `release:${release.slug}`) return;
    const next = Math.floor(currentTime);
    if (next - reportedSeconds.current < 30) return;
    const delta = Math.min(30, next - reportedSeconds.current);
    reportedSeconds.current = next;
    void fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "listen", duration: delta, completed: duration > 0 && next >= duration }) });
  }, [activeId, currentTime, duration, playing, release.slug, token]);
  async function submit(event: FormEvent) {
    event.preventDefault(); setSending(true); setError("");
    try {
      const result = await fetch(`/api/playlist-invitations/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "respond", response, message, playlistIds, submissionKey: sessionKey.current || crypto.randomUUID() }) });
      const body = await result.json(); if (!result.ok) throw new Error(body.error || "Response could not be sent."); setSent(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Response could not be sent."); } finally { setSending(false); }
  }
  const content = <div className="mx-auto mt-5 w-full max-w-3xl space-y-4 px-4 sm:px-6">
    <section className="rounded-xl border border-white/[.08] bg-white/[.025] p-4 sm:p-5"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#FD52AF]">A Personal Note</p><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-white/80">{invitation.personalNote || "I wanted to share this song with you. Thanks for taking a listen.\n\n— CHXNDLER ♡"}</p>{release.releaseDate&&<p className="mt-4 text-xs text-white/45">Release date · {release.releaseDate}</p>}
      {!!invitation.selectedPlaylists.length && <div className="mt-5"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-white/60">{invitation.selectedPlaylists.length > 1 ? "Suggested for your playlists" : "Suggested for your playlist"}</p><div className="mt-2 divide-y divide-white/[.08]">{invitation.selectedPlaylists.map(item=><div key={item.id} className="flex items-center gap-3 py-2.5">{item.playlist_artwork_url?<img src={item.playlist_artwork_url} alt="" className="h-11 w-11 rounded-md object-cover"/>:<div className="grid h-11 w-11 place-items-center rounded-md bg-white/[.06] text-white/40">♫</div>}<div className="min-w-0 flex-1"><a href={item.playlist_url||undefined} target="_blank" rel="noreferrer" className="text-sm font-semibold text-white hover:text-pink-200">{item.playlist_name}</a>{item.match_reason&&<p className="mt-1 text-xs leading-5 text-white/55">{item.match_reason}</p>}</div></div>)}</div></div>}
    </section>
    {invitation.opportunity?.opportunityName && <section className="rounded-xl border border-white/[.08] bg-white/[.025] p-4 sm:p-5"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-white/55">{invitation.opportunity.category || "Opportunity"}{invitation.opportunity.platform ? ` · ${invitation.opportunity.platform}` : ""}</p><p className="mt-2 text-sm font-semibold">{invitation.opportunity.opportunityUrl ? <a href={invitation.opportunity.opportunityUrl} target="_blank" rel="noreferrer" className="text-pink-200 hover:text-white">{invitation.opportunity.opportunityName}</a> : invitation.opportunity.opportunityName}</p></section>}
    <section className="rounded-xl border border-white/[.08] bg-white/[.025] p-4 sm:p-5"><div className="flex items-center gap-3"><h2 className="mr-auto text-base font-bold">Respond to CHXNDLER</h2>{!sent&&!responding&&<button type="button" onClick={()=>setResponding(true)} className="rounded-full bg-[#FD52AF] px-4 py-2 text-xs font-bold text-black">Respond</button>}</div>{sent?<p className="mt-4 text-sm text-white/75">Thanks for listening and taking the time to respond. — CHXNDLER ♡</p>:responding&&<form onSubmit={submit} className="mt-4 space-y-3"><p className="text-sm text-white/70">What do you think?</p><div className="flex flex-wrap gap-2">{["Interested","Not a fit","Other"].map(option=><button key={option} type="button" aria-pressed={response===option} onClick={()=>setResponse(option)} className={`rounded-full border px-3 py-2 text-xs ${response===option?"border-[#FD52AF] bg-[#FD52AF]/10 text-pink-100":"border-white/15 text-white/65"}`}>{option}</button>)}</div>{response==="Interested"&&invitation.selectedPlaylists.length>1&&<fieldset className="space-y-2"><legend className="text-xs text-white/55">Which playlist are you considering?</legend>{invitation.selectedPlaylists.map(item=><label key={item.id} className="flex items-center gap-2 text-xs text-white/75"><input type="checkbox" checked={playlistIds.includes(item.id)} onChange={event=>setPlaylistIds(ids=>event.target.checked?[...ids,item.id]:ids.filter(id=>id!==item.id))} className="accent-[#FD52AF]"/>{item.playlist_name}</label>)}</fieldset>}<textarea value={message} onChange={event=>setMessage(event.target.value)} maxLength={3000} rows={3} placeholder="Add a message (optional)" className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm text-white placeholder:text-white/35"/>{error&&<p role="alert" className="text-xs text-rose-200">{error}</p>}<div className="flex justify-end"><button type="submit" disabled={sending} className="rounded-full bg-[#FD52AF] px-4 py-2.5 text-xs font-bold text-black disabled:opacity-50">{sending?"Sending…":"Send Response"}</button></div></form>}</section>
  </div>;
  return <main className="relative isolate min-h-screen overflow-hidden bg-black pb-8 text-white" style={{ backgroundColor: "#000" }}>
    {release.skyVideoUrl && <div className="pointer-events-none fixed inset-0 z-0 h-screen" aria-hidden="true"><SkyVideoBackground url={release.skyVideoUrl} /></div>}
    <div className="relative z-10">
      <header className="mx-auto flex max-w-5xl flex-col items-center px-4 pb-4 pt-7 text-center"><img src="/elements/logo.webp" alt="CHXNDLER" className="h-14 w-auto object-contain"/><p className="mt-3 text-[11px] font-bold uppercase tracking-[.18em] text-[#FD52AF]">A PRIVATE INVITATION{invitation.recipientLabel?` FOR ${invitation.recipientLabel}`:""}</p>{!release.isReleased&&<span className="mt-3 rounded-full border border-[#FD52AF]/35 bg-[#FD52AF]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-pink-100">Exclusive Early Listen</span>}</header><div className="mx-auto max-w-5xl"><ArtistReleaseDetail release={release} audioSrcOverride={release.audioUrl} audioIdOverride={`release:${release.slug}`} showStreamingLinks={false} privateInvitation onlyAvailableTabs invitationContent={<>{content}{(release.spotifyUrl||release.appleMusicUrl)&&<nav aria-label="Listen on streaming services" className="mt-4 flex justify-center gap-5 text-xs text-white/60">{release.spotifyUrl&&<a href={release.spotifyUrl} target="_blank" rel="noreferrer">Spotify</a>}{release.appleMusicUrl&&<a href={release.appleMusicUrl} target="_blank" rel="noreferrer">Apple Music</a>}</nav>}</>}/></div><footer className="mt-10 text-center"><p className="text-[10px] font-semibold uppercase tracking-[.24em] text-white/45">Music for Misfits.</p><a href="/" target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs font-semibold text-[#FD52AF] hover:text-pink-200">Enter the Heartverse</a></footer>
    </div>
  </main>;
}
