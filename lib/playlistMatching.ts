type Row = Record<string, any>;

export const PLAYLIST_MATCH_CONFIG = {
  weights: { artists: 30, songs: 25, genres: 15, mood: 10, production: 10, energy: 5, context: 5 },
  thresholds: { excellent: 85, strong: 70, possible: 55, weak: 35 },
  defaultResultCount: 5,
} as const;

const GENRE_ALIASES: Record<string, string> = {
  "alt pop": "alternative pop", "alt-pop": "alternative pop", "alternative pop": "alternative pop",
  "indie-pop": "indie pop", "synth-pop": "synth pop", "electro pop": "electropop",
  "hip-hop": "hip hop", "r&b": "r and b", "rnb": "r and b", "nu-disco": "nu disco",
  "dance-pop": "dance pop", "bedroom-pop": "bedroom pop", "pop-rock": "pop rock",
};

export function normalizePlaylistTag(value: unknown, aliases: Record<string, string> = {}) {
  const raw = String(value ?? "").trim().toLowerCase().replace(/[’']/g, "");
  const compact = raw.replace(/\s+/g, " ").replace(/[_–—]/g, "-");
  const preAlias = aliases[compact] || GENRE_ALIASES[compact] || compact;
  return preAlias.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function entries(...values: unknown[]): any[] {
  return values.flatMap(value => Array.isArray(value) ? value : value == null || value === "" ? [] : typeof value === "string" ? value.split(/[,;|]/) : [value]);
}
function entity(value: any, kind: "artist" | "track", aliases: Record<string, string> = {}) {
  const id = value && typeof value === "object" ? value[`${kind}_id`] || value.id || value.spotify_id || value.spotify_uri || value.spotify_track_id || value.isrc : null;
  const name = value && typeof value === "object" ? value.name || value.title || value.track_name || value.artist_name || value.display_name : value;
  const nameIdentity = normalizePlaylistTag(name, aliases);
  const identity = id ? `${kind}id:${normalizePlaylistTag(id)}` : nameIdentity;
  return identity ? { identity, nameIdentity, name: String(name || id), raw: value } : null;
}
function entitySet(values: unknown[], kind: "artist" | "track", aliases: Record<string, string> = {}) {
  const pairs: Array<[string, { identity: string; nameIdentity: string; name: string; raw: unknown }]> = [];
  values.forEach(value => {
    const parsed = entity(value, kind, aliases);
    if (parsed) {
      pairs.push([parsed.identity, parsed]);
      if (parsed.nameIdentity && parsed.nameIdentity !== parsed.identity) pairs.push([parsed.nameIdentity, parsed]);
    }
  });
  return new Map<string, { identity: string; nameIdentity: string; name: string; raw: unknown }>(pairs);
}
function tags(values: unknown[], aliases?: Record<string, string>) {
  const pairs: Array<[string, string]> = [];
  entries(...values).forEach(value => {
    const name = value && typeof value === "object" ? value.name || value.value || value.label : value;
    const key = normalizePlaylistTag(name, aliases);
    if (key) pairs.push([key, String(name)]);
  });
  return new Map<string, string>(pairs);
}
function intersect(left: Map<string, any>, right: Map<string, any>) {
  return [...left.keys()].filter(key => right.has(key));
}
function sourceGenres(playlist: Row) {
  if (Array.isArray(playlist.genres) && playlist.genres.length) return playlist.genres;
  const description = String(playlist.playlist_description || playlist.description || "");
  if (!description.includes("|") || !/\s+-\s+Submissions:/i.test(description)) return [];
  return description.split(/\s+-\s+Submissions:/i)[0].split("|").map((value: string) => value.trim()).filter(Boolean);
}
function trackSnapshots(playlist: Row): Row[] {
  const research = playlist.playlist_track_research;
  if (Array.isArray(research)) return research;
  return research && typeof research === "object" ? Object.values(research) as Row[] : [];
}
function tracksFromPlaylist(playlist: Row) {
  return trackSnapshots(playlist).flatMap(snapshot => Array.isArray(snapshot?.tracks) ? snapshot.tracks : []);
}
function researchReliability(playlist: Row, snapshot?: Row) {
  const status = String(snapshot?.verification_status || snapshot?.research_status || playlist.research_status || "").toLowerCase();
  const referenceType = String(playlist.playlist_artist_reference_type || "").toLowerCase();
  if (/unverified|inferred|partial/.test(status) || /unverified|inferred|partial/.test(referenceType)) return 0.45;
  if (/verified|confirmed/.test(status) || /verified|confirmed/.test(referenceType)) return 1;
  return 0.65;
}
export function playlistFeaturedArtistsAreConfirmed(playlist: Row) {
  const referenceType = String(playlist.playlist_artist_reference_type || "").toLowerCase();
  if (/confirmed|verified/.test(referenceType)) return true;
  if (/unverified|inferred|partial/.test(referenceType)) return false;
  return String(playlist.research_status || "").toLowerCase() === "verified";
}

function songData(song: Row, targeting: Row = {}) {
  const details = targeting.song_details || {};
  const music = details.music || {};
  const profile = targeting.profile || {};
  const aliases = { ...(profile.artist_aliases || {}), ...(music.artist_aliases || {}) } as Record<string, string>;
  const knownArtistIds = entries(targeting.artist_ids, music.artist_ids, profile.artist_ids).map(id => ({ artist_id: id }));
  const artists = entitySet(entries(song.artist_id ? { artist_id: song.artist_id, name: song.artist_name || song.artist || "" } : [], song.artist_name, song.artist, song.featured_artists, targeting.artist_id ? { artist_id: targeting.artist_id, name: targeting.artist_name || "" } : [], knownArtistIds, targeting.artist_name, music.artist_name, profile.artist_name, targeting.featured_artists, music.featured_artists), "artist", aliases);
  const similarArtistIds = entries(targeting.similar_artist_ids, music.similar_artist_ids, profile.similar_artist_ids).map(id => ({ artist_id: id }));
  const similarArtists = entitySet(entries(targeting.similar_artists, music.similar_artists, profile.similar_artists, similarArtistIds), "artist", aliases);
  const subgenres = tags([song.sub_genre, song.sub_genre_2, targeting.subgenres, music.subgenres, profile.subgenres]);
  const genres = tags([song.genre, targeting.primary_genre, music.genre, profile.genres]);
  const moods = tags([targeting.moods, music.moods, profile.moods, targeting.emotional_tone, music.emotional_tone]);
  const similarSongIds = entries(targeting.similar_song_ids, music.similar_song_ids, profile.similar_song_ids).map(id => ({ track_id: id }));
  const similarSongs = entitySet(entries(targeting.similar_songs, music.similar_songs, profile.similar_songs, similarSongIds), "track");
  const productions = tags([targeting.production_style, targeting.instrumentation, music.production_style, music.production_styles, music.instrumentation, profile.production_styles]);
  const energy = tags([targeting.energy_level, targeting.danceability, targeting.tempo_feel, music.energy, music.energy_level, music.danceability, music.tempo_feel]);
  const bpm = Number(targeting.bpm ?? music.bpm ?? song.bpm);
  const contexts = tags([targeting.listening_occasions, music.listening_contexts, profile.listening_occasions]);
  return { aliases, artists, similarArtists, genres, subgenres, moods, similarSongs, productions, energy, bpm: Number.isFinite(bpm) && bpm > 0 ? bpm : null, contexts };
}

function playlistArtists(playlist: Row, aliases: Record<string, string>) {
  const confirmedIds = entries(playlist.confirmed_artist_ids, playlistFeaturedArtistsAreConfirmed(playlist) ? playlist.featured_artist_ids : []).map(id => ({ artist_id: id }));
  const actual = entitySet(entries(playlistFeaturedArtistsAreConfirmed(playlist) ? playlist.featured_artists : [], playlist.confirmed_artists, playlist.actual_artists, confirmedIds), "artist", aliases);
  const actualTracks = tracksFromPlaylist(playlist);
  const trackArtists = new Map<string, { artist: any; reliability: number; rank: number }>();
  actualTracks.forEach((track, index) => {
    for (const artist of entries(track.artists, track.artist_ids?.map((id: string, i: number) => ({ artist_id: id, name: track.artists?.[i] || id })))) {
      const parsed = entity(artist, "artist", aliases);
      if (parsed && !trackArtists.has(parsed.identity)) trackArtists.set(parsed.identity, { artist: parsed, reliability: researchReliability(playlist, track), rank: Number(track.position || track.track_number || index + 1) });
    }
  });
  const similarIds = entries(playlist.similar_artist_ids, playlist.musical_preferences?.similar_artist_ids).map(id => ({ artist_id: id }));
  const similar = entitySet(entries(playlist.similar_artists, playlist.musical_preferences?.similar_artists, similarIds), "artist", aliases);
  const mentionedIds = entries(playlist.description_mentioned_artist_ids).map(id => ({ artist_id: id }));
  const mentioned = entitySet(entries(playlist.description_mentioned_artists, playlist.description_cover_artists, mentionedIds), "artist", aliases);
  return { actual, trackArtists, similar, mentioned, actualTracks };
}

function ratingMatch(keys: string[], right: Map<string, any>) {
  return keys.filter(key => right.has(key));
}
function listLabels(keys: string[], left: Map<string, any>, right?: Map<string, any>) {
  return keys.map(key => String(left.get(key)?.name || right?.get(key)?.name || key));
}
function reliabilityForResearch(playlist: Row, trackCount: number) {
  const snapshots = trackSnapshots(playlist);
  if (!snapshots.length) return 0.55;
  const researched = snapshots.reduce((sum, row) => sum + (Number(row.researched_track_count ?? row.tracks?.length) || 0), 0);
  const total = snapshots.reduce((sum, row) => sum + (Number(row.total_track_count ?? row.track_count) || 0), 0);
  const coverage = total > 0 ? Math.min(1, researched / total) : trackCount ? 0.7 : 0.5;
  const source = Math.max(...snapshots.map(row => researchReliability(playlist, row)));
  return source * coverage;
}
function matchDimension(name: string, weight: number, available: boolean, factor: number, evidence: string[], reliability = 1) {
  return { name, weight, available, factor: Math.max(0, Math.min(1, factor)), points: weight * Math.max(0, Math.min(1, factor)), evidence, reliability };
}

function scorePair(song: Row, playlist: Row, targeting: Row) {
  const s = songData(song, targeting);
  const p = playlistArtists(playlist, s.aliases);
  const playlistGenres = tags([sourceGenres(playlist), playlist.secondary_genres, playlist.subgenres, playlist.playlist_categories]);
  const playlistMoods = tags([playlist.moods, playlist.emotional_tone]);
  const playlistProduction = tags([playlist.production_styles, playlist.instrumentation, playlist.aesthetic_characteristics]);
  const playlistEnergy = tags([playlist.energy_preferences, playlist.energy_characteristics, playlist.energy_level]);
  const playlistContexts = tags([playlist.listening_contexts, playlist.listening_context, playlist.audience_characteristics]);
  const artistRelations = new Set([...s.artists.keys(), ...s.similarArtists.keys()]);
  const actualKeys = new Set([...p.actual.keys(), ...p.trackArtists.keys()]);
  const verifiedArtistMatches = ratingMatch([...artistRelations], p.actual);
  const trackArtistMatches = ratingMatch([...artistRelations], new Map([...p.trackArtists].map(([key, value]) => [key, value.artist])));
  const similarArtistMatches = ratingMatch([...s.similarArtists.keys()], p.similar);
  const songArtistToPlaylistSimilar = ratingMatch([...s.artists.keys()], p.similar);
  const mentionedArtistMatches = ratingMatch([...artistRelations], p.mentioned);
  const representativeTrackArtistMatches = trackArtistMatches.filter(key => (p.trackArtists.get(key)?.rank || 99) <= 10);
  let artistFactor = 0;
  const artistEvidence: string[] = [];
  if (verifiedArtistMatches.length) { artistFactor = 1; artistEvidence.push(...listLabels(verifiedArtistMatches, s.similarArtists.size ? s.similarArtists : s.artists, p.actual).map(name => `verified playlist artist: ${name}`)); }
  else if (representativeTrackArtistMatches.length) { artistFactor = 0.82; artistEvidence.push(...listLabels(representativeTrackArtistMatches, s.similarArtists.size ? s.similarArtists : s.artists, new Map(representativeTrackArtistMatches.map(key => [key, p.trackArtists.get(key)?.artist]))).map(name => `researched playlist track artist: ${name}`)); }
  else if (trackArtistMatches.length) { artistFactor = 0.62; artistEvidence.push(...listLabels(trackArtistMatches, s.similarArtists.size ? s.similarArtists : s.artists, new Map(trackArtistMatches.map(key => [key, p.trackArtists.get(key)?.artist]))).map(name => `playlist track artist: ${name}`)); }
  if (similarArtistMatches.length || songArtistToPlaylistSimilar.length) {
    artistFactor = Math.max(artistFactor, 0.8);
    artistEvidence.push(...listLabels([...new Set([...similarArtistMatches, ...songArtistToPlaylistSimilar])], s.similarArtists.size ? s.similarArtists : s.artists, p.similar).map(name => `similar artist compatibility: ${name}`));
  }
  if (mentionedArtistMatches.length && artistFactor < 0.55) { artistFactor = Math.max(artistFactor, 0.35); artistEvidence.push(...listLabels(mentionedArtistMatches, s.similarArtists.size ? s.similarArtists : s.artists, p.mentioned).map(name => `unverified description reference: ${name}`)); }
  const artistAvailable = artistRelations.size > 0 && (actualKeys.size > 0 || p.similar.size > 0 || p.mentioned.size > 0);
  const artistReliability = verifiedArtistMatches.length ? 1 : representativeTrackArtistMatches.length ? reliabilityForResearch(playlist, p.actualTracks.length) : trackArtistMatches.length ? reliabilityForResearch(playlist, p.actualTracks.length) * 0.8 : p.similar.size ? researchReliability(playlist, { verification_status: playlist.similar_artists_verification_status || playlist.musical_preferences?.similar_artists_verification_status }) : 0.4;

  const referenceTrackIds = entries(playlist.reference_track_ids, playlist.musical_preferences?.reference_track_ids).map(id => ({ track_id: id }));
  const playlistReferenceTracks = entitySet(entries(playlist.reference_tracks, referenceTrackIds, playlist.musical_preferences?.reference_tracks, playlist.musical_preferences?.similar_songs, playlist.playlist_track_research && tracksFromPlaylist(playlist)), "track");
  const directSongTrack = entitySet([song.spotify_track_id || targeting.song_details?.links?.spotify_track_id ? { track_id: song.spotify_track_id || targeting.song_details?.links?.spotify_track_id, title: song.title } : song.title, song.track_id ? { track_id: song.track_id, title: song.title } : null].filter(Boolean), "track");
  const directTrackMatches = intersect(directSongTrack, playlistReferenceTracks);
  const similarSongMatches = intersect(s.similarSongs, playlistReferenceTracks);
  const verifiedResearchTracks = entitySet(tracksFromPlaylist(playlist), "track");
  const directResearchMatches = intersect(directSongTrack, verifiedResearchTracks);
  const similarResearchMatches = intersect(s.similarSongs, verifiedResearchTracks);
  const trackMatches = [...new Set([...directResearchMatches, ...directTrackMatches, ...similarResearchMatches, ...similarSongMatches])];
  const trackEvidence = [
    ...listLabels([...new Set([...directResearchMatches, ...directTrackMatches])], directSongTrack, verifiedResearchTracks).map(name => `song appears in playlist research: ${name}`),
    ...listLabels([...new Set([...similarResearchMatches, ...similarSongMatches])], s.similarSongs, verifiedResearchTracks.size ? verifiedResearchTracks : playlistReferenceTracks).map(name => `similar reference track: ${name}`),
  ];
  const trackAvailable = (directSongTrack.size > 0 || s.similarSongs.size > 0) && (playlistReferenceTracks.size > 0 || verifiedResearchTracks.size > 0);
  const trackReliability = directResearchMatches.length ? reliabilityForResearch(playlist, p.actualTracks.length) : reliabilityForResearch(playlist, p.actualTracks.length) * 0.8;
  const artistDimension = matchDimension("Artist compatibility", PLAYLIST_MATCH_CONFIG.weights.artists, artistAvailable, artistFactor, [...new Set(artistEvidence)], artistReliability);
  const songDimension = matchDimension("Similar songs and reference tracks", PLAYLIST_MATCH_CONFIG.weights.songs, trackAvailable, trackMatches.length ? 1 : 0, [...new Set(trackEvidence)], trackReliability);

  const exactSubgenreMatches = intersect(s.subgenres, playlistGenres);
  const broadGenreMatches = intersect(s.genres, playlistGenres);
  const genreFactor = exactSubgenreMatches.length ? 1 : broadGenreMatches.length ? 0.25 : 0;
  const genreEvidence = exactSubgenreMatches.map(key => `shared subgenre: ${String(s.subgenres.get(key))}`);
  if (!exactSubgenreMatches.length) genreEvidence.push(...broadGenreMatches.map(key => `broad genre overlap: ${String(s.genres.get(key))}`));
  const genreAvailable = (s.subgenres.size + s.genres.size) > 0 && playlistGenres.size > 0;
  const moodMatches = intersect(s.moods, playlistMoods);
  const productionMatches = intersect(s.productions, playlistProduction);
  const energyMatches = intersect(s.energy, playlistEnergy);
  const energyDataAvailable = s.energy.size > 0 && playlistEnergy.size > 0;
  const contextMatches = intersect(s.contexts, playlistContexts);
  const bpmMin = playlist.bpm_min == null || playlist.bpm_min === "" ? Number.NaN : Number(playlist.bpm_min);
  const bpmMax = playlist.bpm_max == null || playlist.bpm_max === "" ? Number.NaN : Number(playlist.bpm_max);
  const bpmKnown = Number.isFinite(s.bpm) && (Number.isFinite(bpmMin) || Number.isFinite(bpmMax));
  const bpmCompatible = bpmKnown && (!Number.isFinite(bpmMin) || Number(s.bpm) >= bpmMin) && (!Number.isFinite(bpmMax) || Number(s.bpm) <= bpmMax);
  const bpmEvidence = bpmKnown ? [bpmCompatible ? `BPM ${s.bpm} fits playlist range` : `BPM ${s.bpm} is outside playlist range`] : [];
  const energyFactor = (energyDataAvailable && energyMatches.length ? 0.5 : 0) + (bpmKnown && bpmCompatible ? 0.5 : 0);
  const incompatibleStyles = tags([playlist.production_style_exclusions, playlist.musical_preferences?.excluded_production_styles, playlist.confirmed_requirements?.excluded_production_styles]);
  const productionConflicts = intersect(s.productions, incompatibleStyles);
  const productionFactor = productionConflicts.length ? 0 : productionMatches.length ? 1 : 0;
  const dimensions = [
    artistDimension,
    songDimension,
    matchDimension("Genre and subgenre", PLAYLIST_MATCH_CONFIG.weights.genres, genreAvailable, genreFactor, genreEvidence),
    matchDimension("Mood and emotion", PLAYLIST_MATCH_CONFIG.weights.mood, s.moods.size > 0 && playlistMoods.size > 0, moodMatches.length ? 1 : 0, listLabels(moodMatches, s.moods, playlistMoods).map(value => `shared mood: ${value}`)),
    matchDimension("Production and instrumentation", PLAYLIST_MATCH_CONFIG.weights.production, s.productions.size > 0 && (playlistProduction.size > 0 || incompatibleStyles.size > 0), productionFactor, [...listLabels(productionMatches, s.productions, playlistProduction).map(value => `compatible production: ${value}`), ...listLabels(productionConflicts, s.productions, incompatibleStyles).map(value => `conflicting production style: ${value}`)]),
    matchDimension("Energy, tempo, and BPM", PLAYLIST_MATCH_CONFIG.weights.energy, s.energy.size > 0 && (playlistEnergy.size > 0 || bpmKnown), energyFactor, [...listLabels(energyMatches, s.energy, playlistEnergy).map(value => `compatible energy/tempo feel: ${value}`), ...bpmEvidence]),
    matchDimension("Listening context", PLAYLIST_MATCH_CONFIG.weights.context, s.contexts.size > 0 && playlistContexts.size > 0, contextMatches.length ? 1 : 0, listLabels(contextMatches, s.contexts, playlistContexts).map(value => `shared listening context: ${value}`)),
  ];
  const score = Math.round(dimensions.reduce((sum, row) => sum + row.points, 0));
  const coverage = dimensions.reduce((sum, row) => sum + (row.available ? row.weight : 0), 0);
  const available = dimensions.filter(row => row.available);
  const reliability = available.length ? available.reduce((sum, row) => sum + row.weight * row.reliability, 0) / available.reduce((sum, row) => sum + row.weight, 0) : 0;
  const partialResearch = trackSnapshots(playlist).some(snapshot => snapshot.partial === true || /partial|incomplete/i.test(String(snapshot.research_status || snapshot.verification_status || "")));
  const confidence = coverage >= 65 && reliability >= 0.75 && !partialResearch ? "High" : coverage >= 35 && reliability >= 0.5 ? "Medium" : coverage > 0 ? "Low" : "Insufficient Data";
  const label = score >= PLAYLIST_MATCH_CONFIG.thresholds.excellent ? "Excellent Match" : score >= PLAYLIST_MATCH_CONFIG.thresholds.strong ? "Strong Match" : score >= PLAYLIST_MATCH_CONFIG.thresholds.possible ? "Possible Match" : score >= PLAYLIST_MATCH_CONFIG.thresholds.weak ? "Weak Match" : "Poor Match";
  return { score, label, confidence, coverage, reliability, dimensions, artistEvidence: artistEvidence, verifiedArtistMatches, trackMatches, genreMatches: exactSubgenreMatches, broadGenreMatches, moodMatches, productionMatches, energyMatches, contextMatches, productionConflicts, reasons: dimensions.flatMap(row => row.evidence) };
}

function submissionAssessment(song: Row, playlist: Row, targeting: Row) {
  const requirements = playlist.confirmed_requirements || {};
  const details = targeting.song_details || {};
  const music = details.music || {};
  const rights = details.rights || {};
  const clearance = rights.clearance || {};
  const restrictions: string[] = [];
  const unknown: string[] = [];
  const status = song.is_released === true ? "released" : song.is_released === false ? "unreleased" : "unknown";
  const allowedStatus = entries(requirements.release_statuses).map(value => normalizePlaylistTag(value));
  if (allowedStatus.length && status !== "unknown" && !allowedStatus.includes(status)) restrictions.push(`Playlist accepts ${allowedStatus.join(" / ")} releases`);
  else if (allowedStatus.length && status === "unknown") unknown.push("song release status");
  const releaseDate = song.release_date || music.release_date;
  const from = requirements.release_date_from;
  const to = requirements.release_date_to;
  if (releaseDate && ((from && releaseDate < from) || (to && releaseDate > to))) restrictions.push("Release date is outside the accepted range");
  else if ((from || to) && !releaseDate) unknown.push("release date");
  const explicit = requirements.explicit_lyrics_preferences;
  const explicitContent = song.explicit_content ?? music.explicit_content ?? music.explicit_lyrics;
  if (explicit && explicitContent != null) {
    const accepted = entries(explicit).map((value: any) => normalizePlaylistTag(value));
    const isExplicit = Boolean(explicitContent);
    if (accepted.length && !accepted.includes(isExplicit ? "explicit" : "clean") && !accepted.includes("both")) restrictions.push("Explicit content does not meet the playlist requirement");
  } else if (explicit) unknown.push("explicit content preference");
  const languages = entries(requirements.languages);
  const songLanguage = music.languages || song.language;
  if (languages.length && songLanguage && !entries(songLanguage).some(value => languages.map((item: any) => normalizePlaylistTag(item)).includes(normalizePlaylistTag(value)))) restrictions.push("Language does not meet the playlist requirement");
  else if (languages.length && !songLanguage) unknown.push("language");
  const vocals = entries(requirements.vocal_preferences);
  const songVocals = targeting.vocal_characteristics || music.vocal_characteristics;
  if (vocals.length && songVocals && !entries(songVocals).some(value => vocals.map((item: any) => normalizePlaylistTag(item)).includes(normalizePlaylistTag(value)))) restrictions.push("Vocal style does not meet the playlist requirement");
  else if (vocals.length && !songVocals) unknown.push("vocal style");
  const types = entries(requirements.song_types);
  const songType = music.song_type || targeting.composition_details?.general?.song_type || targeting.recording_type || targeting.profile?.recording_type;
  if (types.length && songType && !types.map((item: any) => normalizePlaylistTag(item)).includes(normalizePlaylistTag(songType))) restrictions.push("Song type does not meet the playlist requirement");
  else if (types.length && !songType) unknown.push("song type");
  const closed = ["closed", "paused"].includes(String(playlist.availability_status || "").toLowerCase()) || playlist.accepts_unsolicited === "no";
  if (closed) restrictions.push("Submissions are closed or unsolicited submissions are not accepted");
  const method = String(playlist.submission_method || "").toLowerCase();
  const route = method.includes("email") ? Boolean(playlist.submission_email) : method.includes("social") ? Boolean(playlist.curator_contact_links?.length || playlist.curator_social_profiles?.length) : /form|platform|submit/i.test(method) ? Boolean(playlist.submission_url) : Boolean(playlist.submission_url || playlist.submission_email);
  if (!route) unknown.push("submission route");
  if (!playlist.availability_status || /unknown|unverified/i.test(String(playlist.availability_status))) unknown.push("submission availability");
  if (!playlist.accepts_unsolicited || /unknown|unverified/i.test(String(playlist.accepts_unsolicited))) unknown.push("unsolicited submission policy");
  return { status: restrictions.length ? "Restricted" : unknown.length ? "Unknown" : "Eligible", restrictions, unknown, songStatus: status, submissionAvailable: route };
}

function compareMatches(a: Row, b: Row) {
  const confidenceRank: Record<string, number> = { High: 3, Medium: 2, Low: 1, "Insufficient Data": 0 };
  return b.matchScore - a.matchScore || (confidenceRank[b.matchConfidence] || 0) - (confidenceRank[a.matchConfidence] || 0) || b.matchReliability - a.matchReliability || b.evidenceCompleteness - a.evidenceCompleteness;
}
function profileRowsForSong(song: Row, targetingProfiles: Row[]) {
  const profiles = targetingProfiles.filter(item => item.song_id === song.id);
  return profiles.length ? profiles : [{ song_id: song.id, recording_key: "primary" }];
}
function withMatch(song: Row, playlist: Row, targeting: Row, history: Row[], linkedContacts: Row[], knownContacts: Row[]): Row {
  const scored = scorePair(song, playlist, targeting);
  const submission = submissionAssessment(song, playlist, targeting);
  const playlistEmails = entries(playlist.submission_email, playlist.curator_contact_emails).map(value => String(value).trim().toLowerCase());
  const optedOut = knownContacts.find(contact => playlistEmails.some(email => email && [contact.email, ...(contact.additional_emails || [])].some((value: string) => String(value || "").trim().toLowerCase() === email)) && (contact.connection_status === "do_not_contact" || contact.outreach_eligible === false));
  if (optedOut) submission.restrictions.push("Submission email belongs to a contact marked ineligible for outreach");
  if (submission.restrictions.length) submission.status = "Restricted";
  const existing = history.find(row => row.song_id === song.id && row.playlist_id === playlist.id && row.record_type === "opportunity" && (!row.recording_key || row.recording_key === targeting.recording_key));
  const recordKey = targeting.recording_key || "primary";
  return {
    ...playlist, song_id: song.id, song_title: song.title, song_slug: song.slug,
    song_version: targeting.version_name || targeting.recording_version || targeting.profile?.recording_version || targeting.profile?.recording_type || (recordKey === "primary" ? "Primary" : recordKey),
    recording_key: recordKey, is_released: song.is_released, release_date: song.release_date,
    matchScore: scored.score, matchLabel: scored.label, matchConfidence: scored.confidence,
    matchReliability: scored.reliability, evidenceCompleteness: scored.coverage, matchBreakdown: scored.dimensions, matchReasons: scored.reasons,
    matchReason: scored.reasons.join(" · ") || "Insufficient shared metadata to evaluate",
    verifiedArtistMatches: scored.verifiedArtistMatches, trackMatches: scored.trackMatches,
    genreMatches: scored.genreMatches, broadGenreMatches: scored.broadGenreMatches,
    moodMatches: scored.moodMatches, productionMatches: scored.productionMatches, energyMatches: scored.energyMatches,
    contextMatches: scored.contextMatches, productionConflicts: scored.productionConflicts,
    outreachRecord: existing || null, outreachStatus: existing?.status || "Not Contacted",
    submissionAssessment: submission, eligible: submission.status !== "Restricted",
    submissionAvailable: submission.submissionAvailable, ineligibilityReasons: submission.restrictions,
    missingSubmissionInformation: submission.unknown,
    matchedContactId: linkedContacts.find(contact => contact?.is_primary)?.id || linkedContacts[0]?.id || null,
    doNotContact: knownContacts.some(contact => contact?.connection_status === "do_not_contact" || contact?.outreach_eligible === false),
  };
}

/** The same deterministic score powers song-first and playlist-first recommendations. */
export function matchPlaylistSong(song: Row, playlist: Row, targeting: Row = {}, history: Row[] = [], linkedContacts: Row[] = [], knownContacts: Row[] = linkedContacts) {
  return withMatch(song, playlist, targeting, history, linkedContacts, knownContacts);
}

function linkedContactsForPlaylist(playlistId: string, contacts: Row[], playlistContacts: Row[]) {
  return playlistContacts.filter(link => link.playlist_id === playlistId).flatMap(link => {
    const contact = contacts.find(item => item.id === link.contact_id);
    return contact ? [{ ...contact, is_primary: link.is_primary }] : [];
  });
}

export function matchSongToPlaylists(song: Row, playlists: Row[], targetingProfiles: Row[], history: Row[], contacts: Row[], playlistContacts: Row[]) {
  return playlists.flatMap(playlist => {
    const linked = linkedContactsForPlaylist(playlist.id, contacts, playlistContacts);
    return profileRowsForSong(song, targetingProfiles).map(profile => withMatch(song, playlist, profile, history, linked, contacts));
  }).sort(compareMatches);
}

export function matchPlaylistToSongs(playlist: Row, songs: Row[], targetingProfiles: Row[], history: Row[], contacts: Row[], playlistContacts: Row[]) {
  const linked = linkedContactsForPlaylist(playlist.id, contacts, playlistContacts);
  return songs.flatMap(song => profileRowsForSong(song, targetingProfiles).map(profile => withMatch(song, playlist, profile, history, linked, contacts)))
    .sort(compareMatches);
}

