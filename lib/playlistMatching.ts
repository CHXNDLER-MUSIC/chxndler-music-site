type Row = Record<string, any>;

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

function list(...values: unknown[]): string[] {
  return values.flatMap(value => Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,;|]/) : [])
    .map(value => String(value ?? "").trim()).filter(Boolean);
}
function set(values: string[], aliases?: Record<string, string>) {
  return new Set(values.map(value => normalizePlaylistTag(value, aliases)).filter(Boolean));
}
function overlap(left: Set<string>, right: Set<string>) {
  return [...left].filter(value => right.has(value));
}
function sourceGenres(playlist: Row) {
  if (Array.isArray(playlist.genres) && playlist.genres.length) return playlist.genres;
  const description = String(playlist.playlist_description || playlist.description || "");
  if (!description.includes("|") || !/\s+-\s+Submissions:/i.test(description)) return [];
  return description.split(/\s+-\s+Submissions:/i)[0].split("|").map((value: string) => value.trim()).filter(Boolean);
}
function playlistTrackResearchArtists(playlist: Row) {
  const research = playlist.playlist_track_research && typeof playlist.playlist_track_research === "object" ? Object.values(playlist.playlist_track_research) : [];
  return research.flatMap((snapshot: any) => Array.isArray(snapshot?.tracks) ? snapshot.tracks.flatMap((track: Row) => list(track.artists)) : []);
}
export function playlistFeaturedArtistsAreConfirmed(playlist: Row) {
  const referenceType = String(playlist.playlist_artist_reference_type || "").toLowerCase();
  if (/confirmed|verified/.test(referenceType)) return true;
  if (/unverified|inferred|partial_observed_listing|track membership/i.test(referenceType)) return false;
  const provenance = `${playlist.playlist_enrichment_source || ""} ${JSON.stringify(playlist.playlist_track_research || {})}`;
  return !/unverified|partial_observed_listing|track membership/i.test(provenance);
}
function songData(song: Row, targeting: Row = {}) {
  const details = targeting.song_details || {};
  const music = details.music || {};
  const profile = targeting.profile || {};
  const composition = targeting.composition_details || {};
  const general = composition.general || {};
  const aliases = { ...(profile.artist_aliases || {}), ...(music.artist_aliases || {}) } as Record<string, string>;
  const genres = set(list(song.genre, song.sub_genre, song.sub_genre_2, targeting.primary_genre, targeting.subgenres, music.genre, music.subgenres, profile.genres, profile.subgenres));
  const moods = set(list(targeting.moods, music.moods, profile.moods));
  const similarArtists = set(list(targeting.similar_artists, music.similar_artists, profile.similar_artists), aliases);
  const featuredArtists = set(list(song.featured_artists, targeting.featured_artists, music.featured_artists, composition.featured_artists, general.featured_artists), aliases);
  const artistNames = set(list(song.artist_name, song.artist, targeting.artist_name, music.artist_name, profile.artist_name, song.featured_artists, targeting.featured_artists, music.featured_artists, composition.featured_artists), aliases);
  const energy = set(list(targeting.energy_level, targeting.energy_characteristics, music.energy, music.energy_level));
  const production = set(list(targeting.production_style, music.production_style, music.production_styles, profile.production_styles));
  return { genres, moods, similarArtists, featuredArtists, artistNames, energy, production, aliases };
}

