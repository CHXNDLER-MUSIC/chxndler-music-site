"use client";

import React, { useEffect, useRef, useState } from "react";
import { useBrandAudio } from "./BrandAudioContext";
import { useInteractionSound } from "./useInteractionSound";
import { releaseAudioId, releaseAudioSrc, releaseNowPlaying, type ArtistRelease } from "./artistRelease";
import CollectibleViewer from "./CollectibleViewer";
import MediaViewerModal from "./MediaViewerModal";
import TiltSpinCard from "@/components/TiltSpinCard";
import HoloShine from "@/components/HoloShine";
import CollabRequestForm from "@/components/collab/CollabRequestForm";
import { playCollabClickSound } from "@/components/collab/playCollabClickSound";
import { getCardImageUrl } from "@/lib/supabaseCardUrl";
import { CHXNDLER_APPLE_MUSIC_ARTIST_URL, CHXNDLER_SPOTIFY_ARTIST_URL } from "@/lib/chxndlerLinks";

// Same fixed CHXNDLER pink the rest of the studio launcher uses.
const PINK = "#ff3ea5";

function ContributionIcon({ type }: { type: string }) {
  const iconClass = "h-5 w-5";
  if (type === "feature") return <svg aria-hidden="true" viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"/></svg>;
  if (type === "remix") return <svg aria-hidden="true" viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>;
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></svg>;
}

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Lyrics files separate verses with blank lines; trailing spaces vary. */
function splitVerses(text: string): string[] {
  return text
    .replace(/[\u2028\u2029]/g, "\n")
    .split(/\n\s*\n/)
    .map((verse) => verse.split("\n").map((line) => line.trimEnd()).join("\n").trim())
    .filter(Boolean);
}

