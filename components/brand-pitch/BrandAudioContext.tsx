"use client";

// Single shared <audio> element for the whole brand-pitch page. Every player
// instance (hero CTA, version selector, sonic logo, full song) calls the same
// play()/toggle() — because there is only ever one underlying element, only
// one clip can ever be audible at a time, no manual "stop the others" bookkeeping needed.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { bindMediaSession, type NowPlaying } from "@/lib/mediaSession";

type BrandAudioState = {
  activeId: string | null;
  playing: boolean;
  loading: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
};

type BrandAudioContextValue = BrandAudioState & {
  /** `nowPlaying` is what the lock screen shows for this clip; omitted, the
   * provider's page-level default (the pitch's own song) is used. */
  toggle: (id: string, src: string, nowPlaying?: NowPlaying) => void;
  play: (id: string, src: string, nowPlaying?: NowPlaying) => void;
  prepare: (id: string, src: string, nowPlaying?: NowPlaying) => void;
  pause: () => void;
  isPlaying: () => boolean;
  seek: (time: number) => void;
  /** Lazily wires the single shared <audio> element into a Web Audio
   * AnalyserNode (for the minimal Sonic Identity waveform) and returns it —
   * or null if Web Audio isn't available. Safe to call every render; the
   * node graph is only ever built once per page (a media element can only
   * ever be captured by one MediaElementAudioSourceNode). */
  getAnalyser: () => AnalyserNode | null;
};

const BrandAudioContext = createContext<BrandAudioContextValue | null>(null);
const initialAudioState: BrandAudioState = {
  activeId: null,
  playing: false,
  loading: false,
  currentTime: 0,
  duration: 0,
  error: null,
};

export function BrandAudioProvider({
  children,
  nowPlaying,
}: {
  children: React.ReactNode;
  /** Lock-screen info for any clip played without its own (the pitch's song). */
  nowPlaying?: NowPlaying;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const defaultNowPlayingRef = useRef(nowPlaying);
  defaultNowPlayingRef.current = nowPlaying;
  const clipNowPlayingRef = useRef<NowPlaying | undefined>(undefined);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [state, setState] = useState(initialAudioState);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";
    audio.crossOrigin = "anonymous";
    audioRef.current = audio;
    activeIdRef.current = null;
    setState({ ...initialAudioState });

    const onTime = () => setState((s) => ({ ...s, currentTime: audio.currentTime }));
    const onDuration = () => setState((s) => ({ ...s, duration: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0 }));
    const onPlay = () => setState((s) => ({ ...s, playing: true, loading: false, error: null }));
    const onPause = () => setState((s) => ({ ...s, playing: false }));
    const onEnded = () => setState((s) => ({ ...s, playing: false, currentTime: 0 }));
    const onWaiting = () => setState((s) => ({ ...s, loading: true }));
    const onCanPlay = () => setState((s) => ({ ...s, loading: false }));
    const onError = () => setState((s) => ({ ...s, loading: false, playing: false, error: "This clip couldn't be loaded." }));

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("durationchange", onDuration);
    audio.addEventListener("loadedmetadata", onDuration);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("error", onError);

    const mediaSession = bindMediaSession(audio, () => clipNowPlayingRef.current ?? defaultNowPlayingRef.current ?? null);

    return () => {
      mediaSession.dispose();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("durationchange", onDuration);
      audio.removeEventListener("loadedmetadata", onDuration);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("error", onError);
      audioRef.current = null;
      activeIdRef.current = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  }, []);

  const play = useCallback((id: string, src: string, nowPlaying?: NowPlaying) => {
    const audio = audioRef.current;
    if (!audio || !src) return;

    // A failed element keeps rejecting play() until its source is loaded again.
    if (activeIdRef.current !== id || !audio.getAttribute("src") || audio.error) {
      activeIdRef.current = id;
      clipNowPlayingRef.current = nowPlaying;
      audio.src = src;
      setState((s) => ({ ...s, activeId: id, currentTime: 0, duration: 0, error: null, loading: true }));
    }

    audio.play().catch((reason: unknown) => {
      // Changing versions replaces audio.src and aborts the previous play()
      // promise in Safari. That rejection belongs to the old clip, so it must
      // not surface as an error for the version that is loading now.
      if (activeIdRef.current !== id || (reason instanceof DOMException && reason.name === "AbortError")) return;
      const name = reason instanceof DOMException ? reason.name : "";
      const message = name === "NotAllowedError"
        ? "Playback was blocked — tap play again."
        : name === "NotSupportedError"
          ? "This song couldn’t be loaded. Tap play to try again."
          : "The song couldn’t start. Check your connection and try again.";
      setState((s) => ({ ...s, playing: false, loading: false, error: message }));
    });
  }, []);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const isPlaying = useCallback(() => {
    const audio = audioRef.current;
    return !!audio && !audio.paused && !audio.ended;
  }, []);

  const prepare = useCallback((id: string, src: string, nowPlaying?: NowPlaying) => {
    const audio = audioRef.current;
    if (!audio || !src || (activeIdRef.current === id && audio.getAttribute("src") && !audio.error)) return;
    audio.pause();
    activeIdRef.current = id;
    clipNowPlayingRef.current = nowPlaying;
    audio.src = src;
    audio.preload = "metadata";
    audio.load();
    setState({ activeId: id, playing: false, loading: false, currentTime: 0, duration: 0, error: null });
  }, []);

  const toggle = useCallback(
    (id: string, src: string, nowPlaying?: NowPlaying) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (activeIdRef.current === id && !audio.paused) {
        audio.pause();
      } else {
        play(id, src, nowPlaying);
      }
    },
    [play]
  );

  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio || !isFinite(time)) return;
    audio.currentTime = Math.max(0, Math.min(time, audio.duration || time));
  }, []);

  // Built on first request (not on mount) so pages that never use the
  // waveform never pay for an AudioContext. crossOrigin="anonymous" is set
  // on the element above, so this works against the public "Brands" bucket
  // as long as Supabase Storage sends CORS headers for it (it does for
  // public buckets by default) — otherwise the analyser just reads silence,
  // which the waveform already renders as its normal idle state.
  const getAnalyser = useCallback((): AnalyserNode | null => {
    if (analyserRef.current) return analyserRef.current;
    const audio = audioRef.current;
    if (!audio) return null;
    try {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return null;
      const ctx = audioCtxRef.current || new Ctor();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      // Route back to destination — otherwise tapping the element for
      // analysis would silently cut off actual playback.
      source.connect(analyser);
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return analyser;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo<BrandAudioContextValue>(
    () => ({ ...state, toggle, play, prepare, pause, isPlaying, seek, getAnalyser }),
    [state, toggle, play, prepare, pause, isPlaying, seek, getAnalyser]
  );

  return <BrandAudioContext.Provider value={value}>{children}</BrandAudioContext.Provider>;
}

export function useBrandAudio(): BrandAudioContextValue {
  const ctx = useContext(BrandAudioContext);
  if (!ctx) throw new Error("useBrandAudio must be used within a BrandAudioProvider");
  return ctx;
}