/** One deterministic match implementation shared by song- and playlist-first views. */
export function matchPlaylistSong(song: Row, playlist: Row, targeting: Row = {}, history: Row[] = [], linkedContacts: Row[] = [], knownContacts: Row[] = linkedContacts) {
  const songProfile = songData(song, targeting);
  const playlistGenres = set(list(sourceGenres(playlist), playlist.secondary_genres, playlist.subgenres, playlist.playlist_categories));
  const playlistMoods = set(list(playlist.moods));
  const playlistSimilarArtists = set(list(playlist.similar_artists), songProfile.aliases);
  const playlistFeaturedArtists = set(list(playlist.featured_artists), songProfile.aliases);
  const playlistMentionedArtists = set(list(playlist.description_mentioned_artists), songProfile.aliases);
  const artistMembershipUnverified = !playlistFeaturedArtistsAreConfirmed(playlist);
  const researchArtists = set(playlistTrackResearchArtists(playlist), songProfile.aliases);
  const confirmedArtists = artistMembershipUnverified ? new Set<string>() : playlistFeaturedArtists;
  const unverifiedTrackArtists = artistMembershipUnverified ? new Set([...playlistFeaturedArtists, ...researchArtists]) : researchArtists;
  const playlistEnergy = set(list(playlist.energy_preferences, playlist.energy_characteristics));
  const playlistProduction = set(list(playlist.production_styles));

  const songArtistReferences = new Set([...songProfile.similarArtists, ...songProfile.artistNames]);
  const confirmedArtistMatches = overlap(confirmedArtists, songArtistReferences);
  const similarArtistMatches = overlap(playlistSimilarArtists, songArtistReferences).filter(value => !confirmedArtistMatches.includes(value));
  const mentionedArtistMatches = overlap(new Set([...playlistMentionedArtists, ...unverifiedTrackArtists]), songArtistReferences).filter(value => !confirmedArtistMatches.includes(value) && !similarArtistMatches.includes(value));
  const artistMatches = [...new Set([...confirmedArtistMatches, ...similarArtistMatches, ...mentionedArtistMatches])];
  const genreMatches = overlap(playlistGenres, songProfile.genres);
  const moodMatches = overlap(playlistMoods, songProfile.moods);
  const energyMatches = overlap(playlistEnergy, songProfile.energy);
  const productionMatches = overlap(playlistProduction, songProfile.production);

  const dimensions = [
    { weight: 50, possible: songArtistReferences.size > 0 && (playlistFeaturedArtists.size > 0 || playlistSimilarArtists.size > 0 || playlistMentionedArtists.size > 0 || unverifiedTrackArtists.size > 0), matched: artistMatches.length > 0 },
    { weight: 25, possible: songProfile.genres.size > 0 && playlistGenres.size > 0, matched: genreMatches.length > 0 },
    { weight: 15, possible: songProfile.moods.size > 0 && playlistMoods.size > 0, matched: moodMatches.length > 0 },
    { weight: 10, possible: (songProfile.energy.size > 0 && playlistEnergy.size > 0) || (songProfile.production.size > 0 && playlistProduction.size > 0), matched: energyMatches.length > 0 || productionMatches.length > 0 },
  ];
  const artistScore = confirmedArtistMatches.length || similarArtistMatches.length ? 50 : mentionedArtistMatches.length ? 25 : 0;
  const score = (artistScore || (dimensions[0].matched ? 50 : 0)) + dimensions[1].weight * Number(dimensions[1].matched) + dimensions[2].weight * Number(dimensions[2].matched)
    + (energyMatches.length ? 5 : 0) + (productionMatches.length ? 5 : 0);
  const evidenceCount = dimensions.filter(item => item.possible).length;
  const confidence = evidenceCount >= 3 ? "High" : evidenceCount === 2 ? "Medium" : evidenceCount === 1 ? "Low" : "Not Evaluated";
  const reasons = [
    ...confirmedArtistMatches.map(value => `confirmed featured artist: ${value}`),
    ...similarArtistMatches.map(value => `playlist similar artist: ${value}`),
    ...mentionedArtistMatches.map(value => `unverified playlist artist reference: ${value}`),
    ...genreMatches.map(value => `genre: ${value}`),
    ...moodMatches.map(value => `mood: ${value}`),
    ...energyMatches.map(value => `energy: ${value}`),
    ...productionMatches.map(value => `production style: ${value}`),
  ];

  const existing = history.find(row => row.song_id === song.id && row.playlist_id === playlist.id && row.record_type === "opportunity");
  const contacts = linkedContacts.filter(contact => contact && contact.connection_status !== "do_not_contact" && contact.outreach_eligible === true);
  const playlistEmails = list(playlist.submission_email, playlist.curator_contact_emails).map(value => value.trim().toLowerCase());
  const optedOutAddress = knownContacts.find(contact => playlistEmails.includes(String(contact.email || "").trim().toLowerCase()) && (contact.connection_status === "do_not_contact" || contact.outreach_eligible === false));
  const method = String(playlist.submission_method || "").toLowerCase();
  const emailAvailable = Boolean(playlist.submission_email || contacts.some(contact => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(contact.email || ""))));
  const socialAvailable = contacts.some(contact => contact.social_profiles || contact.curator_social_handles);
  const webRouteAvailable = Boolean(playlist.submission_url);
  const submissionAvailable = method.includes("email") ? emailAvailable : method.includes("social") ? socialAvailable : /form|platform|submit/i.test(method) ? webRouteAvailable : false;
  const matchedContact = contacts.find(contact => contact.is_primary) || contacts[0] || null;
  const closed = playlist.availability_status === "closed" || playlist.availability_status === "paused" || playlist.accepts_unsolicited === "no";
  const mandatory = playlist.confirmed_requirements || {};
  const releaseDate = song.release_date || songProfile && targeting.song_details?.music?.release_date || null;
  const releaseStatus = song.is_released === true ? "released" : song.is_released === false ? "unreleased" : null;
  const failureReasons: string[] = [];
  if (closed) failureReasons.push("Submissions are closed or unsolicited submissions are not accepted");
  if (!submissionAvailable) failureReasons.push("No appropriate submission route is verified");
  if (optedOutAddress) failureReasons.push("The submission email matches a contact marked ineligible for outreach");
  if (Array.isArray(mandatory.release_statuses) && mandatory.release_statuses.length && releaseStatus && !mandatory.release_statuses.some((value: string) => normalizePlaylistTag(value) === releaseStatus)) failureReasons.push("Does not meet confirmed release status requirement");
  if ((mandatory.release_date_from || mandatory.release_date_to) && releaseDate && (mandatory.release_date_from && releaseDate < mandatory.release_date_from || mandatory.release_date_to && releaseDate > mandatory.release_date_to)) failureReasons.push("Does not meet confirmed release date requirement");

  // Outreach priority is intentionally separate from this compatibility score.
  const priorityInputs = [playlist.follower_count != null, Boolean(playlist.playlist_activity), Boolean(submissionAvailable), playlist.playlist_quality != null, playlist.bot_risk != null];
  const priority = Math.round((Number(Number(playlist.follower_count) > 10000) * 25) + (Number(/high|active/i.test(String(playlist.playlist_activity || ""))) * 20) + (Number(submissionAvailable) * 25) + (Number(/high|good|trusted/i.test(String(playlist.playlist_quality || ""))) * 20) + (Number(/low/i.test(String(playlist.bot_risk || ""))) * 10));
  const label = score >= 70 && confidence === "High" ? "Strong Match" : score >= 45 && confidence !== "Low" && confidence !== "Not Evaluated" ? "Good Match" : score > 0 ? "Possible Match" : "Not Evaluated";
  return {
    ...playlist, song_id: song.id, song_title: song.title, matchScore: score, matchLabel: label,
    matchConfidence: confidence, evidenceCompleteness: evidenceCount, artistMatches, confirmedArtistMatches, similarArtistMatches, mentionedArtistMatches,
    genreMatches, moodMatches, energyMatches, productionMatches, matchReasons: reasons,
    matchReason: reasons.join(" · ") || "Not enough shared metadata to evaluate",
    outreachPriority: priorityInputs.some(Boolean) ? priority : null,
    outreachPriorityLabel: priority >= 65 ? "High" : priority >= 35 ? "Normal" : "Low",
    outreachRecord: existing || null, outreachStatus: existing?.status || "Not Contacted",
    matchedContactId: matchedContact?.id || null,
    submissionAvailable, eligible: failureReasons.length === 0, ineligibilityReasons: failureReasons,
  };
}