function removeLeadingTitleLine(text: string, title: string): string {
  const normalize = (value: string) => value
    .replace(/^\s*#+\s*/, "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
  const lines = text.split(/\r?\n/);
  const firstContentLine = lines.findIndex(line => line.trim());
  if (firstContentLine >= 0 && normalize(lines[firstContentLine]) === normalize(title)) {
    lines.splice(firstContentLine, 1);
  }
  return lines.join("\n").replace(/^\s*\n+/, "");
}

type LyricsState = { status: "loading" } | { status: "ready"; text: string } | { status: "missing" };

/**
 * One release's song view inside the "Other Projects" modal: cover + title,
 * a player on the page's shared brand <audio> element, streaming links,
 * scrollable lyrics, the collectible card, and the music video. Sections
 * with nothing to show (no lyrics file, no card, no video) are left out.
 */
export default function ArtistReleaseDetail({
  release,
  audioSrcOverride,
  acousticAudioSrc = null,
  acousticCoverSrc = null,
  acousticCardArt: acousticCardArtOverride,
  acousticSpotifyUrl = null,
  acousticAppleMusicUrl = null,
  remixAudioVariants = [],
  remixCardVariants = [],
  instrumentalSrcOverride = null,
  audioIdOverride,
  lyricsUrlOverride,
  meaningUrlOverride,
  showLyricsSection = false,
  showInstrumentalControl = false,
  showCollabRequest = false,
  showStreamingLinks = true,
  hideMusicVideoTab = false,
  invitedName = "",
  invitedEmail = "",
  privateInvitation = false,
  invitationContent,
  onlyAvailableTabs = false,
  listeningRoom = false,
  artistLine,
  onBack,
}: {
  release: ArtistRelease;
  audioSrcOverride?: string;
  acousticAudioSrc?: string | null;
  acousticCoverSrc?: string | null;
  acousticCardArt?: string | null;
  acousticSpotifyUrl?: string | null;
  acousticAppleMusicUrl?: string | null;
  remixAudioVariants?: Array<{ key: string; label: string; title: string; audioSrc: string; coverArt: string; cardArt: string | null }>;
  remixCardVariants?: Array<{ label: string; src: string }>;
  instrumentalSrcOverride?: string | null;
  audioIdOverride?: string;
  lyricsUrlOverride?: string | null;
  meaningUrlOverride?: string | null;
  showLyricsSection?: boolean;
  showInstrumentalControl?: boolean;
  showCollabRequest?: boolean;
  showStreamingLinks?: boolean;
  hideMusicVideoTab?: boolean;
  invitedName?: string;
  invitedEmail?: string;
  privateInvitation?: boolean;
  invitationContent?: React.ReactNode;
  onlyAvailableTabs?: boolean;
  listeningRoom?: boolean;
  artistLine?: string;
  onBack?: () => void;
}) {
  const { activeId, playing, loading, error, currentTime, duration, toggle, play, pause, seek } = useBrandAudio();
  const { playHover, playClick } = useInteractionSound();
  const [lyrics, setLyrics] = useState<LyricsState>({ status: "loading" });
  const [coverViewerOpen, setCoverViewerOpen] = useState(false);
  const [meaning, setMeaning] = useState<string | null>(null);
  const [meaningOpen, setMeaningOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<"about" | "lyrics" | "collectible" | "video" | null>(listeningRoom ? "about" : onlyAvailableTabs ? null : "lyrics");
  const detailTabs = ([
    ["about", "About", listeningRoom],
    ["lyrics", "Lyrics", showLyricsSection || lyrics.status !== "missing"],
    ["collectible", "Collectible", !!release.cardArt || !!acousticAudioSrc || remixCardVariants.length > 0 || remixAudioVariants.length > 0],
    ["video", "Music Video", !hideMusicVideoTab && !!release.videoEmbedUrl],
  ] as const).filter(([key, , available]) => (key !== "video" || (!hideMusicVideoTab && !!release.videoEmbedUrl)) && (!onlyAvailableTabs || available));
  useEffect(() => { if (detailTab && !detailTabs.some(([key]) => key === detailTab)) setDetailTab(onlyAvailableTabs ? null : detailTabs[0]?.[0] || null); }, [detailTab, detailTabs, onlyAvailableTabs]);
  const [collabOpen, setCollabOpen] = useState(false);
  const [collabChoicesOpen, setCollabChoicesOpen] = useState(false);
  const [contributionType, setContributionType] = useState("");
  const [collabInitialMessage, setCollabInitialMessage] = useState("");
  const [collabChoiceNotice, setCollabChoiceNotice] = useState("");
  const [isInstrumental, setIsInstrumental] = useState(false);
  const [isAcoustic, setIsAcoustic] = useState(false);
  const [activeRemixKey, setActiveRemixKey] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const videoFrameRef = useRef<HTMLIFrameElement>(null);
  // Latest toggle for the Space shortcut below (its listener is bound once).
  const togglePlaybackRef = useRef(() => {});
  // Space plays/pauses the song while this view is open. Left alone when
  // Space already means something: typing, a button/link the user tabbed to
  // (where it presses that control), and when another viewer (the
  // collectible card popout) is open on top of this one. A button that's
  // only focused because it was clicked (no :focus-visible) doesn't count.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target && target !== document.body) {
        if (target.isContentEditable || target.closest("textarea, select")) return;
        const control = target.closest("button, a[href], [role='button'], [role='tab']");
        if (control && control.matches(":focus-visible")) return;
        if (target instanceof HTMLInputElement && target.type !== "range") return;
        const dialog = rootRef.current?.closest("[role='dialog']");
        if (dialog && !dialog.contains(target)) return;
      }
      e.preventDefault(); // no page/modal scroll
      togglePlaybackRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const baseId = audioIdOverride || releaseAudioId(release.slug);
  const activeRemix = remixAudioVariants.find(variant => variant.key === activeRemixKey) || null;
  const id = activeRemix ? `${baseId}:remix:${activeRemix.key}` : isAcoustic ? `${baseId}:acoustic` : isInstrumental ? `${baseId}:instrumental` : baseId;
  const mainAudioSrc = audioSrcOverride !== undefined ? audioSrcOverride : releaseAudioSrc(release.slug);
  const acousticSrc = isAcoustic ? acousticAudioSrc : null;
  const audioSrc = activeRemix?.audioSrc || acousticSrc || (isInstrumental && instrumentalSrcOverride ? instrumentalSrcOverride : mainAudioSrc);
  const displayCover = activeRemix?.coverArt || (isAcoustic && acousticCoverSrc ? acousticCoverSrc : release.coverArt);
  const acousticCardArt = acousticCardArtOverride !== undefined
    ? acousticCardArtOverride
    : acousticAudioSrc ? getCardImageUrl(`${release.title} (ACOUSTIC)`) : null;
  const collectibleCardArt = activeRemix?.cardArt || (isAcoustic && acousticCardArt ? acousticCardArt : release.cardArt);
  const activeRemixCardIndex = activeRemix ? remixCardVariants.findIndex(variant => variant.label === activeRemix.label) : -1;
  // In the listening room the song name matches its version button's color.
  const titleTone = listeningRoom
    ? (activeRemix ? "#C4A7FF" : isInstrumental ? "#FF66B8" : isAcoustic ? "#38B6FF" : "#F2EF1D")
    : isAcoustic ? "#38B6FF" : PINK;
  const displayTitle = activeRemix?.title || (isAcoustic ? `${release.title} (ACOUSTIC)` : release.title);
  const nowPlaying = activeRemix
    ? { title: activeRemix.title, artist: release.artist || "CHXNDLER", artwork: displayCover }
    : isAcoustic
    ? { title: `${release.title} (Acoustic)`, artist: release.artist || "CHXNDLER", artwork: displayCover }
    : isInstrumental
      ? { title: `${release.title} (Instrumental)`, artist: release.artist || "CHXNDLER", artwork: displayCover }
      : releaseNowPlaying(release);
  useEffect(() => {
    const playingRemix = remixAudioVariants.find(variant => activeId === `${baseId}:remix:${variant.key}`);
    if (playingRemix) {
      setActiveRemixKey(playingRemix.key);
      setIsAcoustic(false);
      setIsInstrumental(false);
    } else if (activeId === `${baseId}:acoustic` || activeId === baseId || activeId === `${baseId}:instrumental`) {
      setActiveRemixKey(null);
      setIsAcoustic(activeId === `${baseId}:acoustic`);
      setIsInstrumental(activeId === `${baseId}:instrumental`);
    }
  }, [activeId, baseId, remixAudioVariants]);
  togglePlaybackRef.current = () => {
    if (audioSrc) toggle(id, audioSrc, nowPlaying);
  };
  const isActive = activeId === id;
  const isPlaying = isActive && playing;
  const isLoading = isActive && loading;
  const shownTime = isActive ? currentTime : 0;
  const shownDuration = isActive ? duration : 0;
  useEffect(() => {
    if (!onlyAvailableTabs || !playing || !isActive) return;
    videoFrameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "pauseVideo", args: [] }), "https://www.youtube.com");
  }, [isActive, onlyAvailableTabs, playing]);
  useEffect(() => {
    if (!onlyAvailableTabs) return;
    const onVideoMessage = (event: MessageEvent) => {
      if (event.source !== videoFrameRef.current?.contentWindow || !event.origin.includes("youtube.com")) return;
      let message: { event?: string; info?: number };
      try { message = typeof event.data === "string" ? JSON.parse(event.data) : event.data; } catch { return; }
      if (message?.event === "onStateChange" && message.info === 1 && isActive && playing) pause();
    };
    window.addEventListener("message", onVideoMessage);
    return () => window.removeEventListener("message", onVideoMessage);
  }, [isActive, onlyAvailableTabs, pause, playing]);
  const availableAudioVersions: Array<{ key: string; label: string; variant?: (typeof remixAudioVariants)[number] }> = [
    ...(mainAudioSrc ? [{ key: "electric" as const, label: "Electric" }] : []),
    ...(acousticAudioSrc && acousticCoverSrc ? [{ key: "acoustic" as const, label: "Acoustic" }] : []),
    ...remixAudioVariants.map(variant => ({ key: `remix:${variant.key}`, label: variant.label, variant })),
    ...(instrumentalSrcOverride ? [{ key: "instrumental" as const, label: "Instrumental" }] : []),
  ];
  const selectAudioVersion = (acoustic: boolean) => {
    if (acoustic === isAcoustic && !isInstrumental && !activeRemixKey) return;
    setActiveRemixKey(null);
    setIsAcoustic(acoustic);
    setIsInstrumental(false);
    const nextId = acoustic ? `${baseId}:acoustic` : baseId;
    const nextSrc = acoustic ? acousticAudioSrc : mainAudioSrc;
    const nextCover = acoustic && acousticCoverSrc ? acousticCoverSrc : release.coverArt;
    if (nextSrc) play(nextId, nextSrc, acoustic
      ? { title: `${release.title} (Acoustic)`, artist: release.artist || "CHXNDLER", artwork: nextCover }
      : releaseNowPlaying(release));
  };
  const selectInstrumental = () => {
    if (!instrumentalSrcOverride || isInstrumental) return;
    setActiveRemixKey(null);
    setIsInstrumental(true);
    setIsAcoustic(false);
    play(`${baseId}:instrumental`, instrumentalSrcOverride, { title: `${release.title} (Instrumental)`, artist: release.artist || "CHXNDLER", artwork: release.coverArt });
  };
  const selectRemixVersion = (variant: (typeof remixAudioVariants)[number]) => {
    setActiveRemixKey(variant.key);
    setIsAcoustic(false);
    setIsInstrumental(false);
    play(`${baseId}:remix:${variant.key}`, variant.audioSrc, {
      title: variant.title,
      artist: release.artist || "CHXNDLER",
      artwork: variant.coverArt,
    });
  };


  // Same lyrics source the HUD uses (/api/lyrics, see lib/songLyrics.ts).
  useEffect(() => {
    let cancelled = false;
    if (lyricsUrlOverride === null) {
      setLyrics({ status: "missing" });
      return () => { cancelled = true; };
    }
    setLyrics({ status: "loading" });
    const request = (async () => {
      if (typeof lyricsUrlOverride === "string") {
        const asset = await fetch(lyricsUrlOverride);
        if (asset.ok) {
          const content = await asset.text();
          if (content.trim()) return content;
        }
      }
      const fallback = await fetch(`/api/lyrics/${encodeURIComponent(release.slug)}`);
      return fallback.ok ? fallback.json() : null;
    })();
    request
      .then((data) => {
        if (cancelled) return;
        const rawText = typeof data === "string" ? data : typeof data?.content === "string" ? data.content : "";
        const text = rawText.replace(/^\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/gm, "").trim();
        setLyrics(text ? { status: "ready", text } : { status: "missing" });
      })
      .catch(() => {
        if (!cancelled) setLyrics({ status: "missing" });
      });
    return () => {
      cancelled = true;
    };
  }, [release.slug, lyricsUrlOverride]);

  useEffect(() => {
    let cancelled = false;
    setMeaning(null);
    if (!meaningUrlOverride) return () => { cancelled = true; };
    fetch(meaningUrlOverride)
      .then((response) => response.ok ? response.text() : "")
      .then((text) => { if (!cancelled) setMeaning(text.trim() || null); })
      .catch(() => { if (!cancelled) setMeaning(null); });
    return () => { cancelled = true; };
  }, [meaningUrlOverride]);

  const openCoverViewer = () => { playClick(); setCoverViewerOpen(true); };

  return (
    <div ref={rootRef} className={`${onlyAvailableTabs ? "mx-auto w-full max-w-[640px] px-4 sm:px-6" : ""} ${listeningRoom ? `listening-room ${showCollabRequest ? "has-collab" : ""}` : ""}`}>
      {listeningRoom&&detailTabs.length>0&&<nav role="tablist" aria-label="Song details" className="mx-auto mb-3 grid w-full gap-1 rounded-full border border-white/10 bg-transparent p-1 listening-tabs" style={{gridTemplateColumns:`repeat(${detailTabs.length + (onBack ? 1 : 0)}, minmax(0,1fr))`}}>
        {onBack && <button type="button" aria-label="Back to Open for Collab" onClick={onBack} className="listening-back" style={{ color: "rgba(255,255,255,.8)" }}>←</button>}
        {detailTabs.map(([key, label]) => { const tabColor = key === "lyrics" ? "#F2EF1D" : key === "collectible" ? "#38B6FF" : PINK; return <button key={key} type="button" role="tab" aria-selected={detailTab === key} aria-controls={`invitation-panel-${release.slug}`} onClick={() => { if (listeningRoom) playCollabClickSound(); else playClick(); setDetailTab(current => listeningRoom ? key : current === key ? null : key); }} onMouseEnter={playHover} className="rounded-full px-2 py-3 text-[0.62rem] font-black uppercase tracking-[0.12em] transition-all sm:text-xs" style={detailTab === key ? { color: `color-mix(in srgb, ${tabColor} 55%, #fff)`, textShadow: `0 0 .35em ${tabColor}, 0 0 .9em ${tabColor}`, background: `${tabColor}33`, boxShadow: `inset 0 0 0 1px ${tabColor}` } : { color: "rgba(255,255,255,.7)" }}>{label}</button>; })}
      </nav>}
      {onlyAvailableTabs && detailTabs.length > 0 && <nav role="tablist" aria-label="Song details" className="mx-auto mb-5 grid w-full gap-1 rounded-full border border-white/10 bg-black/55 p-1" style={{gridTemplateColumns:`repeat(${detailTabs.length}, minmax(0,1fr))`}}>
        {detailTabs.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={detailTab === key} aria-controls={`invitation-panel-${release.slug}`} onClick={() => { playClick(); setDetailTab(current => current === key ? null : key); }} onMouseEnter={playHover} className="rounded-full px-2 py-3 text-[0.62rem] font-black uppercase tracking-[0.12em] transition-all sm:text-xs" style={detailTab === key ? { color: PINK, background: "rgba(255,62,165,.14)", boxShadow: `inset 0 0 0 1px ${PINK}88` } : { color: "rgba(255,255,255,.7)" }}>{label}</button>)}
      </nav>}
      {/* Cover + title / player / streaming links */}
      <div id={listeningRoom && detailTab === "about" ? `invitation-panel-${release.slug}` : undefined} role={listeningRoom && detailTab === "about" ? "tabpanel" : undefined} className={`grid grid-cols-1 gap-[1.25rem] sm:gap-[2rem] items-center ${listeningRoom ? "listening-hero" : ""} ${listeningRoom && detailTab && detailTab !== "about" ? "listening-tab-content-hidden" : ""}`}>
        {/* Invitation covers open a larger artwork view. */}
        {onlyAvailableTabs || listeningRoom ? (listeningRoom && detailTab && detailTab !== "about" ? null : <div className={`mx-auto w-full ${listeningRoom ? "listening-art-cell min-[901px]:max-w-[min(42rem,74dvh)]" : "max-w-[20.5rem]"}`} style={listeningRoom ? { "--versions-height": availableAudioVersions.length > 3 ? "5.5rem" : availableAudioVersions.length > 1 ? "3.25rem" : "0rem" } as React.CSSProperties : undefined}>
          {listeningRoom ? <TiltSpinCard className="w-full" maxRotateX={24} maxRotateY={24} perspective={1400} style={{ width: "var(--art-width, 100%)" }}>
            {/* Drag any direction to tilt, including up and down by touch. It is already as large as the screen allows, so there is no enlarged view. */}
            <div className="listening-cover listening-artwork relative mx-auto block overflow-hidden rounded-xl border border-white/10 bg-black/40" style={{ aspectRatio: "1 / 1", boxShadow: "0 1.5rem 3rem rgba(0,0,0,.35)" }}>
              <img src={displayCover} alt={`${displayTitle} cover artwork`} className="absolute inset-0 h-full w-full object-contain" data-no-lazy="" draggable={false} />
              <HoloShine travel={15} className="relative aspect-square w-full" />
            </div>
          </TiltSpinCard> : <button
            type="button"
            onClick={openCoverViewer}
            onMouseEnter={playHover}
            aria-haspopup="dialog"
            aria-label={`Enlarge ${release.title} cover artwork`}
            className="group relative mx-auto block w-full max-w-[20.5rem] overflow-hidden rounded-xl border border-white/10 bg-black/40 transition-transform duration-300 hover:scale-[1.02] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff3ea5]"
            style={{ aspectRatio: "1 / 1", boxShadow: `0 0 2.5rem -1rem ${PINK}88` }}
          >
            <img src={displayCover} alt={`${release.title} cover artwork`} className="absolute inset-0 h-full w-full object-cover" data-no-lazy="" draggable={false} />
            <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover:bg-black/20 group-hover:opacity-100 group-active:!opacity-0"><span className="rounded-full bg-white/90 px-4 py-2 text-xs font-bold uppercase tracking-wider text-black">⤢ View Artwork</span></span>
          </button>}
          {listeningRoom && availableAudioVersions.length > 1 && <div className="listening-audio-versions mx-auto mt-1 flex w-full min-w-0 flex-wrap justify-center gap-2 p-1" role="group" aria-label="Audio version">
            {availableAudioVersions.map(version => {
              const isActive = version.variant ? activeRemixKey === version.variant.key : version.key === "instrumental" ? isInstrumental : version.key === "acoustic" ? isAcoustic && !isInstrumental : !activeRemixKey && !isAcoustic && !isInstrumental;
              const tone = version.variant ? "#C4A7FF" : version.key === "acoustic" ? "#38B6FF" : version.key === "instrumental" ? "#FF66B8" : "#F2EF1D";
              const instrumentalDisabled = version.key === "instrumental" && !instrumentalSrcOverride;
              return <button key={version.key} type="button" aria-pressed={isActive} disabled={instrumentalDisabled} onClick={() => { if (version.variant) selectRemixVersion(version.variant); else if (version.key === "instrumental") selectInstrumental(); else selectAudioVersion(version.key === "acoustic"); playCollabClickSound(); }} style={{ "--tone": tone } as React.CSSProperties} className={`listening-version ${isActive ? isPlaying ? "is-playing" : "is-selected" : ""} min-h-9 min-w-0 whitespace-nowrap rounded-full px-1.5 py-1.5 text-[clamp(.58rem,2.6vw,.75rem)] font-extrabold uppercase leading-tight transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-3 disabled:cursor-not-allowed disabled:opacity-40`}>{version.label}</button>;
            })}
          </div>}
        </div>) : <button
          type="button"
          disabled={!audioSrc}
          onClick={() => {
            if (!audioSrc) return;
            playClick();
            toggle(id, audioSrc, nowPlaying);
          }}
          onMouseEnter={playHover}
          aria-label={audioSrc ? `${isPlaying ? "Pause" : "Play"} ${release.title}` : `${release.title} cover art`}
          className={`group relative block w-full max-w-[22rem] mx-auto overflow-hidden rounded-[0.75rem] border border-white/10 bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[0.25rem] ${audioSrc ? "cursor-pointer" : "cursor-default"}`}
          style={{ aspectRatio: "1 / 1", boxShadow: `0 0 2.5rem -1rem ${PINK}88`, outlineColor: PINK }}
        >
          <img
            src={displayCover}
            alt=""
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
            data-no-lazy=""
          />
          {/* Play/pause glyph — shows on hover, and stays while paused. */}
          {audioSrc && <span
            aria-hidden="true"
            className={`absolute inset-0 flex items-center justify-center bg-black/25 transition-opacity duration-200 ${
              isPlaying ? "opacity-0 group-hover:opacity-100" : "opacity-100"
            }`}
          >
            <span className="flex items-center justify-center w-[22%] min-w-[3rem] aspect-square rounded-full bg-black/60 text-white">
              {isPlaying ? (
                <svg viewBox="0 0 24 24" className="w-[45%] h-[45%]" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-[45%] h-[45%] translate-x-[6%]" fill="currentColor">
                  <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />
                </svg>
              )}
            </span>
          </span>}
        </button>}

        {showCollabRequest && <button
          type="button"
          onClick={() => { playCollabClickSound(); setCollabChoiceNotice(""); setCollabChoicesOpen(true); }}
          onMouseEnter={playHover}
          className={`mx-auto -mt-[0.5rem] flex min-h-12 w-full max-w-[22rem] items-center justify-center rounded-full bg-[#ff3ea5] px-6 py-3 text-xs font-black uppercase tracking-[0.12em] text-black transition hover:bg-[#ff66b4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${listeningRoom ? "listening-collab shadow-[0_6px_22px_rgba(255,62,165,.14)]" : "shadow-[0_0_24px_#ff3ea555] hover:shadow-[0_0_30px_#ff3ea577]"}`}
        >Collaborate</button>}

        {showStreamingLinks && !listeningRoom && <div className="mx-auto -mt-1 flex w-full max-w-[22rem] justify-center gap-2" aria-label="Listen on streaming services">
          <a aria-label="Listen on Spotify" title="Spotify" href={release.spotifyUrl || CHXNDLER_SPOTIFY_ARTIST_URL} target="_blank" rel="noreferrer" className="streaming-link streaming-link-spotify"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor"><circle cx="12" cy="12" r="10"/><path d="M6.2 9.2c4.3-1.2 8.6-.8 12 1.2M7.2 12.1c3.5-.9 6.8-.5 9.6 1M8.1 14.8c2.5-.6 4.9-.3 7 .7" fill="none" stroke="#09090c" strokeWidth="1.5" strokeLinecap="round"/></svg><span className="sr-only">Spotify</span></a>
          <a aria-label="Listen on Apple Music" title="Apple Music" href={release.appleMusicUrl || CHXNDLER_APPLE_MUSIC_ARTIST_URL} target="_blank" rel="noreferrer" className="streaming-link streaming-link-apple"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor"><path d="M19 3v12.2a3.8 3.8 0 1 1-2-3.35V7.1l-7 1.55v9.05a3.8 3.8 0 1 1-2-3.35V6.95L19 3Z"/></svg><span className="sr-only">Apple Music</span></a>
        </div>}

        {(instrumentalSrcOverride || showInstrumentalControl) && availableAudioVersions.length <= 1 && (
          <div className={`mx-auto -mt-[0.5rem] w-full max-w-[22rem] ${listeningRoom ? "listening-instrumental" : ""}`}>
            <button
              type="button"
              disabled={!instrumentalSrcOverride}
              title={!instrumentalSrcOverride ? "No instrumental audio file was found for this track." : undefined}
              aria-pressed={isInstrumental}
              onClick={() => isInstrumental ? selectAudioVersion(false) : selectInstrumental()}
              onMouseEnter={playHover}
              className={`inline-flex min-h-[2.5rem] items-center justify-center rounded-full border px-[1rem] py-[0.55rem] text-[0.6875rem] font-extrabold uppercase tracking-[0.14em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[0.15rem] disabled:cursor-not-allowed disabled:opacity-40 ${isInstrumental ? "border-[#ff3ea5] bg-[#ff3ea5] text-black" : "border-white/20 bg-white/[0.04] text-white/80 hover:border-white/45 hover:text-white"}`}
              style={{ outlineColor: PINK }}
            >
              {isInstrumental ? "Play Full Song" : "Instrumental"}
            </button>
          </div>
        )}

        <div className={`min-w-0 w-full mx-auto ${onlyAvailableTabs ? "max-w-[40rem] text-center" : "max-w-[42rem]"} ${listeningRoom ? "listening-info" : ""}`}>
          <h3 className="font-sans mt-[0.25rem] text-[1.5rem] sm:text-[2.25rem] font-bold uppercase leading-tight tracking-[0.015em] break-words" style={{ color: titleTone, textShadow: listeningRoom ? neonGlow(titleTone) : isAcoustic ? "0 0 22px rgba(56,182,255,.22)" : "0 0 22px rgba(255,62,165,.22)" }}>
            {displayTitle}
          </h3>
          {(artistLine !== undefined || !listeningRoom) && <p className="text-[0.6875rem] font-bold tracking-[0.2em] uppercase text-white" style={{ color: "#fff", textShadow: listeningRoom ? "0 0 .6em rgba(255,255,255,.5), 0 2px 8px rgba(0,0,0,.85)" : undefined }}>
            {artistLine !== undefined ? artistLine : privateInvitation ? "CHXNDLER" : `CHXNDLER × ${invitedName?.trim() || "COLLABORATOR"}`}
          </p>}
          {onlyAvailableTabs && <p className="mt-1 text-xs font-semibold uppercase tracking-[.18em] text-white/55">{release.isReleased ? (release.releaseDate ? `Released ${new Date(`${release.releaseDate}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : "Available now") : (release.releaseDate ? `Coming ${new Date(`${release.releaseDate}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : "Unreleased")}</p>}
          {release.oneLiner && !/^Title-based estimate:/i.test(release.oneLiner) && (!listeningRoom || detailTab === "about") && <p className={`mx-auto mt-3 max-w-[34rem] px-3 text-sm leading-6 text-white ${onlyAvailableTabs ? "text-center" : ""}`}>{release.oneLiner}</p>}
          {!listeningRoom && availableAudioVersions.length > 1 && <div className="mt-4 inline-flex flex-wrap items-center justify-center rounded-full border border-white/10 bg-black/35 p-1" role="group" aria-label="Audio version">
            {availableAudioVersions.map(version => {
              const isActive = version.variant ? activeRemixKey === version.variant.key : version.key === "instrumental" ? isInstrumental : version.key === "acoustic" ? isAcoustic && !isInstrumental : !activeRemixKey && !isAcoustic && !isInstrumental;
              const activeStyle = version.variant
                ? "bg-violet-400/20 text-violet-200 shadow-[inset_0_0_0_1px_rgba(196,181,253,.55)]"
                : version.key === "acoustic"
                ? "bg-[#38B6FF]/20 text-[#38B6FF] shadow-[inset_0_0_0_1px_#38B6FF88]"
                : version.key === "instrumental"
                  ? "bg-[#F2EF1D]/15 text-[#F2EF1D] shadow-[inset_0_0_0_1px_#F2EF1D88]"
                  : "bg-[#ff3ea5]/20 text-[#ff3ea5] shadow-[inset_0_0_0_1px_#ff3ea588]";
              const instrumentalDisabled = version.key === "instrumental" && !instrumentalSrcOverride;
              return <button key={version.key} type="button" aria-pressed={isActive} disabled={instrumentalDisabled} title={instrumentalDisabled ? "No instrumental audio file is available for this track." : undefined} onClick={() => { if (version.variant) selectRemixVersion(version.variant); else if (version.key === "instrumental") selectInstrumental(); else selectAudioVersion(version.key === "acoustic"); playClick(); }} className={`min-h-9 rounded-full px-5 py-1.5 text-sm font-extrabold uppercase transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40 ${isActive ? activeStyle : "text-white/60 hover:text-white"}`}>{version.label}</button>;
            })}
          </div>}

          {/* Player */}
          <div className={`mt-5 flex w-full min-w-0 items-center gap-[0.875rem] ${onlyAvailableTabs ? "mx-auto max-w-[34rem] text-left" : ""} ${listeningRoom ? "listening-player flex-col" : ""}`}>
            <button
              type="button"
              disabled={!audioSrc}
              onClick={() => {
                if (!audioSrc) return;
                playClick();
                toggle(id, audioSrc, nowPlaying);
              }}
              onMouseEnter={playHover}
              aria-label={audioSrc ? `${isPlaying ? "Pause" : "Play"} ${release.title}` : `${release.title} audio coming soon`}
              className={`flex-none inline-flex items-center justify-center w-[3.25rem] h-[3.25rem] rounded-full text-black transition-transform duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[0.2rem] ${audioSrc ? "hover:scale-105" : "opacity-45 cursor-not-allowed"}`}
              style={{ background: PINK, outlineColor: PINK }}
            >
              {isLoading ? (
                <span className="block w-[1.25rem] h-[1.25rem] rounded-full border-2 border-black/25 border-t-black animate-spin" />
              ) : isPlaying ? (
                <svg viewBox="0 0 24 24" className="w-[1.375rem] h-[1.375rem]" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-[1.375rem] h-[1.375rem] translate-x-[0.1rem]" fill="currentColor" aria-hidden="true">
                  <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />
                </svg>
              )}
            </button>
            <div className={`flex-1 min-w-0 ${listeningRoom ? "w-full" : ""}`}>
              <div className={`relative flex min-w-0 flex-1 items-center ${listeningRoom ? "h-8 gap-2" : "h-4"}`}>
                {listeningRoom && <span className="flex-none text-base tabular-nums text-white/50">{formatTime(shownTime)}</span>}
                <input
                  type="range"
                  min={0}
                  max={shownDuration || 0}
                  step={0.1}
                  value={Math.min(shownTime, shownDuration || 0)}
                  disabled={!audioSrc || !isActive || shownDuration <= 0}
                  onInput={(e) => seek(Number(e.currentTarget.value))}
                  onChange={(e) => seek(Number(e.currentTarget.value))}
                  aria-label="Seek"
                  className="release-seek relative z-10 w-full min-w-0"
          style={{ background: `linear-gradient(to right, ${PINK} ${shownDuration > 0 ? Math.min(100, (shownTime / shownDuration) * 100) : 0}%, #666 ${shownDuration > 0 ? Math.min(100, (shownTime / shownDuration) * 100) : 0}%)` }}
                />
                {listeningRoom && <span className="flex-none text-base tabular-nums text-white/50">{shownDuration > 0 ? formatTime(shownDuration) : "--:--"}</span>}
              </div>
              {!listeningRoom && <div className="mt-[0.375rem] flex justify-between text-[0.75rem] tabular-nums text-white/50">
                <span>{formatTime(shownTime)}</span>
                <span>{shownDuration > 0 ? formatTime(shownDuration) : "--:--"}</span>
              </div>}
            </div>
          </div>
          {listeningRoom && showStreamingLinks && <nav className="mx-auto mt-1 flex justify-center gap-3" aria-label="Listen on streaming services">
            <a href={(isAcoustic && acousticSpotifyUrl) || release.spotifyUrl || CHXNDLER_SPOTIFY_ARTIST_URL} target="_blank" rel="noreferrer" className="streaming-link streaming-link-spotify" aria-label="Listen on Spotify" title="Spotify"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor"><circle cx="12" cy="12" r="10"/><path d="M6.2 9.2c4.3-1.2 8.6-.8 12 1.2M7.2 12.1c3.5-.9 6.8-.5 9.6 1M8.1 14.8c2.5-.6 4.9-.3 7 .7" fill="none" stroke="#09090c" strokeWidth="1.5" strokeLinecap="round"/></svg></a>
            <a href={(isAcoustic && acousticAppleMusicUrl) || release.appleMusicUrl || CHXNDLER_APPLE_MUSIC_ARTIST_URL} target="_blank" rel="noreferrer" className="streaming-link streaming-link-apple" aria-label="Listen on Apple Music" title="Apple Music"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor"><path d="M19 3v12.2a3.8 3.8 0 1 1-2-3.35V7.1l-7 1.55v9.05a3.8 3.8 0 1 1-2-3.35V6.95L19 3Z"/></svg></a>
          </nav>}
          {!audioSrc && <p className="mt-[0.5rem] text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-white/40">Audio file coming soon</p>}
          {audioSrc && isActive && error && <p className="mt-[0.5rem] text-[0.75rem] text-white/50">{error}</p>}
          {!onlyAvailableTabs&&!listeningRoom&&detailTabs.length>0&&<nav role="tablist" aria-label="Song details" className="mt-5 grid gap-2 rounded-full border border-white/10 bg-black/35 p-1" style={{gridTemplateColumns:`repeat(${detailTabs.length}, minmax(0,1fr))`}}>
            {detailTabs.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={detailTab === key} onClick={() => { playClick(); setDetailTab(key); }} onMouseEnter={playHover} className="rounded-full px-2 py-3 text-[0.62rem] font-black uppercase tracking-[0.12em] transition-all sm:text-xs" style={detailTab === key ? { color: PINK, background: "rgba(255,62,165,.14)", boxShadow: `inset 0 0 0 1px ${PINK}88, 0 0 18px ${PINK}33`, textShadow: `0 0 10px ${PINK}88` } : { color: "rgba(255,255,255,.62)" }}>{label}</button>)}
          </nav>}
        </div>
      </div>

      {invitationContent}

      <MediaViewerModal
        open={coverViewerOpen}
        onClose={() => setCoverViewerOpen(false)}
        label={`${release.title} cover artwork`}
        kind="Cover Art"
        accent={PINK}
        hideHeader
        maxWidthClassName="max-w-[44rem] sm:max-w-[50rem]"
      >
        <img src={displayCover} alt={`${release.title} cover artwork`} className="mx-auto max-h-[75vh] w-full rounded-lg object-contain" />
      </MediaViewerModal>

      {collabChoicesOpen && <div className={`fixed inset-0 z-[110] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center sm:p-5 ${listeningRoom ? "listening-sheet" : ""}`} role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setCollabChoicesOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="collab-options-title" className="listening-sheet-panel w-full max-w-2xl rounded-t-3xl border border-white/10 bg-[#101014] p-5 text-white shadow-2xl sm:rounded-2xl sm:p-7"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-black uppercase tracking-[.2em] text-[#ff3ea5]">{release.title}{isAcoustic ? " · ACOUSTIC" : " · ELECTRIC"}</p><h2 id="collab-options-title" className="mt-2 text-2xl font-black">How would you like to collaborate?</h2>{release.videoConcept && release.collaborationOpportunities?.includes("video") && <p className="mt-2 max-w-xl text-sm leading-6 text-white/65">Video vision: {release.videoConcept}</p>}</div><button type="button" aria-label="Close collaboration options" onClick={() => setCollabChoicesOpen(false)} className="grid shrink-0 h-10 w-10 place-items-center rounded-full border border-white/10 text-xl leading-none text-white/70 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">×</button></div><div className="mt-5 grid gap-2 sm:grid-cols-2">{([["feature", "SING / FEATURE", "Sing or rap a verse, or add a vocal feature.", "Vocals / Feature"], ["remix", "REMIX", "Shape the production, arrangement, or a remix.", "Production / Remix"], ["video", "CREATE MUSIC VIDEO", "Pitch a visual treatment or video collaboration.", "Music Video"]] as const).filter(([key]) => key === "remix" || (!release.isReleased && ((key === "feature" && (release.collaborationOpportunities?.includes("feature") || release.readyForCollab)) || (key === "video" && release.collaborationOpportunities?.includes("video"))))).map(([key, label, description, contribution]) => <button key={label} type="button" onClick={() => { playCollabClickSound(); setContributionType(contribution); setCollabChoiceNotice(""); }} aria-pressed={contributionType === contribution} className={`rounded-xl border p-4 text-left transition ${contributionType === contribution ? "border-[#ff3ea5] bg-[#ff3ea5]/10" : "border-white/10 bg-white/[.03] hover:border-white/25"}`}><span className="flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ color: key === "feature" ? "#ff75ba" : key === "remix" ? "#7dd3fc" : "#c4a1ff", backgroundColor: key === "feature" ? "rgba(255,117,186,.12)" : key === "remix" ? "rgba(125,211,252,.12)" : "rgba(196,161,255,.12)" }}><ContributionIcon type={key} /></span><span className="font-bold" style={{ color: key === "feature" ? "#ff75ba" : key === "remix" ? "#7dd3fc" : "#c4a1ff" }}>{label}</span></span><span className="mt-1 block text-xs leading-5 text-white/60">{description}</span></button>)}</div>{collabChoiceNotice && <p role="status" className="mt-4 rounded-lg border border-[#38B6FF]/25 bg-[#38B6FF]/[.08] p-3 text-sm text-white/80">{collabChoiceNotice}</p>}<div className="mt-5 flex flex-wrap justify-end gap-3"><button type="button" onClick={() => setCollabChoicesOpen(false)} className="rounded-full border border-white/15 px-5 py-3 text-sm font-bold text-white/75">Cancel</button><button type="button" disabled={!contributionType} onClick={() => { playCollabClickSound(); if (!release.databaseId) { setCollabChoiceNotice("This opportunity is not connected to a song request workspace yet. Your choice has not been sent."); return; } setCollabChoicesOpen(false); setCollabOpen(true); }} className="rounded-full bg-[#ff3ea5] px-5 py-3 text-sm font-extrabold text-black disabled:cursor-not-allowed disabled:opacity-40">Continue →</button></div></section></div>}
      {collabOpen && release.databaseId && <CollabRequestForm songId={release.databaseId} title={isAcoustic ? `${release.title} (Acoustic)` : release.title} artwork={displayCover} invitedName={invitedName} invitedEmail={invitedEmail} initialContributionType={contributionType} initialMessage={collabInitialMessage} close={() => setCollabOpen(false)} />}

      {detailTab && !(listeningRoom && detailTab === "about") && <div id={onlyAvailableTabs || listeningRoom ? `invitation-panel-${release.slug}` : undefined} role="tabpanel" className={`mx-auto mt-3 w-full min-h-[9rem] rounded-2xl p-4 sm:p-6 ${listeningRoom && (detailTab === "lyrics" || detailTab === "collectible" || detailTab === "video") ? "border-transparent bg-transparent backdrop-blur-none" : "border border-white/10 bg-black/65 backdrop-blur-md"} ${listeningRoom ? "max-w-none" : "max-w-[640px]"}`}>
          {detailTab === "lyrics" && (showLyricsSection || lyrics.status !== "missing") && (
            <section aria-label="Lyrics" className="min-w-0">
              <h2 className="mb-5 text-center text-xl font-black uppercase tracking-wide text-[#F2EF1D]">{release.title}</h2>
              <div
                id={`lyrics-${release.slug}`}
                className="mt-2"
              >
                <div className="min-h-0 overflow-hidden">
                  <div
                    className={`lyrics-scroll max-h-[28rem] overflow-y-auto overscroll-contain px-[1.25rem] pb-[1.75rem] pt-[0.5rem] text-center sm:px-[2rem] sm:pb-[2.125rem] sm:pt-[0.75rem] ${listeningRoom ? "listening-lyrics !px-3 sm:!px-7" : ""}`}
                    style={listeningRoom ? undefined : {
                      maskImage: "linear-gradient(to bottom, transparent 0, #000 1.5rem, #000 calc(100% - 2.5rem), transparent 100%)",
                      WebkitMaskImage:
                        "linear-gradient(to bottom, transparent 0, #000 1.5rem, #000 calc(100% - 2.5rem), transparent 100%)",
                    }}
                  >
                      {lyrics.status === "loading" ? (
                        <p className="text-[0.9375rem] text-white/40">Loading lyrics…</p>
                      ) : lyrics.status === "missing" ? (
                        <p className="text-[0.9375rem] text-white/50">Lyrics are not available yet.</p>
                      ) : (
                        splitVerses(removeLeadingTitleLine(lyrics.text, release.title)).map((verse, i) => (
                          <p
                            key={i}
                            className={`mx-auto max-w-[42rem] whitespace-pre-line text-[1rem] sm:text-[1.0625rem] [&:not(:last-child)]:mb-[2.125em] ${listeningRoom ? "font-bold text-[#F2EF1D] [text-shadow:0_1px_6px_rgba(0,0,0,.85)]" : "text-[#F2EF1D]/90"} ${i === 0 && verse.toUpperCase() === release.title.toUpperCase() ? "font-bold text-[#F2EF1D]" : ""}`}
                            style={{ lineHeight: 1.9, letterSpacing: "0.012em", ...(i === 0 && verse.toUpperCase() === release.title.toUpperCase() ? { textShadow: "0 0 10px #F2EF1D88" } : {}) }}
                          >
                            {verse.split(/(\[YOUR VERSE\])/gi).map((part, partIndex) => part.toUpperCase() === "[YOUR VERSE]" ? <span key={partIndex} className="font-black tracking-[0.12em] text-[#ff3ea5]" style={{ textShadow: "0 0 7px #ff3ea5, 0 0 18px #ff3ea588" }}>{part}</span> : part)}
                          </p>
                        ))
                      )}
                  </div>
                </div>
              </div>
            </section>
          )}
          {detailTab === "lyrics" && !showLyricsSection && lyrics.status === "missing" && <p className="py-8 text-center text-sm font-bold uppercase tracking-[0.14em] text-white/55">Lyrics coming soon</p>}

          {detailTab === "lyrics" && meaning && !onlyAvailableTabs && (
            <section aria-label="Song meaning" className="min-w-0">
              <button
                type="button"
                onClick={() => setMeaningOpen((open) => !open)}
                onMouseEnter={playHover}
                aria-expanded={meaningOpen}
                className="group inline-flex items-center gap-[0.5rem] rounded-full py-[0.125rem] text-white/50 transition-colors duration-200 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[0.2rem]"
                style={{ outlineColor: PINK }}
              >
                <span className="text-[0.6875rem] font-bold tracking-[0.3em] uppercase">Meaning</span>
                <span className="text-[0.625rem] font-semibold uppercase tracking-[0.15em] text-white/30 group-hover:text-white/60">{meaningOpen ? "Hide" : "Show"}</span>
              </button>
              {meaningOpen && <p className="mt-[0.75rem] max-w-prose whitespace-pre-line text-[0.9375rem] leading-relaxed text-white/80">{meaning}</p>}
            </section>
          )}
          {detailTab === "collectible" && collectibleCardArt && (
            <section aria-label="Collectible card" className="min-w-0">
              <div className={listeningRoom ? "text-center" : undefined}><SectionLabel>Collectible Card</SectionLabel></div>
              {/* Drag to tilt/spin, tap to flip to the card back. Right on the
                  page in the listening room, in a popout everywhere else. */}
              <div className={`mt-[0.75rem] mx-auto flex justify-center ${listeningRoom ? "w-full" : "w-[70%] max-w-[18rem] md:w-full"}`}>
                <CollectibleViewer
                  inline={listeningRoom}
                  src={collectibleCardArt}
                  songTitle={release.title}
                  accent={PINK}
                  activeVariantKey={activeRemixCardIndex >= 0 ? `remix-${activeRemixCardIndex}` : isAcoustic && acousticCardArt ? "acoustic" : "electric"}
                  variants={[
                    ...(release.cardArt ? [{ key: "electric", label: "Electric", src: release.cardArt }] : []),
                    ...(acousticCardArt ? [{ key: "acoustic", label: "Acoustic", src: acousticCardArt }] : []),
                    ...remixCardVariants.map((variant, index) => ({ key: `remix-${index}`, label: variant.label, src: variant.src })),
                  ]}
                />
              </div>
            </section>
          )}
          {detailTab === "collectible" && !collectibleCardArt && <section aria-label={`${release.title} locked collectible`} className="py-5 text-center"><div className="relative mx-auto aspect-[5/7] w-[70%] max-w-[18rem] overflow-hidden rounded-2xl border border-white/15 bg-transparent shadow-[0_1.5rem_4rem_rgba(0,0,.45)]"><img src={getCardImageUrl("BACK")} alt="Back of the CHXNDLER card" className="h-full w-full object-contain"/><div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-center gap-2 bg-black/75 px-4 py-3 text-xs font-black uppercase tracking-[.2em] text-white"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>Locked</div></div></section>}
          {detailTab === "video" && <div className="space-y-5">
            {!onlyAvailableTabs && (release.videoConcept?.trim() || release.videoPlan?.concept?.trim()) && <section className="rounded-xl border border-white/10 bg-white/[.03] p-4"><SectionLabel>VIDEO CONCEPT</SectionLabel><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/75">{release.videoConcept?.trim() || release.videoPlan?.concept?.trim()}</p></section>}
            {!onlyAvailableTabs && (release.videoPlan?.locations || release.videoPlan?.performers) && <section className="grid gap-3 sm:grid-cols-2">{release.videoPlan.locations && <div className="rounded-xl border border-white/10 bg-white/[.03] p-4"><SectionLabel>Locations</SectionLabel><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/75">{release.videoPlan.locations}</p></div>}{release.videoPlan.performers && <div className="rounded-xl border border-white/10 bg-white/[.03] p-4"><SectionLabel>Actors & Performers</SectionLabel><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/75">{release.videoPlan.performers}</p></div>}</section>}
            {release.videoEmbedUrl && <section aria-label="Music video"><SectionLabel>Music Video</SectionLabel><div className="mt-3 w-full overflow-hidden rounded-xl border border-white/10 bg-black" style={{ aspectRatio: "16 / 9" }}><iframe ref={videoFrameRef} src={`${release.videoEmbedUrl}?rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(typeof window === "undefined" ? "" : window.location.origin)}`} title={`${release.title} music video`} allow="encrypted-media; picture-in-picture" referrerPolicy="origin" allowFullScreen loading="lazy" className="h-full w-full" /></div></section>}
            {!release.videoEmbedUrl && <p className="text-sm font-black uppercase tracking-[0.18em] text-[#ff3ea5] drop-shadow-[0_0_12px_rgba(255,62,165,.75)]">No music video yet</p>}
            {showCollabRequest && <div className="grid gap-3">
              <button type="button" onClick={() => { playClick(); setContributionType("Music Video"); setCollabInitialMessage(""); setCollabChoiceNotice(""); setCollabOpen(true); }} className="group flex items-center gap-3 rounded-xl border border-[#ff3ea5] bg-[#ff3ea5] p-4 text-left shadow-[0_0_24px_rgba(255,62,165,.25)] transition hover:-translate-y-0.5 hover:bg-[#ff66b8]"><span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/15 text-black"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/></svg></span><span className="min-w-0 flex-1"><span className="block text-sm font-black uppercase tracking-[.06em] text-[#170d14]">Collaborate as Videographer</span><span className="mt-1 block text-xs leading-5 text-black/75">Help plan or create the music video.</span></span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0 text-black"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
            </div>}
          </div>}
      </div>}


      <style jsx>{`
        @keyframes collab-cover-float{0%,100%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(0,-7px,0) scale(1.012)}}
        @keyframes listening-collab-pulse{0%,100%{scale:1;box-shadow:0 0 20px rgba(255,62,165,.3)}50%{scale:1.025;box-shadow:0 0 32px rgba(255,62,165,.55)}}
        .listening-room{padding-bottom:env(safe-area-inset-bottom)}
        .listening-room [role="tabpanel"]{min-height:min(70svh,42rem)}
        .listening-hero{grid-template-areas:"art info" "art collab" "art note" "art instr";grid-template-columns:minmax(15rem,.95fr) minmax(0,1.05fr);gap:.7rem clamp(1.5rem,4vw,4rem);align-items:center}
        @media(min-width:901px){.listening-hero{min-height:calc(100dvh - 8rem);grid-template-areas:"art ." "art info" "art collab" "art note" "art instr" "art .";grid-template-rows:1fr auto auto auto auto 1fr}.listening-info>p{margin-left:0;padding-left:0}.listening-info>nav{max-width:27rem;margin-left:0}}
        .listening-art-cell{grid-area:art}
        .listening-tab-content-hidden{display:none}
        .listening-artwork{grid-area:art;width:100%;max-width:100%;border-radius:1rem}
        .listening-artwork img{animation:collab-cover-float 5.8s ease-in-out infinite;transform-origin:center;will-change:transform}
        .listening-collab{animation:listening-collab-pulse 2.4s ease-in-out infinite}
        .listening-audio-versions{max-width:20.5rem}
        .listening-version{color:var(--tone);background:color-mix(in srgb,var(--tone) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--tone) 55%,transparent);animation:listening-version-pulse 2.4s ease-in-out infinite}
        .listening-version:hover{filter:brightness(1.2)}
        .listening-version.is-selected{background:color-mix(in srgb,var(--tone) 28%,transparent);box-shadow:inset 0 0 0 1.5px var(--tone)}
        .listening-version.is-playing{color:#fff;background:color-mix(in srgb,var(--tone) 38%,transparent);text-shadow:0 0 4px var(--tone),0 0 12px var(--tone);animation-name:listening-version-neon}
        .listening-version:disabled{animation:none}
        @keyframes listening-version-pulse{0%,100%{scale:1;opacity:.88}50%{scale:1.025;opacity:1}}
        @keyframes listening-version-neon{0%,100%{scale:1;box-shadow:inset 0 0 0 1.5px var(--tone),0 0 8px var(--tone),0 0 18px color-mix(in srgb,var(--tone) 60%,transparent)}50%{scale:1.03;box-shadow:inset 0 0 0 1.5px var(--tone),0 0 14px var(--tone),0 0 32px color-mix(in srgb,var(--tone) 80%,transparent)}}
        .listening-info{grid-area:info;max-width:none;text-align:left}
        .listening-player{max-width:27rem}
        .listening-collab{grid-area:collab;width:94%;max-width:27rem;min-height:3.25rem;margin:.25rem 0 0}
        .listening-note{grid-area:note;margin:.35rem 0 0;text-align:left}
        .listening-instrumental{grid-area:instr}
        .listening-tabs{margin-top:.5rem}
        .listening-tabs .listening-back{display:grid;place-items:center;min-width:0;padding:.5rem .15rem;border:0;border-radius:999px;background:transparent;font-size:1.25rem;font-weight:700;line-height:1;cursor:pointer}
        .listening-lyrics{max-height:none;overflow:visible;overscroll-behavior:auto;mask-image:none!important;-webkit-mask-image:none!important}
        .listening-room .streaming-link:hover{transform:none;box-shadow:none}
        @media(max-width:900px){
          /* The song name, text and streaming links sit just above the track bar; the cover takes the space left over. */
          .listening-room{display:flex;flex-direction:column;box-sizing:border-box;min-height:100dvh}
          .listening-room>:global(*){flex-shrink:0}
          .listening-hero{flex:1 0 auto;grid-template-areas:"art" "info" "instr";grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(17rem,1fr) auto auto;gap:0;justify-items:center}
          .listening-art-cell{--art-width:min(100cqw - 1.5rem,100cqh - var(--versions-height) - 1rem);container-type:size;align-self:stretch;display:flex;flex-direction:column;align-items:center;justify-content:flex-end}
          .listening-audio-versions{width:calc(100% - 1.5rem);max-width:24rem}
          .listening-info{width:100%;max-width:40rem;text-align:center}
          .listening-player{width:min(100%,25rem);margin-left:auto;margin-right:auto}
          .listening-info>p:first-child{margin-left:auto;margin-right:auto}
          .listening-collab{position:fixed;z-index:10001;left:50%;bottom:calc(4.75rem + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(64vw,15rem);max-width:15rem;min-height:2.5rem;padding:.5rem 1rem;margin:0}
          .listening-note{text-align:center}
          .listening-instrumental{margin:0 auto}
          .listening-tabs{margin-top:.25rem}
          .listening-tabs .listening-back{font-size:1.1rem}
          .listening-room{padding-bottom:calc(4.75rem + env(safe-area-inset-bottom))}
          .listening-room.has-collab{padding-bottom:calc(7.75rem + env(safe-area-inset-bottom))}
          .listening-player{position:fixed;z-index:10000;left:0;right:0;bottom:0;box-sizing:border-box;width:100%;max-width:none;flex-direction:row!important;align-items:center;gap:.75rem;margin:0;padding:.6rem 1rem calc(.6rem + env(safe-area-inset-bottom));border-top:1px solid rgba(255,62,165,.34);background:rgba(10,10,15,.97);backdrop-filter:blur(16px)}
          .listening-player>button{width:2.75rem;height:2.75rem}
          .listening-player>div{flex:1;min-width:0}
          /* Collaboration choices: full height above the Collaborate button, ending at the track bar. */
          .listening-sheet{z-index:10002;bottom:calc(4rem + env(safe-area-inset-bottom));padding:0;align-items:stretch}
          .listening-sheet-panel{max-width:none;height:100%;overflow-y:auto;overscroll-behavior:contain;border-radius:0;border-width:0;padding-top:calc(1.25rem + env(safe-area-inset-top))}
        }
        @media(prefers-reduced-motion:reduce){.listening-artwork img,.listening-collab,.listening-version{animation:none;will-change:auto}.listening-version.is-playing{box-shadow:inset 0 0 0 1.5px var(--tone),0 0 12px var(--tone),0 0 26px var(--tone)}}
        @media(max-width:420px){.listening-collab{width:min(62vw,14rem);max-width:14rem}.listening-info h3{font-size:1.5rem}.listening-tabs button{padding:.75rem .25rem;font-size:.58rem;letter-spacing:.08em}}
        .lyrics-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
        }
        .streaming-link { display:inline-flex; align-items:center; justify-content:center; width:2.75rem; height:2.75rem; border:1px solid rgba(255,255,255,.18); border-radius:999px; color:#fff; text-decoration:none; transition:all .2s; }
        .streaming-link-spotify { color:#1ed760; border-color:rgba(30,215,96,.55); background:rgba(30,215,96,.12); }
        .streaming-link-apple { color:#ff5a75; border-color:rgba(255,90,117,.55); background:linear-gradient(135deg,rgba(255,90,117,.16),rgba(196,90,255,.14)); }
        .streaming-link:hover { transform:translateY(-1px) scale(1.05); box-shadow:0 0 16px currentColor; }
        .release-seek {
          display: block;
          width: 100%;
          -webkit-appearance: none;
          appearance: none;
          height: 0.4rem;
          border-radius: 9999px;
          cursor: pointer;
          touch-action: pan-y;
        }
        .listening-room .release-seek, .listening-room .release-seek::-webkit-slider-runnable-track { height: 0.7rem; }
        .listening-room .release-seek::-moz-range-track { height: 0.7rem; }
        .release-seek:disabled {
          cursor: default;
        }
        .release-seek::-webkit-slider-runnable-track {
          height: 0.4rem;
          border-radius: 9999px;
          background: transparent !important;
        }
        .release-seek::-moz-range-track {
          height: 0.4rem;
          border-radius: 9999px;
          background: transparent !important;
        }
        .release-seek::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 0.875rem;
          height: 0.875rem;
          border-radius: 9999px;
          background: #fff;
          opacity: 0;
          transition: opacity 0.15s ease;
        }
        .release-seek:hover::-webkit-slider-thumb,
        .release-seek:focus-visible::-webkit-slider-thumb { opacity: 1; }
        .release-seek::-moz-range-thumb {
          width: 0.875rem;
          height: 0.875rem;
          border: none;
          border-radius: 9999px;
          background: #fff;
          opacity: 0;
          transition: opacity 0.15s ease;
        }
        .release-seek:hover::-moz-range-thumb,
        .release-seek:focus-visible::-moz-range-thumb { opacity: 1; }
      `}</style>
    </div>
  );
}

/** Neon sign glow, with a dark edge so it stays readable over a bright sky video. */
function neonGlow(color: string) {
  return `0 0 4px ${color}, 0 0 14px ${color}cc, 0 0 32px ${color}99, 0 2px 8px rgba(0,0,0,.85)`;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <h4 className="text-[0.6875rem] font-bold tracking-[0.3em] uppercase text-white/50">{children}</h4>;
}
