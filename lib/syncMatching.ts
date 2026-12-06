export type SyncMatch = { score: number; confidence: "High" | "Medium" | "Low" | "Insufficient Data"; reasons: string[]; evidenceCount: number; breakdown: { criterion: string; points: number; max: number; supported: boolean }[] };

export const SYNC_MATCH_CONFIG = {
  weights: { artists: 30, references: 25, genres: 15, mood: 10, production: 10, energyTempo: 5, context: 5 },
  thresholds: { excellent: 85, strong: 70, possible: 55, weak: 35 },
} as const;

const words = (value: unknown) => (Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,;|\n]/) : []).map((item: unknown) => typeof item === "object" && item !== null ? ["name", "title", "normalized_name", "artist_name", "artist_id", "track_id"].map(key => (item as Record<string, unknown>)[key]).filter(Boolean).join(" ").toLowerCase().trim() : String(item).toLowerCase().trim()).filter(Boolean);

/** Scores only explicit stored metadata; text in freeform research notes is not treated as confirmed musical preference. */
export function scoreSyncSong(song: Record<string, any>, opportunity: Record<string, any>): SyncMatch {
  const prefs = opportunity.musical_preferences && typeof opportunity.musical_preferences === "object" ? opportunity.musical_preferences : {};
  let score = 0;
  let evidenceCount = 0;
  const reasons: string[] = [];
  const breakdown: SyncMatch["breakdown"] = [];
  const addEvidence = (songValues: unknown[], targetValues: unknown[], weight: number, criterion: string, reason: (matches: string[]) => string) => {
    const source = songValues.flatMap(words);
    const targets = targetValues.flatMap(words);
    if (!source.length || !targets.length) { breakdown.push({ criterion, points: 0, max: weight, supported: false }); return; }
    evidenceCount++;
    const matches = [...new Set(source.filter(value => targets.some(target => value === target || value.includes(target) || target.includes(value))))];
    if (matches.length) { score += weight; reasons.push(reason(matches)); }
    breakdown.push({ criterion, points: matches.length ? weight : 0, max: weight, supported: true });
  };
  addEvidence([song.similar_artists, song.artist_names, song.artists], [prefs.similar_artists, prefs.previously_licensed_artists, prefs.representative_artists], SYNC_MATCH_CONFIG.weights.artists, "Artist compatibility", matches => `Comparable artist: ${matches.join(", ")}`);
  addEvidence([song.similar_songs, song.reference_tracks], [prefs.previously_licensed_tracks, prefs.reference_tracks, opportunity.soundtrack_references], SYNC_MATCH_CONFIG.weights.references, "Song/reference compatibility", matches => `Reference track match: ${matches.join(", ")}`);
  const genreTargets = [...words(prefs.primary_genres), ...words(prefs.secondary_genres), ...words(prefs.genres)];
  const inferredGenreTargets = words(prefs.inferred_genres);
  const songGenres = [song.genre, song.sub_genre, song.sub_genre_2].flatMap(words);
  const sharedGenres = [...new Set(songGenres.filter(item => genreTargets.some(target => item === target || item.includes(target) || target.includes(item))))];
  if ((genreTargets.length || inferredGenreTargets.length) && songGenres.length) { evidenceCount++; if (sharedGenres.length) { score += SYNC_MATCH_CONFIG.weights.genres; reasons.push(`Shared genre/subgenre: ${sharedGenres.join(", ")}`); } breakdown.push({ criterion: "Genre/subgenre", points: sharedGenres.length ? SYNC_MATCH_CONFIG.weights.genres : 0, max: SYNC_MATCH_CONFIG.weights.genres, supported: true }); } else breakdown.push({ criterion: "Genre/subgenre", points: 0, max: SYNC_MATCH_CONFIG.weights.genres, supported: false });
  const inferredGenreMatches = [...new Set(songGenres.filter(item => inferredGenreTargets.some(target => item === target || item.includes(target) || target.includes(item))))];
  if (!sharedGenres.length && !genreTargets.length && inferredGenreTargets.length && songGenres.length && inferredGenreMatches.length) { score += 5; reasons.push(`Possible overlap with inferred genre: ${inferredGenreMatches.join(", ")}`); breakdown[breakdown.length-1] = { criterion: "Genre/subgenre (inferred)", points: 5, max: SYNC_MATCH_CONFIG.weights.genres, supported: true }; }
  const moodTargets = [...words(prefs.moods), ...words(prefs.energies)];
  const meaning = words(song.meaning);
  const sharedMood = moodTargets.filter(item => meaning.some(word => word.includes(item) || item.includes(word)));
  if (moodTargets.length && meaning.length) { evidenceCount++; if (sharedMood.length) { score += SYNC_MATCH_CONFIG.weights.mood; reasons.push(`Mood/theme overlap: ${sharedMood.join(", ")}`); } breakdown.push({ criterion: "Mood/emotion", points: sharedMood.length ? SYNC_MATCH_CONFIG.weights.mood : 0, max: SYNC_MATCH_CONFIG.weights.mood, supported: true }); } else breakdown.push({ criterion: "Mood/emotion", points: 0, max: SYNC_MATCH_CONFIG.weights.mood, supported: false });
  addEvidence([song.production_styles, song.production_style, song.instrumentation], [prefs.production_styles, prefs.instrumentation], SYNC_MATCH_CONFIG.weights.production, "Production/instrumentation", matches => `Compatible production/instrumentation: ${matches.join(", ")}`);
  addEvidence([song.potential_scene_types, song.listening_contexts], [prefs.potential_scene_types, prefs.listening_contexts], SYNC_MATCH_CONFIG.weights.context, "Listening context", matches => `Compatible listening context: ${matches.join(", ")}`);
  const wantedEnergy = prefs.energy;
  const songEnergy = song.energy;
  const bpmMin = Number(prefs.bpm_min); const bpmMax = Number(prefs.bpm_max);
  const bpmKnown = Number.isFinite(Number(song.bpm)) && (Number.isFinite(bpmMin) || Number.isFinite(bpmMax));
  const energyMatch = Boolean(wantedEnergy && songEnergy && String(wantedEnergy).toLowerCase() === String(songEnergy).toLowerCase());
  const bpmMatch = bpmKnown && Number(song.bpm) >= (Number.isFinite(bpmMin)?bpmMin:0) && Number(song.bpm) <= (Number.isFinite(bpmMax)?bpmMax:1000);
  if (wantedEnergy || bpmKnown) { evidenceCount++; if (energyMatch || bpmMatch) { score += SYNC_MATCH_CONFIG.weights.energyTempo; reasons.push(energyMatch ? "Compatible energy" : `Compatible BPM (${song.bpm})`); } breakdown.push({ criterion: "Energy/tempo/BPM", points: energyMatch || bpmMatch ? SYNC_MATCH_CONFIG.weights.energyTempo : 0, max: SYNC_MATCH_CONFIG.weights.energyTempo, supported: true }); } else breakdown.push({ criterion: "Energy/tempo/BPM", points: 0, max: SYNC_MATCH_CONFIG.weights.energyTempo, supported: false });
  const confidence = evidenceCount >= 6 ? "High" : evidenceCount >= 3 ? "Medium" : evidenceCount > 0 ? "Low" : "Insufficient Data";
  return { score: Math.min(100, score), confidence, reasons, evidenceCount, breakdown };
}

export function syncMatchLabel(score: number) {
  if (score >= SYNC_MATCH_CONFIG.thresholds.excellent) return "Excellent Match";
  if (score >= SYNC_MATCH_CONFIG.thresholds.strong) return "Strong Match";
  if (score >= SYNC_MATCH_CONFIG.thresholds.possible) return "Possible Match";
  if (score >= SYNC_MATCH_CONFIG.thresholds.weak) return "Weak Match";
  return "Poor Match";
}