export function matchSongToPlaylists(song: Row, playlists: Row[], targetingProfiles: Row[], history: Row[], contacts: Row[], playlistContacts: Row[]) {
  const profile = targetingProfiles.find(item => item.song_id === song.id && item.recording_key === "primary") || targetingProfiles.find(item => item.song_id === song.id) || {};
  return playlists.map(playlist => {
    const linked = playlistContacts.filter(link => link.playlist_id === playlist.id).map(link => contacts.find(contact => contact.id === link.contact_id)).filter((contact): contact is Row => Boolean(contact));
    return matchPlaylistSong(song, playlist, profile, history, linked, contacts);
  }).filter(result => result.matchScore > 0).sort((a, b) => b.matchScore - a.matchScore || b.evidenceCompleteness - a.evidenceCompleteness);
}

export function matchPlaylistToSongs(playlist: Row, songs: Row[], targetingProfiles: Row[], history: Row[], contacts: Row[], playlistContacts: Row[]) {
  const linked = playlistContacts.filter(link => link.playlist_id === playlist.id).map(link => contacts.find(contact => contact.id === link.contact_id)).filter((contact): contact is Row => Boolean(contact));
  return songs.map(song => {
    const profile = targetingProfiles.find(item => item.song_id === song.id && item.recording_key === "primary") || targetingProfiles.find(item => item.song_id === song.id) || {};
    return matchPlaylistSong(song, playlist, profile, history, linked, contacts);
  }).filter(result => result.matchScore > 0).sort((a, b) => b.matchScore - a.matchScore || b.evidenceCompleteness - a.evidenceCompleteness);
}
