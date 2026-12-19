"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import ArtistReleaseDetail from "@/components/brand-pitch/ArtistReleaseDetail";
import { BrandAudioProvider, useBrandAudio } from "@/components/brand-pitch/BrandAudioContext";
import MediaViewerModal from "@/components/brand-pitch/MediaViewerModal";
import SkyVideoBackground from "@/components/brand-pitch/SkyVideoBackground";
import { releaseAudioSrc, type ArtistRelease } from "@/components/brand-pitch/artistRelease";
import { COLLAB_CATALOG_FILTERS, COLLAB_PATH, collabSongPath, collabSongTab, filterCollabCatalog, isRemixVersion, isVideoCatalogSong } from "@/lib/collabCatalog.mjs";
import { playCollabClickSound } from "@/components/collab/playCollabClickSound";
import { useInteractionSound } from "@/components/brand-pitch/useInteractionSound";
import CollabRequestForm from "@/components/collab/CollabRequestForm";
import { songCoverPath } from "@/lib/songCover";

const ACOUSTIC_SONG_SLUGS = new Set(["almost-human", "american-dream", "am-i-pretty-when-i-cry", "my-mom-thinks-im-famous", "somebody-too", "who-taught-you-to-love"]);
const remixButtonLabel = (title: string) => /bluma game soundtrack/i.test(title)
  ? "Bluma Game Edition"
  : title.match(/\(([^)]*remix[^)]*)\)\s*$/i)?.[1] || "Remix";
