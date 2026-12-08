"use client";

import { useEffect, useState } from "react";
import { BrandAudioProvider, useBrandAudio } from "@/components/brand-pitch/BrandAudioContext";

type SharedSong = {
  title: string; version: string; coverArt: string; bpm: number | null; musical_key: string;
  capo_fret: number | null; chord_shape: string; fullAudioUrl: string | null; instrumentalAudioUrl: string | null;
};
type Shared = { show_date: string; venue: string; address: string; doors_time: string; show_start_time: string; chxndler_set_time: string; songs: SharedSong[] };

function SharedSetlistContent({ token }: { token: string }) {
  const [set, setSet] = useState<Shared | null>(null);
  const [error, setError] = useState("");
  const [audioError, setAudioError] = useState("");
  const { activeId, playing, play, pause } = useBrandAudio();

  useEffect(() => {
    fetch(`/api/setlists/shared/${token}`, { cache: "no-store" })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "This link is unavailable."); setSet(data.set); })
      .catch(reason => setError(reason.message || "This link is unavailable."));
  }, [token]);

  const playSong = async (index: number, song: SharedSong, variant: "full" | "instrumental") => {
    const idPrefix = `setlist:${token}:${index}:${variant}`;
    if (activeId?.startsWith(`${idPrefix}:`) && playing) { pause(); return; }
    try {
      // Refresh the short lived audio URL on every play. Revoking the share
      // link therefore also blocks subsequent playback from an open tab.
      const response = await fetch(`/api/setlists/shared/${token}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "This link is unavailable.");
      const freshUrl = variant === "full" ? data.set.songs[index]?.fullAudioUrl : data.set.songs[index]?.instrumentalAudioUrl;
      if (!freshUrl) throw new Error("This audio is unavailable.");
      setAudioError("");
      play(`${idPrefix}:${Date.now()}`, freshUrl, { title: `${song.title}${variant === "instrumental" ? " (Instrumental)" : ""}`, artist: "CHXNDLER", artwork: song.coverArt });
    } catch (reason) {
      setAudioError(reason instanceof Error ? reason.message : "Audio could not be loaded.");
    }
  };

  if (error) return <main className="grid min-h-screen place-items-center bg-black p-6 text-center text-white"><p>{error}</p></main>;
  if (!set) return <main className="grid min-h-screen place-items-center bg-black text-white/50">Loading setlist…</main>;
  const date = set.show_date ? new Date(`${set.show_date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : "Date pending";
  const time = (value: string) => value ? new Date(`2000-01-01T${value}`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "";

  return <main className="shared-setlist grid grid-cols-1 content-start gap-x-6 md:grid-cols-[minmax(220px,.72fr)_minmax(0,1.28fr)]">
    <header className="md:col-start-1 md:row-start-1"><p className="eyebrow">CHXNDLER · LIVE</p><h1>SETLIST</h1><div className="event"><b>{date}</b><b>{set.venue}</b>{set.address && <span>{set.address}</span>}<span>{[set.doors_time && `DOORS ${time(set.doors_time)}`, set.show_start_time && `SHOW ${time(set.show_start_time)}`, set.chxndler_set_time && `CHXNDLER ${time(set.chxndler_set_time)}`].filter(Boolean).join(" · ")}</span></div></header>
    <ol className="md:col-start-2 md:row-start-1">{set.songs.map((song, index) => {
      const fullId = `setlist:${token}:${index}:full`, instrumentalId = `setlist:${token}:${index}:instrumental`;
      return <li key={`${song.title}-${index}`}><span className="number">{String(index + 1).padStart(2, "0")}</span><img src={song.coverArt} alt=""/><div className="info"><h2>{song.title}{song.version !== "primary" ? ` · ${song.version}` : ""}</h2><p>{song.bpm ?? "—"} BPM · Key {song.musical_key || "—"} · {song.capo_fret === 0 ? "No capo" : song.capo_fret == null ? "Capo —" : `Capo ${song.capo_fret}`} · Shape {song.chord_shape || "—"}</p><div className="buttons"><button disabled={!song.fullAudioUrl} onClick={() => void playSong(index, song, "full")}>{!song.fullAudioUrl ? "Full Song · Unavailable" : activeId?.startsWith(`${fullId}:`) && playing ? "Pause Full Song" : "Full Song ▶"}</button><button disabled={!song.instrumentalAudioUrl} onClick={() => void playSong(index, song, "instrumental")}>{!song.instrumentalAudioUrl ? "Instrumental · Unavailable" : activeId?.startsWith(`${instrumentalId}:`) && playing ? "Pause Instrumental" : "Instrumental ▶"}</button></div></div></li>;
    })}</ol>
    {audioError && <p role="status" className="audio-error md:col-start-2">{audioError}</p>}
    <style jsx>{` .audio-error{color:#ffb8d8;font-size:12px;margin-top:14px}.shared-setlist{min-height:100vh;background:#050505;color:#fff;max-width:1000px;margin:0 auto;padding:24px;font-family:Arial,sans-serif}.shared-setlist header{border:4px solid #fc2996;outline:1px dashed #fc2996;outline-offset:5px;padding:20px;margin:10px 8px 26px}.eyebrow{color:#fc2996;font-size:12px;font-weight:900;letter-spacing:.35em}.shared-setlist h1{color:#fc2996;font-size:clamp(38px,8vw,70px);font-weight:1000;line-height:.9;margin:12px 0}.event{display:grid;gap:5px;color:#ffe13b;font-size:14px;font-weight:900;text-transform:uppercase}.shared-setlist ol{list-style:none;margin:0;padding:0}.shared-setlist li{align-items:center;border-bottom:1px dashed #fc299680;display:flex;gap:12px;padding:12px 4px}.number{color:#fc2996;font-size:38px;font-weight:1000;min-width:52px;text-align:center}.shared-setlist li>img{height:72px;width:72px;object-fit:cover}.info{flex:1;min-width:0}.info h2{color:#ffe13b;font-size:18px;font-weight:1000;margin:0 0 5px}.info p{font-size:11px;font-weight:700;margin:0}.buttons{display:flex;flex-wrap:wrap;gap:7px;margin-top:9px}.buttons button{min-height:40px;border:1px solid #fc299680;border-radius:999px;background:#1a1016;color:white;padding:8px 13px;font-size:11px;font-weight:800}.buttons button:disabled{border-color:#ffffff20;color:#ffffff45}.buttons button:not(:disabled):hover{background:#fc2996;color:#050505}@media(max-width:767px){.shared-setlist{padding:15px}.shared-setlist header{padding:15px}.shared-setlist li{gap:8px}.shared-setlist li>img{height:52px;width:52px}.number{font-size:28px;min-width:37px}.info h2{font-size:14px}.info p{font-size:9px}}`}</style>
  </main>;
}

export default function SharedSetlist({ token }: { token: string }) {
  return <BrandAudioProvider><SharedSetlistContent token={token} /></BrandAudioProvider>;
}
