import CollabGallery from "@/components/collab/CollabGallery";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { songCoverPath } from "@/lib/songCover";
import { songReleaseDate } from "@/lib/songReleaseDates";
import { canonicalSongMeaning } from "@/lib/songMeanings";
import { resolveSongLinks } from "@/lib/chxndlerLinks";
import { toYouTubeEmbed } from "@/lib/youtube";
import { getCardImageFilename, getCardImageUrl, hasLocalCardImage } from "@/lib/supabaseCardUrl";
import { youtubeSkyFor } from "@/lib/sky-youtube";
import { releaseAudioSrc } from "@/components/brand-pitch/artistRelease";
import type { ArtistRelease } from "@/components/brand-pitch/artistRelease";
import { getCollabInviteSession } from "@/lib/collabAccess";
import { collabSongTab } from "@/lib/collabCatalog.mjs";
import { cache } from "react";
import { AUDIO_ASSETS_BY_SLUG } from "@/data/audioAssets";
import { getApiUser } from "@/lib/apiAuth";
import { supabaseTrackUrl } from "@/lib/supabaseTrackUrl";
import type { Metadata } from "next";

export const collabMetadata: Metadata = {
  title: "Invitation to the Heartverse",
  description: "You're invited to collaborate with CHXNDLER in The Heartverse.",
  manifest: "/collab/manifest.webmanifest",
  icons: {
    apple: [{ url: "/icons/apple-touch-icon.webp", sizes: "180x180", type: "image/webp" }],
  },
  openGraph: {
    title: "Invitation to the Heartverse",
    description: "You're invited to collaborate with CHXNDLER in The Heartverse.",
    siteName: "CHXNDLER",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Invitation to the Heartverse",
    description: "You're invited to collaborate with CHXNDLER in The Heartverse.",
  },
};

function fileParts(name: string) {
  const dot = name.lastIndexOf(".");
  return {
    stem: (dot > 0 ? name.slice(0, dot) : name).trim(),
    extension: dot > 0 ? name.slice(dot + 1).toLowerCase() : "",
  };
}

function keyFor(stem: string) {
  return stem.toLowerCase().replace(/(?:[-_ .])(background|backdrop|bg)$/i, "").replace(/[^a-z0-9]/g, "");
}

function rawString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