const versionFamilyKey = (title: string) => title
  .replace(/\s*\([^)]*\)\s*$/i, "")
  .replace(/[‘’ʼ`]/g, "'")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const acousticVersionFor = (release: ArtistRelease, songs: ArtistRelease[]) => songs.find(song =>
  song.slug !== release.slug && (
    song.slug.toLowerCase() === `${release.slug.toLowerCase()}-acoustic` ||
    (song.title.toLowerCase().includes("(acoustic)") && versionFamilyKey(song.title) === versionFamilyKey(release.title))
  )
);
type Tab = "collabs" | "video";
type VideoReleaseTab = "released" | "unreleased";
type SelectedItem = {
  id: string;
  release: ArtistRelease;
  coverUrl?: string | null;
  audioUrl?: string;
  instrumentalUrl?: string | null;
  lyricsUrl?: string | null;
  meaningUrl?: string | null;
  backgroundUrl?: string | null;
  backgroundIsVideo?: boolean;
  from: Tab;
};
type ShootingStar = { id: number; left: number; top: number; width: number; thickness: number; duration: number; angle: number; travelX: number; travelY: number; glow: number; headAtStart: boolean };

const TAB_LABELS: Record<Tab, string> = { collabs: "Open for Collab", video: "CHXNDLER" };

function songItem(release: ArtistRelease, from: Tab): SelectedItem {
  return {
    id: `${from}:${release.slug}`,
    from,
    audioUrl: release.audioAvailable === false ? "" : release.audioUrl || releaseAudioSrc(release.slug),
    release,
  };
}

function videoReleaseFilter(song: ArtistRelease): VideoReleaseTab {
  return song.isReleased === true || song.audioStatus === "Released" || song.audioStatus === "Final" ? "released" : "unreleased";
}

function placeholderCover(title: string) {
  const text = title.replace(/[&<>]/g, " ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#21101f"/><stop offset="1" stop-color="#08080b"/></linearGradient></defs><rect width="1000" height="1000" fill="url(#g)"/><circle cx="500" cy="420" r="270" fill="none" stroke="#ff3ea5" stroke-opacity=".25" stroke-width="2"/><text x="500" y="445" fill="#ff3ea5" font-family="Arial,sans-serif" font-size="54" font-weight="700" letter-spacing="8" text-anchor="middle">CHXNDLER</text><text x="500" y="545" fill="#fff" font-family="Arial,sans-serif" font-size="58" font-weight="800" text-anchor="middle">${text.toUpperCase()}</text><text x="500" y="920" fill="#ffffff80" font-family="Arial,sans-serif" font-size="22" letter-spacing="6" text-anchor="middle">COVER ART COMING SOON</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;
}

export default function CollabGallery({
  artistReleases,
  unreleasedSongs,
  invitedSongSlug = null,
  defaultView = "collabs",
  invitedEmail = "",
  invitedArtistName = "",
  musicVideos,
  invitedDisplayName = "",
  canViewFeatures = true,
  showSwitchArtist = false,
  songRoutesEnabled = true,
}: {
  artistReleases: ArtistRelease[];
  unreleasedSongs: ArtistRelease[];
  invitedSongSlug?: string | null;
  defaultView?: "collabs" | "video";
  invitedEmail?: string;
  invitedArtistName?: string;
  musicVideos: Array<{ id: string; song_id: string; public_concept: string; public_status: string; songs?: { title: string; slug: string } }>;
  invitedDisplayName?: string;
  canViewFeatures?: boolean;
  showSwitchArtist?: boolean;
  songRoutesEnabled?: boolean;
}) {
  const pathname = usePathname();
  const isSongPath = pathname?.startsWith(`${COLLAB_PATH}/`);
  const routedRelease = isSongPath && songRoutesEnabled
    ? [...artistReleases, ...unreleasedSongs].find(song => collabSongPath(song.slug) === pathname)
    : undefined;
  if (isSongPath && !routedRelease) return null;

  return (
    <BrandAudioProvider>
      <CollabGalleryContent artistReleases={artistReleases} unreleasedSongs={unreleasedSongs} invitedSongSlug={invitedSongSlug} defaultView={defaultView} invitedEmail={invitedEmail} invitedArtistName={invitedArtistName} musicVideos={musicVideos} invitedDisplayName={invitedDisplayName} canViewFeatures={canViewFeatures} showSwitchArtist={showSwitchArtist} songRoutesEnabled={songRoutesEnabled} routedRelease={routedRelease} />
    </BrandAudioProvider>
  );
}

function CollabGalleryContent({
  artistReleases,
  unreleasedSongs,
  invitedSongSlug,
  defaultView,
  invitedEmail,
  invitedArtistName,
  musicVideos,
  invitedDisplayName,
  canViewFeatures,
  showSwitchArtist,
  songRoutesEnabled,
  routedRelease,
}: {
  artistReleases: ArtistRelease[];
  unreleasedSongs: ArtistRelease[];
  invitedSongSlug: string | null;
  defaultView: "collabs" | "video";
  invitedEmail: string;
  invitedArtistName: string;
  musicVideos: Array<{ id: string; song_id: string; public_concept: string; public_status: string; songs?: { title: string; slug: string } }>;
  invitedDisplayName: string;
  canViewFeatures: boolean;
  showSwitchArtist: boolean;
  songRoutesEnabled: boolean;
  routedRelease?: ArtistRelease;
}) {
  const router = useRouter();
  const [routePending, startRouteTransition] = useTransition();
  const openedSongRef = useRef<{ path: string; tab: Tab } | null>(null);
  const closingDetailRef = useRef(false);
  const routedItem = useMemo(() => {
    if (!routedRelease) return null;
    const openedSong = openedSongRef.current;
    if (openedSong?.path === collabSongPath(routedRelease.slug)) return songItem(routedRelease, openedSong.tab);
    return songItem(routedRelease, routedRelease.slug === invitedSongSlug ? "collabs" : collabSongTab(routedRelease));
  }, [routedRelease, invitedSongSlug]);
  const [category, setCategory] = useState<"features" | "videos">(canViewFeatures && (defaultView !== "video" || musicVideos.length === 0) ? "features" : "videos");
  const [tab, setTab] = useState<Tab>(routedItem?.from || defaultView);
  const [videoReleaseTab, setVideoReleaseTab] = useState<VideoReleaseTab>(routedItem?.from === "video" ? videoReleaseFilter(routedItem.release) : "released");
  const [localSelection, setLocalSelection] = useState<SelectedItem | null>(null);
  const selected = routedItem || localSelection;
  const [activeItemId, setActiveItemId] = useState<string | null>(routedItem?.id || null);
  const [lastRoutedItem, setLastRoutedItem] = useState(routedItem);
  const [galleryMode, setGalleryMode] = useState<"carousel" | "grid">("carousel");
  const [viewportWidth, setViewportWidth] = useState(360);
  const [carouselPosition, setCarouselPosition] = useState<number | null>(null);
  const [carouselRecenter, setCarouselRecenter] = useState(false);
  const [carouselDragOffset, setCarouselDragOffset] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);
  const pointerStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const draggedRef = useRef(false);
  const suppressClickUntilRef = useRef(0);
  const [requestProject, setRequestProject] = useState<string | null>(null);
  const [showOtherIdeaPicker, setShowOtherIdeaPicker] = useState(false);
  const [otherIdeaType, setOtherIdeaType] = useState<"Songwriting" | "Other" | "">("");
  const [returningHome, setReturningHome] = useState(false);
  const [warpActive, setWarpActive] = useState(false);
  const [warpingToGallery, setWarpingToGallery] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [shootingStars, setShootingStars] = useState<ShootingStar[]>([]);
  const openingItemRef = useRef(false);
  const buttonAudioRef = useRef<HTMLAudioElement | null>(null);
  const warpAudioRef = useRef<HTMLAudioElement | null>(null);
  const warpVideoRef = useRef<HTMLVideoElement | null>(null);
  const finishWarpVideoRef = useRef<(() => void) | null>(null);
  const audio = useBrandAudio();
  const { playClick: playCoverOpenSound } = useInteractionSound({ clickKey: "close" });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cancelled = false;
    let spawnTimer: number;
    const removalTimers = new Set<number>();
    const scheduleMeteor = () => {
      if (cancelled) return;
      const id = Date.now() + Math.random();
      const duration = 1450 + Math.random() * 1250;
      const directionX = Math.random() < 0.5 ? -1 : 1;
      const directionY = Math.random() < 0.5 ? -1 : 1;
      const travelX = directionX * (78 + Math.random() * 42);
      const slope = (18 + Math.random() * 20) * Math.PI / 180;
      const travelY = directionY * Math.tan(slope) * Math.abs(travelX) * window.innerWidth / Math.max(1, window.innerHeight);
      const angle = Math.atan2(travelY * window.innerHeight / 100, travelX * window.innerWidth / 100) * 180 / Math.PI;
      const star = {
        id,
        left: travelX < 0 ? 100 + Math.random() * 15 : -15 + Math.random() * 15,
        top: travelY > 0 ? -10 + Math.random() * 20 : 90 + Math.random() * 20,
        width: 130 + Math.random() * 140,
        thickness: 0.8 + Math.random() * 0.9,
        duration,
        angle,
        travelX,
        travelY,
        glow: 0.55 + Math.random() * 0.8,
        headAtStart: travelX < 0,
      };
      setShootingStars(current => [...current, star]);
      const removalTimer = window.setTimeout(() => {
        setShootingStars(current => current.filter(item => item.id !== id));
        removalTimers.delete(removalTimer);
      }, duration + 100);
      removalTimers.add(removalTimer);
      spawnTimer = window.setTimeout(scheduleMeteor, 3600 + Math.random() * 10400);
    };
    spawnTimer = window.setTimeout(scheduleMeteor, 1600 + Math.random() * 4800);
    return () => {
      cancelled = true;
      window.clearTimeout(spawnTimer);
      removalTimers.forEach(window.clearTimeout);
    };
  }, []);

  useEffect(() => {
    const button = new Audio("/audio/button.mp3");
    button.preload = "auto";
    buttonAudioRef.current = button;
    button.load();
    const warp = new Audio("/audio/warp.mp3");
    warp.preload = "auto";
    warp.volume = 0.34;
    warpAudioRef.current = warp;
    warp.load();
    return () => {
      button.pause();
      buttonAudioRef.current = null;
      warp.pause();
      warpAudioRef.current = null;
    };
  }, []);

  function playAndWait(sound: HTMLAudioElement | null, fallbackMs: number) {
    return new Promise<void>(resolve => {
      if (!sound) { resolve(); return; }
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timeout);
        sound.removeEventListener("ended", finish);
        sound.removeEventListener("error", finish);
        resolve();
      };
      const timeout = window.setTimeout(finish, fallbackMs);
      sound.addEventListener("ended", finish, { once: true });
      sound.addEventListener("error", finish, { once: true });
      try {
        sound.currentTime = 0;
        void sound.play().catch(finish);
      } catch { finish(); }
    });
  }

  function playWarpVideoAndWait() {
    const video = warpVideoRef.current;
    if (!video) return Promise.resolve();
    return new Promise<void>(resolve => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timeout);
        video.removeEventListener("ended", finish);
        video.removeEventListener("error", finish);
        video.pause();
        if (finishWarpVideoRef.current === finish) finishWarpVideoRef.current = null;
        resolve();
      };
      finishWarpVideoRef.current = finish;
      const timeout = window.setTimeout(finish, 5000);
      video.addEventListener("ended", finish, { once: true });
      video.addEventListener("error", finish, { once: true });
      try {
        video.currentTime = 0;
        void video.play().catch(finish);
      } catch { finish(); }
    });
  }

  // Leaves the last warp frame covering the page; the caller reveals what's next.
  function playWarpEffect() {
    setWarpActive(true);
    const audioDone = playAndWait(warpAudioRef.current, 4000);
    const videoDone = playWarpVideoAndWait();
    return audioDone.then(() => {
      finishWarpVideoRef.current?.();
      return videoDone;
    });
  }

  async function returnHome() {
    if (returningHome) return;
    setReturningHome(true);
    await playAndWait(buttonAudioRef.current, 900);
    await playWarpEffect();
    router.replace("/");
  }

  const items = useMemo<SelectedItem[]>(() => {
    if (!canViewFeatures || category !== "features") return [];
    const catalog = [...artistReleases, ...unreleasedSongs].filter((song, index, rows) => rows.findIndex(other => other.databaseId === song.databaseId) === index && !isRemixVersion(song));
    const filteredCatalog = filterCollabCatalog(catalog, tab).filter(song => {
      if (tab !== "video") return true;
      if (!isVideoCatalogSong(song) || videoReleaseFilter(song) !== videoReleaseTab) return false;
      return videoReleaseTab === "released" || song.readyForCollab !== true;
    });
    // Alternate versions normally live in the detail tabs. Include the exact
    // recording when opened by URL, so closing still has a cover to center.
    const linkedItem = routedItem || lastRoutedItem;
    if (linkedItem?.from === tab && !filteredCatalog.some(song => song.slug === linkedItem.release.slug) &&
        (tab === "collabs" || videoReleaseFilter(linkedItem.release) === videoReleaseTab)) {
      filteredCatalog.push(linkedItem.release);
    }
    const songs = filteredCatalog.sort((a, b) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true }) || a.slug.localeCompare(b.slug)
    );
    return songs.map(release => songItem(release, tab));
  }, [tab, videoReleaseTab, artistReleases, unreleasedSongs, canViewFeatures, category, routedItem, lastRoutedItem]);
  const acousticSongSlugs = useMemo(() => {
    const slugs = new Set(ACOUSTIC_SONG_SLUGS);
    for (const song of [...artistReleases, ...unreleasedSongs]) {
      const slug = song.slug.toLowerCase();
      if (slug.endsWith("-acoustic")) slugs.add(slug.slice(0, -"-acoustic".length));
      else if (/\s*\(acoustic\)$/i.test(song.title)) {
        const baseTitle = song.title.replace(/\s*\(acoustic\)$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        slugs.add(baseTitle);
      }
    }
    return slugs;
  }, [artistReleases, unreleasedSongs]);
  const activeIndex = Math.max(0, items.findIndex(item => item.id === activeItemId));
  const activeItem = items[activeIndex] || null;
  const activeItemOwnsAudio = !!activeItem && (
    audio.activeId === activeItem.id || audio.activeId === `${activeItem.id}:acoustic` ||
    audio.activeId?.startsWith(`${activeItem.id}:`)
  );
  const collaborationLabel = tab === "collabs"
    ? `CHXNDLER × ${(invitedArtistName.trim() || invitedDisplayName.trim()).toUpperCase() || "YOU"}`
    : activeItem?.release.artist?.trim().toUpperCase() || "CHXNDLER";
  // Leave more breathing room around the square cover on phones so the
  // listening controls and song details remain in view without browser zoom.
  const slideWidth = Math.min(viewportWidth * (viewportWidth <= 600 ? 0.68 : 0.78), 480);
  const carouselStep = slideWidth * 0.62;
  const carouselTrackPosition = items.length > 1 ? carouselPosition ?? items.length + activeIndex : 0;
  const carouselItemSignature = items.map(item => item.id).join("|");
  useEffect(() => {
    closingDetailRef.current = false;
  }, [routedItem]);
  useLayoutEffect(() => {
    if (!routedItem) return;
    setLocalSelection(null);
    setCategory("features");
    setTab(routedItem.from);
    if (routedItem.from === "video") setVideoReleaseTab(videoReleaseFilter(routedItem.release));
    setGalleryMode("carousel");
    setActiveItemId(routedItem.id);
    setLastRoutedItem(routedItem);
    const index = items.findIndex(item => item.id === routedItem.id);
    if (index >= 0) {
      setCarouselRecenter(true);
      setCarouselPosition(items.length + index);
    }
  }, [routedItem, items]);
  useEffect(() => {
    if (!items.length) {
      setCarouselPosition(null);
      return;
    }
    const currentIndex = items.findIndex(item => item.id === (routedItem?.id || activeItemId));
    setCarouselRecenter(true);
    setCarouselPosition(items.length + Math.max(0, currentIndex));
  }, [carouselItemSignature]);
  useLayoutEffect(() => {
    if (!carouselRecenter) return;
    // Commit the no-transition clone jump before restoring the normal slide
    // animation. Both copies are the same song, so the user sees no reset.
    carouselRef.current?.getBoundingClientRect();
    const frame = window.requestAnimationFrame(() => setCarouselRecenter(false));
    return () => window.cancelAnimationFrame(frame);
  }, [carouselRecenter]);
  useEffect(() => {
    const measure = () => setViewportWidth(carouselRef.current?.clientWidth || window.innerWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [galleryMode, items.length]);
  useEffect(() => {
    if (routedItem && activeItemId !== routedItem.id) return;
    if (!items.length) {
      if (routedItem) return;
      setActiveItemId(null);
      return;
    }
    if (!activeItemId || !items.some(item => item.id === activeItemId)) {
      const next = items[0];
      if (next.audioUrl) audio.prepare(next.id, next.audioUrl, { title: next.release.title, artist: next.release.artist || "CHXNDLER", artwork: next.release.coverArt });
      setActiveItemId(next.id);
      setCarouselPosition(items.length);
    } else {
      const active = items.find(item => item.id === activeItemId);
      const variantIsActive = active && audio.activeId?.startsWith(`${active.id}:`);
      if (active?.audioUrl && audio.activeId !== active.id && !variantIsActive) {
        audio.prepare(active.id, active.audioUrl, { title: active.release.title, artist: active.release.artist || "CHXNDLER", artwork: active.release.coverArt });
      }
    }
  }, [items, activeItemId, audio, tab, selected, routedItem]);
  const videoSongs = useMemo(() => {
    const catalog = [...artistReleases, ...unreleasedSongs]
      .filter((song, index, rows) => rows.findIndex(other => other.databaseId === song.databaseId || other.slug === song.slug) === index && !isRemixVersion(song))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true }));
    return catalog.map(release => {
      const project = musicVideos.find(item => item.song_id === release.databaseId || item.songs?.slug === release.slug);
      return {
        release,
        status: release.videoEmbedUrl ? "Video released" : project?.public_status?.trim() || "Visual treatment open",
        concept: project?.public_concept?.trim() || release.videoConcept?.trim() || "",
      };
    });
  }, [artistReleases, unreleasedSongs, musicVideos]);

  useEffect(() => {
    if (!invitedSongSlug) return;
    const release = [...artistReleases, ...unreleasedSongs].find(song => song.slug === invitedSongSlug);
    if (!release || routedItem) return;
    // Same id as the gallery's own entry, so it doesn't load another song over this one.
    const item = songItem(release, "collabs");
    setLocalSelection(item);
    setActiveItemId(item.id);
  }, [invitedSongSlug, artistReleases, unreleasedSongs]);

  const openItem = (item: SelectedItem) => {
    if (openingItemRef.current || routePending) return;
    openingItemRef.current = true;
    const sourcePath = window.location.pathname;
    const songPath = songRoutesEnabled ? collabSongPath(item.release.slug) : null;
    // Start the song first while Safari still considers the cover click a
    // direct user gesture. Web Audio UI sounds can otherwise consume the
    // activation before HTMLMediaElement.play() is requested.
    if (item.audioUrl) {
      const acoustic = audio.activeId === `${item.id}:acoustic`;
      const id = audio.activeId?.startsWith(`${item.id}:`) ? audio.activeId : item.id;
      const acousticRelease = acoustic ? acousticVersionFor(item.release, [...artistReleases, ...unreleasedSongs, ...(item.release.relatedVersions || [])]) : null;
      const src = acoustic ? (acousticRelease?.audioAvailable === false ? "" : acousticRelease?.audioUrl || item.release.acousticAudioUrl || releaseAudioSrc(acousticRelease?.slug || `${item.release.slug}-acoustic`)) : item.audioUrl;
      if (audio.activeId !== id || !audio.isPlaying()) audio.play(id, src, {
        title: acoustic ? `${item.release.title} (Acoustic)` : item.release.title,
        artist: item.release.artist || "CHXNDLER",
        artwork: item.release.coverArt,
      });
    }
    if (songPath) router.prefetch(songPath);
    playCoverOpenSound();
    void playWarpEffect().then(() => {
      openingItemRef.current = false;
      if (window.location.pathname !== sourcePath) { setWarpActive(false); return; }
      setActiveItemId(item.id);
      // Open the song under the warp right away. The route then takes over the
      // same panel, so the gallery never shows while the page is loading.
      setLocalSelection(item);
      window.setTimeout(() => setWarpActive(false), 250);
      if (songPath) {
        openedSongRef.current = { path: songPath, tab: item.from };
        startRouteTransition(() => router.push(songPath, { scroll: false }));
      }
    });
  };

  const closeDetail = () => {
    if (routePending) return;
    setLocalSelection(null);
    if (!routedItem || closingDetailRef.current) return;
    closingDetailRef.current = true;
    if (openedSongRef.current?.path === collabSongPath(routedItem.release.slug)) {
      router.back();
    } else {
      startRouteTransition(() => router.replace(COLLAB_PATH, { scroll: false }));
    }
  };

  // The song's back arrow: warp first, close the song under it, then reveal the gallery.
  const warpToGallery = () => {
    if (openingItemRef.current || routePending) return;
    openingItemRef.current = true;
    const sourcePath = window.location.pathname;
    playCollabClickSound();
    void playWarpEffect().then(() => {
      openingItemRef.current = false;
      if (window.location.pathname === sourcePath) closeDetail();
      setWarpingToGallery(true);
    });
  };
  const songOpen = !!selected;
  useEffect(() => {
    if (!warpingToGallery) return;
    // The longer wait only matters if leaving the song's page stalls.
    const timer = window.setTimeout(() => { setWarpActive(false); setWarpingToGallery(false); }, songOpen ? 4000 : 250);
    return () => window.clearTimeout(timer);
  }, [warpingToGallery, songOpen]);

  const focusItem = (item: SelectedItem, direction?: -1 | 1, shouldPlay = audio.isPlaying()) => {
    if (openingItemRef.current || routePending) return;
    if (shouldPlay && activeItemId !== item.id && item.audioUrl) {
      audio.play(item.id, item.audioUrl, { title: item.release.title, artist: item.release.artist || "CHXNDLER", artwork: item.release.coverArt });
    }
    const targetIndex = items.findIndex(candidate => candidate.id === item.id);
    if (targetIndex >= 0 && items.length > 1) {
      const forward = (targetIndex - activeIndex + items.length) % items.length;
      const delta = direction ?? (forward <= items.length / 2 ? forward : forward - items.length);
      setCarouselPosition(position => (position ?? items.length + activeIndex) + delta);
    }
    setActiveItemId(item.id);
  };
  const moveCarousel = (direction: -1 | 1) => {
    if (!items.length) return;
    const nextIndex = (activeIndex + direction + items.length) % items.length;
    const next = items[nextIndex];
    if (next) focusItem(next, direction);
  };
  const toggleMainPlayback = (item: SelectedItem) => {
    if (!item.audioUrl) return;
    if (item.id === activeItem?.id && activeItemOwnsAudio && audio.activeId && audio.activeId !== item.id && audio.activeId !== `${item.id}:acoustic`) {
      audio.toggle(audio.activeId, item.audioUrl, { title: item.release.title, artist: item.release.artist || "CHXNDLER", artwork: item.release.coverArt });
      return;
    }
    const acoustic = audio.activeId === `${item.id}:acoustic`;
    const id = acoustic ? `${item.id}:acoustic` : item.id;
    const acousticRelease = acoustic ? acousticVersionFor(item.release, [...artistReleases, ...unreleasedSongs, ...(item.release.relatedVersions || [])]) : null;
      const src = acoustic ? (acousticRelease?.audioAvailable === false ? "" : acousticRelease?.audioUrl || item.release.acousticAudioUrl || releaseAudioSrc(acousticRelease?.slug || `${item.release.slug}-acoustic`)) : item.audioUrl;
    audio.toggle(id, src, { title: acoustic ? `${item.release.title} (Acoustic)` : item.release.title, artist: item.release.artist || "CHXNDLER", artwork: item.release.coverArt });
  };

  // Carousel navigation and transport shortcuts work without requiring the
  // carousel itself to be focused. Leave text entry and the seek control to
  // the browser so these shortcuts never interrupt editing or scrubbing.
  useEffect(() => {
    if (category !== "features" || galleryMode !== "carousel") return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true']")) return;

      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (selected || !items.length || items.length < 2) return;
        event.preventDefault();
        moveCarousel(event.key === "ArrowLeft" ? -1 : 1);
        return;
      }

      if ((event.code === "Space" || event.key === " ") && !event.repeat) {
        // Buttons retain their native Space activation (including the player
        // control); elsewhere Space toggles playback without scrolling.
        if (target instanceof HTMLElement && target.closest("button, a, [role='button']")) return;
        event.preventDefault();
        if (audio.playing) audio.pause();
        else if (activeItem?.audioUrl) toggleMainPlayback(activeItem);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [category, galleryMode, selected, items, activeItem, audio, activeIndex, moveCarousel, toggleMainPlayback]);

  const availableVersionSongs = [...artistReleases, ...unreleasedSongs, ...(selected?.release.relatedVersions || [])]
    .filter((song, index, rows) => rows.findIndex(other => other.slug === song.slug) === index);
  const selectedFamilyKey = selected ? versionFamilyKey(selected.release.title) : "";
  const acousticRelease = selected
    ? acousticVersionFor(selected.release, availableVersionSongs)
    : null;
  const selectedAcousticAudioSrc = selected && acousticRelease?.audioAvailable !== false
    ? acousticRelease?.audioUrl || selected.release.acousticAudioUrl || (
      acousticSongSlugs.has(selected.release.slug.toLowerCase())
        ? releaseAudioSrc(acousticRelease?.slug || `${selected.release.slug}-acoustic`)
        : null
    )
    : null;
  const selectedAcousticCover = selected && selectedAcousticAudioSrc
    ? acousticRelease?.coverArt || (selected.release.acousticAudioUrl
      ? selected.release.coverArt
      : songCoverPath(`${selected.release.slug}-acoustic`, `${selected.release.title} (ACOUSTIC)`))
    : null;
  const remixAudioVariants = selected
    ? availableVersionSongs
      .filter(song => song.slug !== selected.release.slug && isRemixVersion(song) && versionFamilyKey(song.title) === selectedFamilyKey && song.audioAvailable !== false)
      .map(song => ({
        key: song.slug,
        label: remixButtonLabel(song.title),
        title: song.title,
        audioSrc: song.audioUrl || releaseAudioSrc(song.slug),
        coverArt: song.coverArt,
        cardArt: song.cardArt,
      }))
    : [];
  // A remix's card can be ready before its audio is, so cards don't depend on the playable versions.
  const remixCardVariants = selected
    ? availableVersionSongs
      .filter(song => song.slug !== selected.release.slug && song.cardArt && isRemixVersion(song) && versionFamilyKey(song.title) === selectedFamilyKey)
      .map(song => ({ label: remixButtonLabel(song.title), src: song.cardArt! }))
    : [];

  const modalBackground = selected?.backgroundUrl ? (
    <div className="collab-modal-background">
      {selected.backgroundIsVideo ? (
        <video src={selected.backgroundUrl} autoPlay muted loop playsInline />
      ) : (
        <img src={selected.backgroundUrl} alt="" />
      )}
      <div className="collab-modal-scrim" />
    </div>
  ) : selected?.release.skyVideoUrl ? (
    <SkyVideoBackground url={selected.release.skyVideoUrl} />
  ) : undefined;

  return (
    <main className="collab-page">
      <div className="collab-shooting-stars" aria-hidden="true">{shootingStars.map(star => <span key={star.id} className={`collab-shooting-star${star.headAtStart ? " head-left" : ""}`} style={{ left: `${star.left}%`, top: `${star.top}%`, width: `${star.width}px`, animationDuration: `${star.duration}ms`, "--meteor-angle": `${star.angle}deg`, "--meteor-x": `${star.travelX}vw`, "--meteor-y": `${star.travelY}vh`, "--meteor-glow": star.glow, "--meteor-thickness": `${star.thickness}px` } as CSSProperties} />)}</div>
      {/* Portaled so the warp also covers the open song, which is portaled too. */}
      {mounted && createPortal(<video ref={warpVideoRef} muted playsInline preload="auto" aria-hidden="true" style={{ objectPosition: "38% center" }} className={`pointer-events-none fixed inset-0 h-full w-full object-cover transition-opacity duration-150 ${warpActive ? "z-[10000] opacity-100" : "-z-10 opacity-0"}`}><source src="/skies/lightspeed.mp4" type="video/mp4" /></video>, document.body)}
      <header className="collab-heading">
        <button type="button" className="collab-wordmark" onClick={() => void returnHome()} disabled={returningHome}>{returningHome ? "PREPARING WARP" : "THE HEARTVERSE"}</button>
        {category === "features" && <div className="collab-tabs" role="tablist" aria-label="Music feature filters">
          {COLLAB_CATALOG_FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              data-tab={value}
              aria-selected={tab === value}
              onClick={() => {
                playCollabClickSound();
                closeDetail();
                setTab(value as Tab);
              }}
            >
              {TAB_LABELS[value]}
            </button>
          ))}
        </div>}
        {showSwitchArtist && <button type="button" onClick={async () => { await fetch("/api/collab/logout", { method: "POST" }); window.location.assign("/collab"); }} className="collab-switch rounded-full border border-white/15 px-3 py-2 text-xs font-semibold tracking-normal text-white/65 transition hover:border-[#FD52AF]/50 hover:text-white">Switch artist</button>}
      </header>

      {category === "features" && tab === "video" && <div className="collab-release-tabs" role="tablist" aria-label="Video needed release status">
        {([ ["released", "Released"], ["unreleased", "Unreleased"] ] as const).map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={videoReleaseTab === value} onClick={() => { playCollabClickSound(); setVideoReleaseTab(value); }}>{label}</button>)}
      </div>}

      {category === "videos" && <section className="collab-video-opportunities" aria-label="Music video ideas for every song">
        <div><p className="collab-video-kicker">MUSIC VIDEOS</p><h2>Bring any song to life.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">Explore the songs, their visual concepts, and the kind of feeling each video could bring to life.</p></div>
        <div className="collab-video-grid">{videoSongs.map(({ release, status, concept }) => <article className="collab-video-card" key={release.slug}>
          <img src={release.coverArt || placeholderCover(release.title)} alt={`${release.title} artwork`} />
          <div><span className="collab-video-status">{status}</span><h3>{release.title}</h3>
            {release.oneLiner && <><p className="collab-video-kicker !mb-1 !text-[.58rem]">SONG CONTEXT</p><p>{release.oneLiner}</p></>}
            <p className="collab-video-kicker !mb-1 !mt-4 !text-[.58rem]">VIDEO CONCEPT</p><p>{concept || `The visual direction is open. Pitch a story, mood, or visual world that fits ${release.title}.`}</p>
            <div className="mt-4 flex flex-wrap gap-2 text-[.62rem] font-bold uppercase tracking-wider text-white/55"><span className="rounded-full border border-white/10 px-2.5 py-1">{release.isReleased ? "Released song" : "Unreleased song"}</span>{release.releaseDate && <span className="rounded-full border border-white/10 px-2.5 py-1">Release · {new Date(`${release.releaseDate}T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span>}</div>
            {release.audioUrl && <audio className="mt-4 w-full" controls preload="none" src={release.audioUrl} aria-label={`Preview ${release.title}`} />}
          </div>
        </article>)}</div>
      </section>}

      {category === "features" && (items.length ? (
        <section className="collab-discovery" aria-label={`${TAB_LABELS[tab]} song collection`}>
          {galleryMode === "carousel" ? <>
            <div className="collab-carousel-shell">
              {items.length > 1 && <button type="button" className="collab-arrow collab-arrow-left" onClick={() => { playCollabClickSound(); moveCarousel(-1); }} aria-label="Previous song">‹</button>}
              <div
                className="collab-carousel-viewport" ref={carouselRef} tabIndex={0} aria-label="Song carousel. Use left and right arrow keys to change songs."
                onDragStart={event => event.preventDefault()}
                onPointerDown={event => {
                  if (!event.isPrimary || event.button !== 0) return;
                  pointerStartRef.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
                  draggedRef.current = false;
                  // Keep a tap targeted at the artwork button while capturing drag events.
                  const target = event.target instanceof Element ? event.target.closest("button") : null;
                  (target || event.currentTarget).setPointerCapture(event.pointerId);
                }}
                onPointerMove={event => { const start = pointerStartRef.current; if (!start || start.pointerId !== event.pointerId) return; const deltaX = event.clientX - start.x; const deltaY = event.clientY - start.y; if (Math.abs(deltaX) > 6 && Math.abs(deltaX) > Math.abs(deltaY) * 1.1) { draggedRef.current = true; setCarouselDragOffset(Math.max(-carouselStep * 0.95, Math.min(carouselStep * 0.95, deltaX))); } }}
                onPointerUp={event => { const start = pointerStartRef.current; if (!start || start.pointerId !== event.pointerId) return; pointerStartRef.current = null; const deltaX = event.clientX - start.x; const deltaY = event.clientY - start.y; if (Math.abs(deltaX) > carouselStep * 0.2 && Math.abs(deltaX) > Math.abs(deltaY) * 1.1) { draggedRef.current = true; suppressClickUntilRef.current = Date.now() + 700; moveCarousel(deltaX < 0 ? 1 : -1); window.setTimeout(() => { draggedRef.current = false; }, 700); } else { draggedRef.current = false; } setCarouselDragOffset(0); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
                onPointerCancel={event => { pointerStartRef.current = null; draggedRef.current = false; setCarouselDragOffset(0); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
              >
                <div className="collab-carousel-track" onTransitionEnd={event => {
                  if (event.target !== event.currentTarget) return;
                  if (items.length < 2) return;
                  if (carouselPosition === null || items.length < 2) return;
                  if (carouselTrackPosition >= items.length * 2) {
                    setCarouselRecenter(true);
                    setCarouselPosition(position => position === null ? null : position - items.length);
                  } else if (carouselTrackPosition < items.length) {
                    setCarouselRecenter(true);
                    setCarouselPosition(position => position === null ? null : position + items.length);
                  }
                }} style={{ transform: `translate3d(${viewportWidth / 2 - slideWidth / 2 - carouselTrackPosition * carouselStep + carouselDragOffset}px, 0, 0)`, transition: carouselRecenter ? "none" : carouselDragOffset !== 0 ? "none" : undefined }}>
                  {items.length > 1 ? [...items, ...items, ...items].map((item, virtualIndex) => {
                    const isActive = virtualIndex === carouselTrackPosition;
                    const distance = Math.abs(virtualIndex - carouselTrackPosition);
                    const image = item.release.coverArt || placeholderCover(item.release.title);
                    return <article key={`${virtualIndex}-${item.id}`} className={`collab-carousel-slide${isActive ? " is-active" : ""}`} style={{ width: `${slideWidth}px`, marginRight: `${-slideWidth * .38}px`, zIndex: 20 - distance, opacity: 1, filter: `brightness(${distance === 0 ? 1 : distance === 1 ? .76 : .62})`, transform: `scale(${distance === 0 ? 1 : distance === 1 ? .87 : .76})` }}>
                      <button type="button" className="collab-artwork-open" onClick={event => { if (draggedRef.current || Date.now() < suppressClickUntilRef.current) { event.preventDefault(); return; } if (!isActive) { focusItem(item); return; } openItem(item); }} aria-label={isActive ? `Open details for ${item.release.title}` : `Center ${item.release.title}`}>
                        <img src={image} alt={`${item.release.title} cover artwork`} loading={distance <= 1 ? "eager" : "lazy"} fetchPriority={distance === 0 ? "high" : "auto"} onError={event => { const img = event.currentTarget; if (item.release.cardArt && img.dataset.cardFallback !== "true") { img.dataset.cardFallback = "true"; img.src = item.release.cardArt; } else if (img.dataset.genericFallback !== "true") { img.dataset.genericFallback = "true"; img.src = "/covers/CHXNDLER.webp"; } else { img.onerror = null; img.src = placeholderCover(item.release.title); } }} />
                      </button>
                    </article>;
                  }) : items.map((item, index) => <article key={item.id} className={`collab-carousel-slide${index === activeIndex ? " is-active" : ""}`} style={{ width: `${slideWidth}px`, marginRight: `${-slideWidth * .38}px`, filter: index === activeIndex ? "brightness(1)" : "brightness(.76)", opacity: 1, transform: `scale(${index === activeIndex ? 1 : .87})` }}><button type="button" className="collab-artwork-open" onClick={() => { if (!draggedRef.current) openItem(item); }} aria-label={`Open details for ${item.release.title}`}><img src={item.release.coverArt || placeholderCover(item.release.title)} alt={`${item.release.title} cover artwork`} /></button></article>)}
                </div>
              </div>
              {items.length > 1 && <button type="button" className="collab-arrow collab-arrow-right" onClick={() => { playCollabClickSound(); moveCarousel(1); }} aria-label="Next song">›</button>}
            </div>
            <p className="collab-carousel-count">{String(activeIndex + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</p>
            {activeItem && <button type="button" className="collab-explore-song" onClick={() => openItem(activeItem)}>EXPLORE SONG <span aria-hidden="true">↗</span></button>}
            {activeItem && <div className="collab-song-info" key={activeItem.id}>
              <h1>{activeItem.release.title}{tab === "collabs" && audio.activeId === `${activeItem.id}:acoustic` ? " (ACOUSTIC)" : ""}</h1>
              {collaborationLabel && <p className="collab-song-artist">{collaborationLabel}</p>}
              {activeItem.audioUrl && <div className="collab-mini-player">
                <button type="button" onClick={() => toggleMainPlayback(activeItem)} aria-label={audio.playing && activeItemOwnsAudio ? "Pause song" : "Play song"}>{audio.playing && activeItemOwnsAudio ? "Ⅱ" : "▶"}</button>
                <div className="collab-mini-track">
                <span>{formatTime(activeItemOwnsAudio ? audio.currentTime : 0)}</span>
                <span className="collab-mini-seek"><span aria-hidden="true" style={{ background: `linear-gradient(to right, #ff3ea5 0%, #ff3ea5 ${(activeItemOwnsAudio && audio.duration > 0) ? Math.min(100, audio.currentTime / audio.duration * 100) : 0}%, #34343a ${(activeItemOwnsAudio && audio.duration > 0) ? Math.min(100, audio.currentTime / audio.duration * 100) : 0}%, #34343a 100%)` }}/><input aria-label="Song playback position" type="range" min="0" max={activeItemOwnsAudio ? Math.max(1, audio.duration) : 1} value={activeItemOwnsAudio ? Math.min(audio.currentTime, Math.max(1, audio.duration)) : 0} onChange={event => { if (activeItemOwnsAudio) audio.seek(Number(event.target.value)); }} /></span>
                <span>{activeItemOwnsAudio && audio.duration > 0 ? formatTime(audio.duration) : "--:--"}</span>
                </div>
              </div>}
            </div>}
          </> : <>
            <div className="collab-grid-tools"><span>{String(activeIndex + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</span><button type="button" onClick={() => setGalleryMode("carousel")} aria-label="Return to carousel">◉</button></div>
            <div className="collab-grid" aria-label={TAB_LABELS[tab]}>{items.map((item, index) => <button className={`collab-cover collab-cover-${index % 7}`} key={item.id} onClick={() => { focusItem(item, undefined, false); openItem(item); }} aria-label={`Open ${item.release.title}`}><img src={item.release.coverArt || placeholderCover(item.release.title)} alt={`${item.release.title} cover art`} loading="lazy" /></button>)}</div>
          </>}
        </section>
      ) : (
        <div className="collab-empty">
          <p>NO SONGS IN THIS VIEW YET.</p>
        <span>{tab === "collabs" ? "No songs are currently marked Ready for Collab." : videoReleaseTab === "unreleased" ? "No unreleased songs are available." : "No released songs are available."}</span>
        </div>
      ))}

      {category === "features" && tab === "collabs" && <div className="collab-extra-cta"><button type="button" onClick={() => { playCollabClickSound(); setOtherIdeaType(""); setShowOtherIdeaPicker(true); }}>Have something else in mind? <span aria-hidden="true">↗</span></button></div>}

      {showOtherIdeaPicker && <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-5" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) { setShowOtherIdeaPicker(false); setOtherIdeaType(""); } }}><section role="dialog" aria-modal="true" aria-labelledby="other-idea-title" className="max-h-[92dvh] w-full max-w-[48rem] overflow-y-auto rounded-t-3xl border border-white/[.12] bg-[#101014] px-5 pb-6 pt-6 text-white shadow-2xl sm:rounded-3xl sm:px-9 sm:pb-8 sm:pt-8"><header className="mb-6 text-center sm:mb-7"><img src="/elements/logo.webp" alt="CHXNDLER" className="mx-auto mb-4 h-14 w-52 object-contain"/><h2 id="other-idea-title" className="text-2xl font-black leading-tight tracking-tight sm:text-3xl"><span className="block">COLLABORATE ON</span><span className="mt-1 block text-[#ff3ea5]">SOMETHING ELSE</span></h2><p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-white/60">Choose how you&apos;d like to collaborate. You don&apos;t need to choose an existing song.</p></header><div className="grid gap-3 sm:grid-cols-2"><button type="button" aria-pressed={otherIdeaType === "Songwriting"} onClick={() => setOtherIdeaType("Songwriting")} className={otherIdeaType === "Songwriting" ? "rounded-xl border border-[#ff3ea5] bg-[#ff3ea5]/10 p-4 text-left" : "rounded-xl border border-white/10 bg-white/[.03] p-4 text-left hover:border-white/25"}><span aria-hidden="true" className="mb-3 inline-grid h-10 w-10 place-items-center rounded-xl bg-[#ff3ea5]/10 text-[#ff3ea5]"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path strokeLinecap="round" strokeLinejoin="round" d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></span><span className="block font-bold text-white">Write a song from scratch</span><span className="mt-1 block text-xs leading-5 text-white/55">Share a songwriting idea for something new.</span></button><button type="button" aria-pressed={otherIdeaType === "Other"} onClick={() => setOtherIdeaType("Other")} className={otherIdeaType === "Other" ? "rounded-xl border border-[#ff3ea5] bg-[#ff3ea5]/10 p-4 text-left" : "rounded-xl border border-white/10 bg-white/[.03] p-4 text-left hover:border-white/25"}><span aria-hidden="true" className="mb-3 inline-grid h-10 w-10 place-items-center rounded-xl bg-[#ff3ea5]/10 text-[#ff3ea5]"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path strokeLinecap="round" strokeLinejoin="round" d="M9 18h6m-5 4h4m-2-20a7 7 0 0 0-4 12.75c.8.55 1 1.15 1 1.75h6c0-.6.2-1.2 1-1.75A7 7 0 0 0 12 2Z"/></svg></span><span className="block font-bold text-white">Explain a concept</span><span className="mt-1 block text-xs leading-5 text-white/55">Describe your idea, story, or creative direction.</span></button></div><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => { setShowOtherIdeaPicker(false); setOtherIdeaType(""); }} className="rounded-full border border-white/15 px-5 py-3 text-sm font-bold text-white/70">Cancel</button><button type="button" disabled={!otherIdeaType} onClick={() => setShowOtherIdeaPicker(false)} className="rounded-full bg-[#ff3ea5] px-5 py-3 text-sm font-extrabold text-black disabled:opacity-40">Continue →</button></div></section></div>}
      {!showOtherIdeaPicker && otherIdeaType && <CollabRequestForm songId="" title={otherIdeaType === "Songwriting" ? "A NEW SONG" : "YOUR CONCEPT"} artwork="" invitedName={invitedArtistName || invitedDisplayName} invitedEmail={invitedEmail} initialContributionType={otherIdeaType} initialMessage={otherIdeaType === "Songwriting" ? "I’d like to write a song from scratch. Here’s my idea: " : "I’d like to explain a concept: "} close={() => setOtherIdeaType("")} />}

      {selected && (
        <MediaViewerModal
          open
          onClose={closeDetail}
          onCloseSound={playCollabClickSound}
          label={selected.release.title}
          kind={TAB_LABELS[selected.from]}
          hideHeader
          accent="#ff3ea5"
          maxWidthClassName="max-w-none"
          mobileFullScreen
          fullHeight
          background={modalBackground}
        >
          {/* Side padding keeps the tabs clear of the close button. */}
          <div className="min-[901px]:mx-auto min-[901px]:max-w-[90rem] min-[901px]:px-[4.5rem] min-[901px]:py-[1.5rem]">
            <ArtistReleaseDetail
              key={selected.id}
              release={selected.release}
              audioSrcOverride={selected.release.audioAvailable === false ? "" : selected.audioUrl}
              audioIdOverride={selected.id}
              lyricsUrlOverride={undefined}
              showLyricsSection={false}
              meaningUrlOverride={null}
              showCollabRequest={selected.from === "collabs"}
              showStreamingLinks={selected.release.isReleased === true}
              hideMusicVideoTab={selected.from === "collabs"}
              listeningRoom
              onBack={warpToGallery}
              artistLine={selected.from === "collabs" ? `CHXNDLER × ${(invitedArtistName.trim() || invitedDisplayName.trim()).toUpperCase() || "YOU"}` : selected.release.artist?.trim() || "CHXNDLER"}
              acousticAudioSrc={selectedAcousticAudioSrc}
              acousticCoverSrc={selectedAcousticCover}
              acousticCardArt={acousticRelease?.cardArt || null}
              acousticSpotifyUrl={acousticRelease?.spotifyUrl || (selected.release.slug === "am-i-pretty-when-i-cry" ? "https://open.spotify.com/track/2lIt1mLY1ZLYIUtRyZJoNG" : null)}
              acousticAppleMusicUrl={acousticRelease?.appleMusicUrl || (selected.release.slug === "am-i-pretty-when-i-cry" ? "https://music.apple.com/us/album/am-i-pretty-when-i-cry-acoustic/6802125844?i=6802125845" : null)}
              remixAudioVariants={remixAudioVariants}
              remixCardVariants={remixCardVariants}
              invitedName={invitedArtistName || invitedDisplayName || "YOU"}
              invitedEmail={invitedEmail}
            />
          </div>
        </MediaViewerModal>
      )}

      {requestProject && (() => {
        const project = musicVideos.find(item => item.id === requestProject);
        const song = project && [...artistReleases, ...unreleasedSongs].find(item => item.databaseId === project.song_id);
        return project && song ? <CollabRequestForm songId={project.song_id} title={song.title} artwork={song.coverArt} invitedName={invitedArtistName || invitedDisplayName} invitedEmail={invitedEmail} initialContributionType="Music Video" videoProjectId={project.id} close={() => setRequestProject(null)} /> : null;
      })()}

      <style jsx>{`
        .collab-page{position:relative;isolation:isolate;min-height:100vh;overflow-x:clip;background:transparent;color:#fff;--page-x:clamp(1rem,3vw,3rem);padding:0 var(--page-x);padding-bottom:1.5rem;}
        .collab-page::before{content:"";position:fixed;inset:0;z-index:-2;background:#08080b url('/elements/chxndler-studio-background.webp') center top / cover no-repeat;pointer-events:none}
        .collab-shooting-stars{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none}
        .collab-shooting-star{position:absolute;display:block;height:var(--meteor-thickness);border-radius:999px;opacity:0;background:linear-gradient(90deg,transparent 0%,rgba(198,220,255,.04) 48%,rgba(218,234,255,.5) 84%,#fff 100%);box-shadow:0 0 calc(3px * var(--meteor-glow)) rgba(218,235,255,.58),0 0 calc(8px * var(--meteor-glow)) rgba(135,184,255,.4);transform-origin:right center;filter:drop-shadow(0 0 2px rgba(177,212,255,.62));mix-blend-mode:screen;will-change:transform,opacity;animation:collabMeteorTravel linear forwards}
        .collab-shooting-star.head-left{background:linear-gradient(90deg,#fff 0%,rgba(232,243,255,.68) 12%,rgba(215,232,255,.08) 52%,transparent 100%);transform-origin:left center}
        .collab-shooting-star::before{content:"";position:absolute;inset:-1px 0;border-radius:inherit;background:inherit;filter:blur(2px);opacity:.48}
        .collab-shooting-star::after{content:"";position:absolute;right:-1px;top:50%;width:2px;height:2px;border-radius:50%;background:#fff;box-shadow:0 0 3px 1px rgba(235,245,255,.88),0 0 8px 2px rgba(145,195,255,.58),0 0 15px 3px rgba(107,164,255,.26);transform:translateY(-50%)}
        .collab-shooting-star.head-left::after{right:auto;left:-1px}
        @keyframes collabMeteorTravel{0%{opacity:0;transform:translate3d(0,0,0) rotate(var(--meteor-angle))}4%{opacity:.85}12%{opacity:1}56%{opacity:.78}82%{opacity:.24}100%{opacity:0;transform:translate3d(var(--meteor-x),var(--meteor-y),0) rotate(var(--meteor-angle))}}
        @media(prefers-reduced-motion:reduce){.collab-shooting-stars{display:none}}
        /* The bar stays at the top of the screen: wordmark over tabs on phones, side by side when there is room. */
        .collab-heading{position:sticky;z-index:50;top:0;display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:.55rem .5rem;margin:0 calc(-1 * var(--page-x)) 1.1rem;padding:max(.65rem,env(safe-area-inset-top)) var(--page-x) .6rem;border-bottom:1px solid rgba(255,62,165,.34);background:rgba(10,10,15,.96);backdrop-filter:blur(16px);color:#ff3ea5;font-size:.7rem;font-weight:800;letter-spacing:.28em}
        .collab-wordmark{grid-column:2;white-space:nowrap}
        .collab-switch{grid-column:3;grid-row:1;justify-self:end;white-space:nowrap}
        .collab-heading .collab-tabs{grid-column:1 / -1;grid-row:2;width:100%}
        @media(max-width:520px){.collab-heading:has(.collab-switch) .collab-wordmark{grid-column:1 / 3;justify-self:start}}
        @media(min-width:1080px){.collab-heading{grid-template-columns:minmax(0,1fr) minmax(0,32rem) minmax(0,1fr);gap:1.5rem}.collab-wordmark{grid-column:1;justify-self:start}.collab-heading .collab-tabs{grid-column:2;grid-row:1}}
        .collab-extra-cta{max-width:1600px;margin:1rem auto 0;display:flex;justify-content:center}
        .collab-extra-cta a,.collab-extra-cta button{display:inline-flex;align-items:center;gap:.4rem;border:0;border-radius:0;padding:.3rem;background:transparent;color:#ff77bb;text-decoration:none;font-size:.82rem;font-weight:600;letter-spacing:.025em;text-transform:none;transition:color .2s,transform .2s;box-shadow:none;cursor:pointer}
        .collab-extra-cta a:hover,.collab-extra-cta button:hover{color:#fff;background:transparent;border-color:transparent;transform:translateX(2px);box-shadow:none}
        .collab-extra-cta a:focus-visible,.collab-extra-cta button:focus-visible{outline:2px solid #ff3ea5;outline-offset:3px}
        @keyframes collab-wordmark-pulse{0%,100%{transform:scale(1);text-shadow:0 0 .35rem rgba(255,62,165,.25)}50%{transform:scale(1.04);text-shadow:0 0 1rem rgba(255,62,165,.75)}}
        .collab-wordmark{border:0;background:transparent;padding:0;color:#ff3ea5;text-decoration:none;font:inherit;font-size:1rem;letter-spacing:.18em;cursor:pointer;animation:collab-wordmark-pulse 3s ease-in-out infinite}.collab-wordmark:disabled{cursor:wait;opacity:.75;animation:none}
        .collab-category-tabs{display:flex;gap:.5rem;max-width:900px;margin:0 auto 1rem;padding:.25rem;border:1px solid rgba(255,255,255,.09);border-radius:999px;background:rgba(255,255,255,.035)}
        .collab-category-tabs button{flex:1;border:0;border-radius:999px;background:transparent;color:rgba(255,255,255,.58);padding:.8rem;font-size:.7rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase;cursor:pointer}
        .collab-category-tabs button[aria-selected="true"]{background:rgba(255,62,165,.14);color:#ff62b0;box-shadow:inset 0 0 0 1px rgba(255,62,165,.38)}
        .collab-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-width:900px;margin:0 auto;padding:.25rem;border-radius:999px;background:rgba(255,255,255,.055)}
        .collab-tabs button{border:0;border-radius:999px;background:transparent;color:var(--tab-color);opacity:.7;padding:.6rem .5rem;font-size:1rem;font-weight:800;letter-spacing:.13em;text-transform:uppercase;cursor:pointer;transition:background .2s,color .2s,opacity .2s}
        .collab-tabs button[data-tab="collabs"]{--tab-color:#fcd34d}
        .collab-tabs button[data-tab="video"]{--tab-color:#ff3ea5}
        .collab-tabs button[aria-selected="true"]{background:color-mix(in srgb,var(--tab-color) 23%,#17171a);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--tab-color) 38%,transparent);color:var(--tab-color);opacity:1}
        .collab-tabs button:hover:not([aria-selected="true"]){opacity:1}
        .collab-release-tabs{display:flex;justify-content:center;gap:.65rem;width:min(100%,900px);margin:0 auto .5rem}
        .collab-release-tabs button{flex:1 1 0;max-width:460px;min-width:0;border:1px solid rgba(105,224,192,.3);border-radius:999px;background:rgba(255,255,255,.035);color:rgba(255,255,255,.62);padding:.8rem 1.45rem;font-size:.95rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;cursor:pointer;transition:background .2s,color .2s,border-color .2s}
        .collab-release-tabs button[aria-selected="true"]:first-child{border-color:rgba(105,224,192,.65);background:rgba(105,224,192,.14);color:#69e0c0}
        .collab-release-tabs button[aria-selected="true"]:last-child{border-color:rgba(131,201,255,.65);background:rgba(131,201,255,.14);color:#83c9ff}
        .collab-release-tabs button:focus-visible{outline:2px solid #69e0c0;outline-offset:2px}
        .collab-video-opportunities{max-width:1600px;margin:0 auto 2rem;padding:1.2rem;border:1px solid rgba(255,62,165,.22);background:linear-gradient(120deg,rgba(255,62,165,.08),rgba(255,255,255,.02))}
        .collab-video-kicker{margin:0;color:#ff3ea5;font-size:.62rem;font-weight:900;letter-spacing:.22em}.collab-video-opportunities h2{margin:.35rem 0 1rem;font-size:1.35rem;font-weight:900}
        .collab-video-grid{display:grid;gap:.8rem}.collab-video-card{display:grid;grid-template-columns:6rem 1fr;gap:1rem;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.25);padding:.75rem}.collab-video-card>img{width:6rem;aspect-ratio:1;object-fit:cover}.collab-video-card h3{margin:.35rem 0;font-size:1rem;font-weight:800}.collab-video-card p{margin:.4rem 0;color:rgba(255,255,255,.65);font-size:.85rem;white-space:pre-wrap}.collab-video-status{color:#ff77bb;font-size:.58rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase}.collab-video-card audio{display:block;width:min(100%,22rem);height:2rem;margin:.7rem 0}.collab-video-card button{display:inline-block;border:1px solid rgba(255,62,165,.55);border-radius:999px;background:transparent;padding:.55rem .8rem;color:#ff3ea5;font-size:.7rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
        .collab-tabs button:focus-visible,.collab-back:focus-visible{outline:2px solid #ff3ea5;outline-offset:2px}
        .collab-grid{max-width:1600px;margin:0 auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(.55rem,1vw,1rem)}
        .collab-discovery{max-width:1600px;margin:0 auto}.collab-carousel-shell{position:relative;margin:0 auto;max-width:1100px;padding:0 1rem}.collab-carousel-viewport{position:relative;overflow:hidden;width:100%;outline:none;touch-action:pan-y;user-select:none}.collab-carousel-viewport:focus-visible{outline:1px solid rgba(255,62,165,.45);outline-offset:5px}.collab-carousel-track{display:flex;align-items:center;transition:transform .48s cubic-bezier(.22,.7,.2,1);will-change:transform;padding:1.25rem 0}.collab-carousel-slide{position:relative;flex:0 0 auto;aspect-ratio:1;transition:transform .48s cubic-bezier(.22,.7,.2,1),opacity .35s ease}.collab-carousel-slide.is-active{z-index:2}.collab-artwork-open{display:block;position:absolute;inset:0;width:100%;height:100%;padding:0;overflow:hidden;border:0;border-radius:3px;background:#111;cursor:pointer}.collab-artwork-open img{display:block;width:100%;height:100%;object-fit:contain}.collab-artwork-open img,.collab-grid .collab-cover img,.collab-video-card>img{animation:collab-cover-float 5.8s ease-in-out infinite;transform-origin:center;will-change:transform}.collab-carousel-slide:nth-child(3n+2) .collab-artwork-open img,.collab-grid .collab-cover:nth-child(3n+2) img,.collab-video-card:nth-child(3n+2)>img{animation-delay:-1.9s}.collab-carousel-slide:nth-child(3n) .collab-artwork-open img,.collab-grid .collab-cover:nth-child(3n) img,.collab-video-card:nth-child(3n)>img{animation-delay:-3.7s}.collab-artwork-play{position:absolute;left:50%;top:50%;display:grid;place-items:center;width:3.3rem;height:3.3rem;transform:translate(-50%,-50%);border:1px solid rgba(255,255,255,.42);border-radius:50%;background:rgba(8,8,11,.58);color:white;font-size:1.1rem;backdrop-filter:blur(8px);cursor:pointer;opacity:.86;transition:opacity .2s,background .2s}.collab-artwork-play:hover{opacity:1;background:rgba(8,8,11,.8)}.collab-arrow{position:absolute;z-index:4;top:50%;display:grid;place-items:center;width:2.7rem;height:2.7rem;transform:translateY(-50%);border:1px solid rgba(255,255,255,.16);border-radius:50%;background:rgba(8,8,11,.75);color:white;font-size:2rem;line-height:1;cursor:pointer}.collab-arrow-left{left:-.2rem}.collab-arrow-right{right:-.2rem}.collab-carousel-count{margin:.25rem auto 0;text-align:center;color:rgba(255,255,255,.48);font-size:.65rem;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.12em}.collab-song-info{max-width:42rem;margin:.15rem auto 0;padding:0 1rem;text-align:center}.collab-song-artist{margin:0 0 .35rem;color:#fff;font-size:.68rem;font-weight:800;letter-spacing:.18em;text-transform:uppercase}.collab-song-info h1{margin:0;color:#ff3ea5;font-size:clamp(1.55rem,4vw,2.5rem);font-weight:900;letter-spacing:-.035em;line-height:1.1}.collab-song-description{max-width:34rem;margin:.55rem auto 0;color:rgba(255,255,255,.64);font-size:.9rem;line-height:1.5}.collab-mini-player{display:flex;align-items:center;gap:.65rem;max-width:29rem;margin:1rem auto 0;color:rgba(255,255,255,.65);font-size:.7rem;font-variant-numeric:tabular-nums}.collab-mini-player>button{display:grid;place-items:center;width:2.25rem;height:2.25rem;flex:0 0 auto;border:0;border-radius:50%;background:#ff3ea5;color:#09090c;font-size:.9rem;font-weight:900;cursor:pointer}.collab-mini-player input{flex:1;min-width:0;height:3px;accent-color:#ff3ea5;cursor:pointer}.collab-song-actions{display:flex;align-items:center;justify-content:center;gap:1rem;margin-top:1rem}.collab-explore{border:0;border-radius:999px;background:#ff3ea5;padding:.75rem 1.2rem;color:#09090c;font-size:.72rem;font-weight:900;letter-spacing:.09em;text-transform:uppercase;cursor:pointer}.collab-song-count{color:rgba(255,255,255,.48);font-size:.65rem;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.12em}.collab-view-toggle,.collab-grid-tools button{display:grid;place-items:center;width:2rem;height:2rem;border:1px solid rgba(255,255,255,.16);border-radius:50%;background:transparent;color:rgba(255,255,255,.65);font-size:1rem;cursor:pointer}.collab-grid-tools{display:flex;justify-content:flex-end;align-items:center;gap:.6rem;max-width:1600px;margin:0 auto .65rem;color:rgba(255,255,255,.45);font-size:.65rem;font-variant-numeric:tabular-nums}.collab-grid .collab-cover img{height:100%;object-fit:contain}.collab-grid .collab-cover{aspect-ratio:1}
        @keyframes collab-cover-float{0%,100%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(0,-7px,0) scale(1.012)}}
        .collab-carousel-shell{width:min(100%,1100px)}
        .collab-carousel-slide{transition:transform .48s cubic-bezier(.22,.7,.2,1),filter .25s ease}
        .collab-mini-player>button{width:2.75rem;height:2.75rem}
        .collab-mini-player input{height:28px;touch-action:pan-x}
        .collab-mini-seek{position:relative;display:flex;flex:1;min-width:0;height:28px;align-items:center}
        .collab-mini-seek>span{position:absolute;left:0;right:0;top:50%;height:3px;transform:translateY(-50%);border-radius:999px;background:#ff3ea5}
        .collab-mini-seek input{position:relative;z-index:1;width:100%;min-width:0;flex:1;height:28px;margin:0;padding:0;appearance:none;-webkit-appearance:none;background:transparent!important}
        .collab-mini-seek input::-webkit-slider-runnable-track{height:3px;border-radius:999px;background:transparent!important}
        .collab-mini-seek input::-moz-range-track{height:3px;border-radius:999px;background:transparent!important}
        .collab-mini-seek input::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border:0;border-radius:50%;background:#fff}
        .collab-mini-seek input::-moz-range-thumb{width:14px;height:14px;border:0;border-radius:50%;background:#fff}
        .collab-song-actions{margin-top:.6rem}
        .collab-explore{min-height:2.75rem;border:1px solid rgba(255,62,165,.42);background:rgba(255,62,165,.1);padding:.65rem 1.2rem;color:#ff9dce;transition:background .2s,border-color .2s,color .2s}
        .collab-explore:hover{border-color:#ff3ea5;background:rgba(255,62,165,.18);color:#fff}
        .collab-carousel-slide:hover{filter:brightness(1.08)!important}
        .collab-artwork-open{transition:box-shadow .25s ease,filter .25s ease}
        .collab-artwork-open:hover{box-shadow:0 0 2rem rgba(255,62,165,.24);filter:brightness(1.06)}
        .collab-artwork-open:focus-visible{outline:2px solid #ff77bb;outline-offset:3px}
        .collab-explore-song{position:relative;z-index:3;display:block;margin:0 auto;padding:.2rem .75rem .35rem;border:0;background:transparent;color:#fff;text-shadow:0 0 .4rem rgba(255,255,255,.7);animation:collab-neon-pulse 1.8s ease-in-out infinite;font-size:.82rem;font-weight:800;letter-spacing:.12em;line-height:1.4;text-transform:uppercase;cursor:pointer}
        @keyframes collab-neon-pulse{0%,100%{opacity:.85;transform:scale(1);text-shadow:0 0 .25rem rgba(255,255,255,.45)}50%{opacity:1;transform:scale(1.05);text-shadow:0 0 .35rem rgba(255,255,255,.9),0 0 1rem rgba(255,255,255,.55)}}
        .collab-explore-song:hover{color:#fff}
        .collab-explore-song:focus-visible{outline:2px solid #ff3ea5;outline-offset:2px;border-radius:.4rem}
        .collab-carousel-count{position:relative;z-index:3;margin:-.5rem auto 0}
        .collab-carousel-track{padding-bottom:.75rem}
        .collab-song-info .collab-song-artist{margin-top:.4rem}
        .collab-song-info h1,.collab-song-info .collab-song-artist{color:#ffd6ec;overflow:visible}
        .collab-song-info h1{text-shadow:0 0 .04em #ffb3dc,0 0 .18em #ff3ea5,0 0 .45em #ff3ea5,0 0 .9em rgba(255,62,165,.55)}
        .collab-song-info .collab-song-artist{color:#fff;text-shadow:0 0 .5em rgba(255,255,255,.55)}
        .collab-song-info{margin:.15rem auto 0}
        .collab-arrow{border-color:rgba(255,255,255,.3);background:rgba(8,8,11,.9);box-shadow:0 2px 14px rgba(0,0,0,.35);transition:border-color .2s,color .2s,background .2s,transform .2s}
        .collab-arrow{animation:collab-arrow-pulse 2.4s ease-in-out infinite}
        .collab-arrow-left{animation-delay:0s}.collab-arrow-right{animation-delay:1.2s}
        @keyframes collab-arrow-pulse{0%,100%{box-shadow:0 2px 14px rgba(0,0,0,.35),0 0 0 0 rgba(255,119,187,0)}50%{box-shadow:0 2px 14px rgba(0,0,0,.35),0 0 0 5px rgba(255,119,187,.14)}}
        .collab-arrow:hover{border-color:rgba(255,119,187,.7);background:rgba(24,12,22,.96);color:#ff9bcc}
        .collab-mini-player input{height:28px;touch-action:pan-x;cursor:pointer;accent-color:#ff3ea5}
        .collab-mini-player input:focus-visible{outline:2px solid #ff77bb;outline-offset:2px;border-radius:999px}
        .collab-mini-player input::-webkit-slider-runnable-track{height:5px;border-radius:999px;background:transparent}
        .collab-mini-player input::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;margin-top:-4.5px;border:2px solid #ffb3d7;border-radius:50%;background:#ff3ea5}
        .collab-mini-player input::-moz-range-track{height:5px;border-radius:999px;background:transparent}
        .collab-mini-player input::-moz-range-thumb{width:12px;height:12px;border:2px solid #ffb3d7;border-radius:50%;background:#ff3ea5}
        .collab-mini-player{width:100%;box-sizing:border-box;padding:0 .5rem;gap:.5rem}
        .collab-mini-player{flex-direction:column;align-items:center;gap:.35rem}
        .collab-mini-track{display:flex;align-items:center;gap:.5rem;width:100%}
        .collab-mini-track>span:not(.collab-mini-seek){flex:0 0 auto;white-space:nowrap}
        .collab-mini-player>button{width:2.75rem;height:2.75rem}
        .collab-mini-player{font-size:.85rem}
        .collab-mini-seek>span,.collab-mini-player input::-webkit-slider-runnable-track,.collab-mini-player input::-moz-range-track{height:8px}
        .collab-mini-seek>span{left:7px;right:7px;height:9px;background:#34343a}
        .collab-mini-seek input::-webkit-slider-thumb{background:#ff3ea5;border-color:#ffb3d7}
        .collab-mini-seek input::-moz-range-thumb{background:#ff3ea5;border-color:#ffb3d7}
        .collab-cover{position:relative;display:block;width:100%;margin:0;padding:0;border:1px solid rgba(255,255,255,.12);border-radius:3px;overflow:hidden;background:#121216;cursor:pointer;text-align:left}
        .collab-release-date{position:absolute;right:.6rem;bottom:.6rem;padding:.3rem .5rem;border:1px solid #69e0c0;border-radius:999px;background:#69e0c0;color:#111116;font-size:.56rem;font-weight:800;letter-spacing:.025em;text-transform:uppercase;backdrop-filter:blur(6px)}
        .collab-release-date[data-release-status="released"]{border-color:rgba(105,224,192,.48);color:#69e0c0}
        .collab-card-badge{position:absolute;bottom:.6rem;z-index:2;border-radius:999px;padding:.3rem .5rem;background:rgba(8,8,11,.88);font-size:.56rem;font-weight:800;letter-spacing:.025em;backdrop-filter:blur(6px);pointer-events:none}.collab-collab-badge{right:.6rem;background:#fcd34d;color:#111116}
        .collab-opportunity-badges{position:absolute;left:.6rem;bottom:.6rem;display:flex;flex-wrap:wrap;gap:.3rem;pointer-events:none}.collab-opportunity-badges span{border-radius:999px;padding:.3rem .5rem;background:rgba(8,8,11,.88);font-size:.56rem;font-weight:800;letter-spacing:.025em;backdrop-filter:blur(6px)}.collab-opportunity-badges [data-opportunity="feature"]{color:#ff78bd}.collab-opportunity-badges [data-opportunity="video"]{background:#ff3ea5;color:#111116}
        .collab-cover img{display:block;width:100%;height:auto;transition:transform .5s cubic-bezier(.2,.7,.2,1),filter .3s}
        .collab-cover-placeholder{aspect-ratio:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.25rem;padding:1.5rem;background:radial-gradient(circle at 50% 42%,rgba(255,62,165,.13),transparent 52%),linear-gradient(145deg,#20111d,#09090c);color:#fff;text-align:center}
        .collab-cover-placeholder strong{max-width:90%;font-size:clamp(1rem,2vw,1.75rem);line-height:1.08;text-transform:uppercase;letter-spacing:.08em}
        .collab-cover-placeholder small{color:rgba(255,255,255,.45);font-size:.62rem;font-weight:700;letter-spacing:.19em;text-transform:uppercase}
        .collab-cover:hover img,.collab-cover:focus-visible img{transform:scale(1.025);filter:brightness(.82)}
        .collab-cover:focus-visible{outline:2px solid #ff3ea5;outline-offset:3px}
        .collab-cover-mark{position:absolute;right:.8rem;bottom:.8rem;display:grid;place-items:center;width:2.4rem;height:2.4rem;border-radius:50%;background:rgba(8,8,11,.72);color:#fff;opacity:0;transition:opacity .2s}
        .collab-cover:hover .collab-cover-mark,.collab-cover:focus-visible .collab-cover-mark{opacity:1}
        .collab-empty{min-height:70vh;display:grid;align-content:center;justify-items:center;text-align:center;color:#fff}
        .collab-empty p{font-size:clamp(1.3rem,4vw,2.4rem);font-weight:800;letter-spacing:.08em;margin:0 0 .6rem}
        .collab-empty span{color:#999;font-size:.9rem}
        .collab-back{display:inline-flex;align-items:center;gap:.5rem;border:0;background:none;color:rgba(255,255,255,.72);font-size:.75rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase;cursor:pointer;transition:color .2s}
        .collab-back:hover{color:#fff}
        .collab-modal-background{position:absolute;inset:0;overflow:hidden;display:grid;place-items:center}
        .collab-modal-background img,.collab-modal-background video{width:100%;height:100%;object-fit:cover;filter:blur(4px);transform:scale(1.04);opacity:.68}
        .collab-modal-background img[src]{filter:blur(5px);}
        .collab-modal-scrim{position:absolute;inset:0;background:linear-gradient(to bottom,rgba(16,16,20,.46),rgba(16,16,20,.78) 45%,rgba(16,16,20,.9))}
        @media(min-width:760px){.collab-video-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        .collab-artwork-open{overflow:visible;animation:collab-cover-float 5.8s ease-in-out infinite;transform-origin:center;will-change:transform}
        .collab-artwork-open img{animation:none!important;border-radius:3px}
        .collab-grid .collab-cover{animation:collab-cover-float 5.8s ease-in-out infinite;transform-origin:center;will-change:transform}
        .collab-grid .collab-cover img{animation:none!important}
        @media(max-width:520px){.collab-tabs button{min-width:0;white-space:nowrap;font-size:clamp(.68rem,3.15vw,.82rem);letter-spacing:.045em;padding:.58rem .15rem;line-height:1.1}.collab-release-tabs button{font-size:.88rem;padding:.75rem .6rem}.collab-wordmark{font-size:.92rem}.collab-heading{font-size:.68rem}}
        /* The play bar stays at the bottom of the screen, so the page leaves room for it. */
        .collab-page{display:flex;flex-direction:column;min-height:100dvh;padding-bottom:calc(4rem + env(safe-area-inset-bottom))}
        .collab-page>section,.collab-empty{width:100%;flex-shrink:0}
        /* Takes up the leftover height, so the link sits right above the play bar. */
        .collab-page>.collab-extra-cta{width:100%;margin-top:auto;padding-top:.75rem}
        .collab-mini-player{position:fixed;z-index:60;left:0;right:0;bottom:0;box-sizing:border-box;width:100%;max-width:none;flex-direction:row;align-items:center;gap:.65rem;margin:0;padding:.55rem 1rem calc(.55rem + env(safe-area-inset-bottom));padding-inline:max(1rem,calc((100% - 48rem) / 2));border-top:1px solid rgba(255,62,165,.34);background:rgba(10,10,15,.96);backdrop-filter:blur(16px)}.collab-mini-player>button{width:2.5rem;height:2.5rem}.collab-mini-track{flex:1;min-width:0}
        @media(max-width:600px){.collab-heading{margin-bottom:.7rem}.collab-carousel-shell{padding:0}.collab-carousel-track{padding:.75rem 0 1rem}.collab-arrow{width:2.35rem;height:2.35rem;font-size:1.7rem}.collab-song-info{margin-top:.25rem}.collab-song-description{font-size:.82rem}.collab-release-tabs{margin-bottom:.5rem}}
        @media(prefers-reduced-motion:reduce){.collab-cover img,.collab-tabs button,.collab-carousel-track,.collab-carousel-slide{transition:none}.collab-artwork-open img,.collab-grid .collab-cover img,.collab-video-card>img{animation:none!important;will-change:auto}.collab-shooting-stars{display:none}.collab-arrow,.collab-explore-song,.collab-wordmark{animation:none}}
      `}</style>
    </main>
  );
}
