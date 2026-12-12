"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function CollabAccessGate({ returnTo = "/collab" }: { returnTo?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [warpActive, setWarpActive] = useState(false);
  const buttonAudioRef = useRef<HTMLAudioElement | null>(null);
  const warpAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const button = new Audio("/audio/button.mp3");
    button.preload = "auto";
    buttonAudioRef.current = button;
    button.load();
    const audio = new Audio("/audio/warp.mp3");
    audio.preload = "auto";
    audio.volume = 0.34;
    warpAudioRef.current = audio;
    audio.load();
    return () => {
      button.pause();
      buttonAudioRef.current = null;
      audio.pause();
      warpAudioRef.current = null;
    };
  }, []);

  function playAndWait(audio: HTMLAudioElement | null, fallbackMs = 1800) {
    return new Promise<void>(resolve => {
      if (!audio) { resolve(); return; }
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timeout);
        audio.removeEventListener("ended", finish);
        resolve();
      };
      const timeout = window.setTimeout(finish, fallbackMs);
      audio.addEventListener("ended", finish, { once: true });
      try {
        audio.currentTime = 0;
        void audio.play().catch(finish);
      } catch { finish(); }
    });
  }

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    // Play the button cue from the click gesture, then begin the warp after
    // access has been verified and the cue finishes.
    const buttonSound = playAndWait(buttonAudioRef.current);
    try {
      const response = await fetch("/api/collab/name-entry", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ artistName: name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't verify your collaboration access.");
      await buttonSound;
      void playAndWait(warpAudioRef.current, 3000);
      setWarpActive(true);
      window.setTimeout(() => {
        if (returnTo === `${window.location.pathname}${window.location.search}`) router.refresh();
        else router.replace(returnTo);
      }, 2800);
    } catch (cause) {
      buttonAudioRef.current?.pause();
      if (buttonAudioRef.current) buttonAudioRef.current.currentTime = 0;
      warpAudioRef.current?.pause();
      if (warpAudioRef.current) warpAudioRef.current.currentTime = 0;
      setError(cause instanceof Error ? cause.message : "We couldn't verify your collaboration access.");
      setLoading(false);
    }
  }

  return <main style={{ background: "#050505" }} className="relative grid min-h-[100svh] place-items-center overflow-hidden px-5 py-12 text-center text-white">
    {warpActive && <video autoPlay muted playsInline aria-hidden="true" style={{ objectPosition: "38% center" }} className="pointer-events-none fixed inset-0 z-20 h-full w-full object-cover"><source src="/skies/lightspeed.mp4" type="video/mp4" /></video>}
    <section className="w-full max-w-md">
      <img src="/elements/about.webp" alt="" className="mx-auto mb-6 h-20 w-20 object-contain [filter:drop-shadow(0_0_14px_rgba(253,82,175,.4))]" />
      <p className="text-xs font-bold tracking-[.24em] text-[#FD52AF]">CHXNDLER</p>
      <h1 className="mt-4 whitespace-nowrap text-[clamp(1.125rem,5.4vw,1.75rem)] font-bold">Let&apos;s make something together.</h1>
      <p className="mt-3 text-sm leading-6 text-white/55">I&apos;ve got demos and unreleased music I&apos;d love to share with you. Take a listen and let me know what speaks to you.</p>
      <form onSubmit={enter} className="mt-7 space-y-4 text-left">
        <label className="block text-sm font-bold tracking-[.12em] text-white [text-shadow:0_0_7px_rgba(253,82,175,.85)]">YOUR NAME<input autoComplete="name" autoCapitalize="words" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Artist name or full name" className="mt-2 w-full rounded-xl border border-white/15 bg-black px-3 py-3 tracking-[.02em] text-white placeholder:text-white/45 outline-none transition focus:border-[#FD52AF] focus:shadow-[0_0_14px_rgba(253,82,175,.45)]" /></label>
        {error && <p role="alert" className="rounded-lg border border-red-400/25 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
        <button disabled={loading} className="w-full rounded-xl bg-[#FD52AF] px-4 py-3 font-bold text-black transition hover:brightness-110 disabled:opacity-60">{loading ? "Checking access…" : "EXPLORE THE MUSIC →"}</button>
      </form>
    </section>
  </main>;
}