const NON_RELEASE_TITLES = ["welcome to the heartverse", "you are home", "space music", "welcome back", "a little soul"];
const COLLAB_CATALOG_TITLES = new Set(["IN YOUR DREAMS", "SANTA'S IN MANHATTAN"]);
const COLLAB_TRACK_OVERRIDES: Record<string, string> = {
  "who-taught-you-to-love": "WHO TAUGHT YOU TO LOVE?.mp3",
};
const COLLAB_ACOUSTIC_TRACKS: Record<string, string> = {
  studio: "STUDIO (ACOUSTIC).mp3",
};
const normalizeTitle = (title: string) => title.trim().replace(/[‘’ʼ`]/g, "'").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
function isCatalogSong(row: Record<string, any>) {
  return !!row.slug && !!row.title && !NON_RELEASE_TITLES.includes(String(row.title).trim().toLowerCase());
}

function isReadyForCollab(row: Record<string, any>) {
  return row.slug !== "somebody-too" && (
    row.ready_for_collab === true || row.collaboration_enabled === true || COLLAB_CATALOG_TITLES.has(normalizeTitle(String(row.title)))
  );
}

export const getGallerySession = cache(getCollabInviteSession);

export const getCollabSong = cache(async (slug: string) => {
  const row = (await fetchSongRows()).find(song => song.slug === slug && isCatalogSong(song));
  if (!row) return null;
  const title = String(row.title);
  const readyForCollab = isReadyForCollab(row);
  const tab = collabSongTab({ slug, title, readyForCollab });
  return { id: String(row.id), title, tab, readyForCollab, coverArt: songCoverPath(slug, title) };
});

const versionFamilyKey = (title: string) => normalizeTitle(title.replace(/\s*\([^)]*\)\s*$/i, "")).replace(/[^A-Z0-9]+/g, " ").trim();

async function fetchCardFilenames(supabase: ReturnType<typeof getSupabaseAdmin>): Promise<Set<string> | null> {
  const filenames = new Set<string>();
  const bucket = supabase.storage.from("cards");
  const limit = 1000;
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await bucket.list("", { limit, offset, sortBy: { column: "name", order: "asc" } });
    if (error) {
      console.error("[collab] Could not check Supabase card artwork:", error);
      return null;
    }
    for (const entry of data) {
      if (entry.id) filenames.add(entry.name);
    }
    if (data.length < limit) return filenames;
  }
}

const fetchSongRows = cache(async () => {
  const supabase = getSupabaseAdmin();
  const initialSongsRes = await supabase.from("songs").select("id, slug, title, meaning, is_released, audio_status, collaboration_enabled, ready_for_collab, collab_interests, collaboration_opportunities, video_concept, collaboration_description, release_date, spotify_url, apple_music_url, youtube_music_video_url, sky_video_url");
  // Keep the collaborator catalog available if optional metadata columns
  // have not been deployed to this environment yet. Access is still
  // restricted below using the validated invite session.
  let songRows: Array<Record<string, any>> | null = initialSongsRes.data as Array<Record<string, any>> | null;
  if (initialSongsRes.error) {
    const optionalFallback = await supabase.from("songs").select("id, slug, title, is_released, collaboration_enabled, ready_for_collab, collab_interests, collaboration_description, release_date, spotify_url, apple_music_url, youtube_music_video_url, sky_video_url");
    if (!optionalFallback.error) {
      songRows = (optionalFallback.data || []).map((row) => ({ ...row, audio_status: row.is_released ? "Released" : "Demo", collaboration_opportunities: row.collab_interests || [], video_concept: "", ready_for_collab: row.ready_for_collab ?? row.collaboration_enabled === true }));
    } else {
      // `ready_for_collab` arrived after the original collaboration flag.
      // Keep existing invites usable on databases that have not applied the
      // newer music workspace migration yet.
      const legacyCollabFallback = await supabase.from("songs").select("id, slug, title, is_released, collaboration_enabled");
      if (!legacyCollabFallback.error) {
        songRows = (legacyCollabFallback.data || []).map((row) => ({ ...row, audio_status: row.is_released ? "Released" : "Demo", collab_interests: [], collaboration_description: "", collaboration_opportunities: [], video_concept: "", ready_for_collab: row.collaboration_enabled === true }));
      } else {
        // Keep the final fallback limited to fields present on the oldest
        // song schema; it cannot safely claim that a song is collaboration-ready.
        const coreFallback = await supabase.from("songs").select("id, slug, title, is_released");
        if (!coreFallback.error) {
          songRows = (coreFallback.data || []).map((row) => ({ ...row, collaboration_enabled: false, ready_for_collab: false, audio_status: row.is_released ? "Released" : "Demo", collaboration_opportunities: [] }));
        } else {
          songRows = null;
          console.error("[collab] Could not load song catalog:", initialSongsRes.error, optionalFallback.error, legacyCollabFallback.error, coreFallback.error);
        }
      }
    }
  }
  return songRows || [];
});

async function fetchArtistSongs(): Promise<{ released: ArtistRelease[]; unreleased: ArtistRelease[] }> {
  try {
    const supabase = getSupabaseAdmin();
    const [songRows, cardFilenames, videoProjectsRes, youtubeContentRes] = await Promise.all([
      fetchSongRows(),
      fetchCardFilenames(supabase),
      supabase.from("music_video_projects").select("song_id,public_concept,workspace"),
      supabase.from("youtube_content").select("song_title,video_link"),
    ]);

    // The bucket can contain uploads before their card records are created.
    // Use the records as a fallback if the storage inventory is unavailable.
    const cardNames = new Map<string, string>();
    if (!cardFilenames) {
      const { data } = await supabase.from("cards").select("card_name");
      for (const card of data ?? []) {
        if (card.card_name) cardNames.set(normalizeTitle(String(card.card_name)), String(card.card_name));
      }
    }

    const catalogVideos = new Map<string, string>();
    for (const item of youtubeContentRes.data ?? []) {
      if (item.song_title && typeof item.video_link === "string" && item.video_link.trim()) {
        catalogVideos.set(normalizeTitle(String(item.song_title)), item.video_link.trim());
      }
    }
    const projectVideos = new Map<string, string>();
    const recordedVideoProjects = new Set<string>();
    const projectPlans = new Map<string, NonNullable<ArtistRelease["videoPlan"]>>();
    for (const project of videoProjectsRes.data ?? []) {
      const url = project.workspace?.release?.videoUrl;
      if (project.song_id && typeof url === "string" && url.trim()) projectVideos.set(String(project.song_id), url.trim());
      const productionStage = String(project.workspace?.production?.stage || "").toLowerCase();
      if (project.song_id && ["editing", "review", "delivered", "released"].includes(productionStage)) recordedVideoProjects.add(String(project.song_id));
      const creative = project.workspace?.creative || {};
      const production = project.workspace?.production || {};
      const shotList = Array.isArray(creative.shotList) ? creative.shotList.filter((shot: unknown): shot is Record<string, unknown> => !!shot && typeof shot === "object" && !Array.isArray(shot)) : [];
      if (project.song_id) projectPlans.set(String(project.song_id), {
        concept: typeof project.public_concept === "string" && project.public_concept.trim() ? project.public_concept.trim() : typeof creative.overallConcept === "string" ? creative.overallConcept.trim() : "",
        performers: typeof creative.charactersPerformers === "string" ? creative.charactersPerformers.trim() : "",
        locations: typeof production.locations === "string" ? production.locations.trim() : "",
        shotList: shotList.map(shot => ({
          scene: typeof shot.scene === "string" ? shot.scene : "",
          description: typeof shot.description === "string" ? shot.description : "",
          location: typeof shot.location === "string" ? shot.location : "",
          lyricSection: typeof shot.lyricSection === "string" ? shot.lyricSection : "",
          status: typeof shot.status === "string" ? shot.status : "",
        })),
      });
    }

    const songs = songRows
      .filter(isCatalogSong)
      .map((row) => {
        const slug = String(row.slug);
        const title = String(row.title);
        const released = row.is_released === true || row.audio_status === "Released";
        const musicVideoUrl = rawString(row.youtube_music_video_url) || projectVideos.get(String(row.id)) || catalogVideos.get(normalizeTitle(title)) || "";
        const hasVideo = !!musicVideoUrl;
        const savedOpportunities = Array.isArray(row.collaboration_opportunities) ? row.collaboration_opportunities : (Array.isArray(row.collab_interests) ? row.collab_interests.map((value: string) => /video/i.test(value) ? "video" : /remix/i.test(value) ? "remix" : /feature|vocal/i.test(value) ? "feature" : "").filter(Boolean) : []);
        // SOMEBODY TOO remains in CHXNDLER's unreleased catalog, but is not
        // currently accepting collaboration requests regardless of stale DB flags.
        const collaborationOpen = slug !== "somebody-too";
        // Keep these explicitly requested songs visible even on environments
        // where the additive Supabase migration has not been applied yet.
        const readyForCollab = isReadyForCollab(row);
        const opportunities: NonNullable<ArtistRelease["collaborationOpportunities"]> = [];
        if (readyForCollab) opportunities.push("remix");
        // Some videos are already recorded but are not published yet. Those
        // songs should not be presented as seeking a video collaborator.
        const videoRecorded = recordedVideoProjects.has(String(row.id)) || ["BE MY BEE", "MAKE BELIEVE", "ALWAYS ON MY MIND (ACOUSTIC)", "COLORS OF OUR HOME (BLUMA GAME SOUNDTRACK)", "LETTING GO"].includes(normalizeTitle(title));
        if (!hasVideo && !videoRecorded) opportunities.push("video");
        if (!released) opportunities.push(...savedOpportunities.filter((value: string): value is "feature" => value === "feature"));
        const links = resolveSongLinks(row);
        const rawLink = rawString;
        const cardName = cardFilenames
          ? (cardFilenames.has(getCardImageFilename(title)) || hasLocalCardImage(title) ? title : null)
          : cardNames.get(normalizeTitle(title));
        return {
          released,
          release: {
            slug,
            databaseId: String(row.id),
            collaborationEnabled: collaborationOpen,
            readyForCollab,
            collaborationInterests: Array.isArray(row.collab_interests) ? row.collab_interests : [],
            audioStatus: row.audio_status || (released ? "Released" : "Demo"),
            isReleased: released,
            collaborationOpportunities: [...new Set(opportunities)],
            collaborationDescription: typeof row.collaboration_description === "string" ? row.collaboration_description : "",
            videoConcept: typeof row.video_concept === "string" ? row.video_concept : "",
            videoPlan: projectPlans.get(String(row.id)),
            releaseDate: songReleaseDate(title, released, typeof row.release_date === "string" ? row.release_date : null),
            title,
            oneLiner: (() => {
              const savedMeaning = typeof row.meaning === "string" ? row.meaning.trim() : "";
              const canonical = canonicalSongMeaning(title);
              const isGenerated = /^Title-based estimate:/i.test(savedMeaning) || / is ready for its next visual chapter\.$/i.test(savedMeaning);
              return canonical && isGenerated ? canonical : savedMeaning || canonical || "";
            })(),
            artist: "CHXNDLER",
            coverArt: songCoverPath(slug, title),
            spotifyUrl: released ? links.spotifyUrl : rawLink(row.spotify_url),
            appleMusicUrl: released ? links.appleMusicUrl : rawLink(row.apple_music_url),
            youtubeUrl: released ? links.youtubeUrl : rawLink(row.youtube_music_video_url),
            videoEmbedUrl: toYouTubeEmbed(musicVideoUrl),
            cardArt: cardName ? getCardImageUrl(cardName) : null,
            skyVideoUrl: (row.sky_video_url as string | null) || youtubeSkyFor(slug) || null,
          },
        };
      });

    // Compare unreleased tracks with actual objects in the public Supabase
    // `tracks` bucket. The songs table alone can contain rows before audio is uploaded.
    let trackPaths: string[] | null = null;
    try {
      const trackStorage = supabase.storage.from("tracks");
      const paths: string[] = [];
      const walkTracks = async (folder = "", depth = 0): Promise<void> => {
        if (depth > 8) return;
        const { data, error } = await trackStorage.list(folder, { limit: 1000 });
        if (error) throw error;
        for (const entry of data ?? []) {
          if (!entry.name) continue;
          const path = folder ? `${folder}/${entry.name}` : entry.name;
          if (entry.id) paths.push(path);
          else await walkTracks(path, depth + 1);
        }
      };
      await walkTracks();
      trackPaths = paths;
    } catch (error) {
      console.error("[collab] Could not check Supabase track audio:", error);
    }

    const withAudio = async (release: ArtistRelease): Promise<ArtistRelease> => {
      const preferredTrack = COLLAB_TRACK_OVERRIDES[release.slug];
      if (!trackPaths) return preferredTrack ? { ...release, audioUrl: supabaseTrackUrl(preferredTrack) } : release;
      const expectedUrl = new URL(releaseAudioSrc(release.slug), "https://local.invalid");
      const expected = (expectedUrl.searchParams.get("path") || decodeURIComponent(expectedUrl.pathname.split("/tracks/").pop() || "")).toLowerCase();
      // The public player catalog is the source of truth for current uploads.
      // Prefer its filename when it differs from the older MP3 convention used
      // by releaseAudioSrc (many updated tracks are now Opus or custom-named).
      const catalogSrc = AUDIO_ASSETS_BY_SLUG[release.slug]?.src;
      const catalogUrl = catalogSrc ? new URL(catalogSrc, "https://local.invalid") : null;
      const catalogPath = catalogUrl
        ? (catalogUrl.searchParams.get("path") || decodeURIComponent(catalogUrl.pathname.split("/tracks/").pop() || "")).toLowerCase()
        : "";
      const expectedKey = keyFor(fileParts(expected).stem);
      const catalogKey = catalogPath ? keyFor(fileParts(catalogPath).stem) : "";
      const titleKey = keyFor(release.title);
      const actualPath = trackPaths.find((path) => path === preferredTrack)
        ?? trackPaths.find((path) => catalogPath && path.toLowerCase() === catalogPath)
        ?? trackPaths.find((path) => path.toLowerCase() === expected)
        ?? trackPaths.find((path) => catalogKey && keyFor(fileParts(path.split("/").pop() || path).stem) === catalogKey)
        ?? trackPaths.find((path) => keyFor(fileParts(path.split("/").pop() || path).stem) === expectedKey)
        ?? trackPaths.find((path) => keyFor(fileParts(path.split("/").pop() || path).stem) === titleKey);
      return {
        ...release,
        audioAvailable: !!actualPath,
        ...(actualPath ? { audioUrl: supabaseTrackUrl(actualPath) } : {}),
      };
    };

    return {
      released: await Promise.all(songs.filter((song) => song.released).map((song) => withAudio(song.release))),
      unreleased: await Promise.all(songs.filter((song) => !song.released).map((song) => withAudio(song.release))),
    };
  } catch (error) {
    console.error("[collab] Could not load artist songs:", error);
    return { released: [], unreleased: [] };
  }
}

export default async function CollabGalleryServer() {
  const inviteSession = await getGallerySession();
  if (!inviteSession) return null;
  const auth = await getApiUser();
  const showSwitchArtist = auth?.user.email?.trim().toLowerCase() === "contact@alien.world";
  let musicVideos: Array<{ id: string; song_id: string; public_concept: string; public_status: string; songs?: { title: string; slug: string } }> = [];
  try {
    const { data } = await getSupabaseAdmin().from("music_video_projects")
      .select("id,song_id,public_concept,public_status,songs(title,slug)").eq("visibility", "public").order("updated_at", { ascending: false });
    musicVideos = (data || []).map((project) => ({ ...project, songs: Array.isArray(project.songs) ? project.songs[0] : project.songs })) as unknown as typeof musicVideos;
  } catch (error) { console.error("[collab] Could not load public music video projects:", error); }
  const catalog = await fetchArtistSongs();
  const allCatalogSongs = [...catalog.released, ...catalog.unreleased];
  const invitedSong = inviteSession.scope === "song" && inviteSession.song_id
    ? allCatalogSongs.find((song) => song.databaseId === inviteSession.song_id && song.readyForCollab === true) || null
    : null;
  const permittedCatalog = inviteSession.scope === "song"
    ? allCatalogSongs.filter(song => song.databaseId === inviteSession.song_id && song.readyForCollab === true)
    : inviteSession.scope === "catalog"
      ? allCatalogSongs
      : inviteSession.scope === "video"
        ? allCatalogSongs
        : [];
  const catalogWithAcousticSources = permittedCatalog.map(song => {
    const acousticTrack = COLLAB_ACOUSTIC_TRACKS[song.slug];
    return {
      ...song,
      acousticAudioUrl: allCatalogSongs.find(candidate => candidate.slug.toLowerCase() === `${song.slug.toLowerCase()}-acoustic`)?.audioUrl
        || (acousticTrack ? supabaseTrackUrl(acousticTrack) : undefined),
      relatedVersions: allCatalogSongs.filter(candidate =>
        candidate.databaseId !== song.databaseId &&
        versionFamilyKey(candidate.title) === versionFamilyKey(song.title) &&
        (candidate.title !== song.title || candidate.slug !== song.slug)
      ),
    };
  });
  // The explicit release flag is authoritative when older audio-status values
  // have not been normalized (for example, a released song marked "Mastered").
  const released = catalogWithAcousticSources.filter(song => song.isReleased === true || song.audioStatus === "Released" || song.audioStatus === "Final");
  const unreleased = catalogWithAcousticSources.filter(song => song.isReleased !== true && song.audioStatus !== "Released" && song.audioStatus !== "Final");
  return <CollabGallery artistReleases={released} unreleasedSongs={unreleased} invitedSongSlug={inviteSession.scope === "song" ? invitedSong?.slug || null : null} defaultView={inviteSession.scope === "video" ? "video" : "collabs"} invitedDisplayName={inviteSession.display_name} invitedArtistName={inviteSession.artist_name || ""} invitedEmail={inviteSession.email || ""} musicVideos={musicVideos} showSwitchArtist={showSwitchArtist} songRoutesEnabled={inviteSession.scope !== "video"} />;
}
