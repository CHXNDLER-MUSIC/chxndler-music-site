import test from "node:test";
import assert from "node:assert/strict";
import { scoreSyncSong, syncMatchLabel, SYNC_MATCH_CONFIG } from "../lib/syncMatching.ts";

test("a broad Pop overlap alone does not produce a strong recommendation", () => {
  const match = scoreSyncSong({ genre: "Pop" }, { musical_preferences: { primary_genres: ["Pop"] } });
  assert.equal(match.score, 15);
  assert.equal(match.confidence, "Low");
  assert.equal(syncMatchLabel(match.score), "Poor Match");
});

test("inferred genres are weaker and remain low confidence", () => {
  const match = scoreSyncSong({ sub_genre: "Alternative Pop" }, { musical_preferences: { inferred_genres: ["Alternative Pop"] } });
  assert.equal(match.score, 5);
  assert.equal(match.confidence, "Low");
  assert.match(match.reasons[0], /inferred/);
});

test("missing stored preferences produce insufficient data instead of arbitrary matches", () => {
  const match = scoreSyncSong({ genre: "Pop" }, {});
  assert.equal(match.score, 0);
  assert.equal(match.confidence, "Insufficient Data");
  assert.deepEqual(match.reasons, []);
  assert.equal(match.evidenceCount, 0);
});

test("structured genre and mood evidence is capped below recommendation thresholds", () => {
  const match = scoreSyncSong({ genre: "Pop", meaning: "confident ambition", energy: "High" }, { musical_preferences: { primary_genres: ["Pop"], moods: ["confident"], energy: "High" } });
  assert.equal(match.score, 30);
  assert.equal(match.confidence, "Medium");
  assert.equal(syncMatchLabel(match.score), "Poor Match");
});

test("specific comparable artists and reference tracks receive higher weights than genre", () => {
  assert.equal(SYNC_MATCH_CONFIG.weights.artists, 30);
  assert.equal(SYNC_MATCH_CONFIG.weights.references, 25);
  const match = scoreSyncSong(
    { similar_artists: [{ artist_id: "artist-1", name: "Example Artist" }], similar_songs: [{ track_id: "track-1", title: "Night Drive" }], genre: "Pop" },
    { musical_preferences: { similar_artists: [{ artist_id: "artist-1", name: "Example Artist" }], previously_licensed_tracks: [{ track_id: "track-1", title: "Night Drive" }], primary_genres: ["Pop"] } },
  );
  assert.equal(match.score, 70);
  assert.equal(match.confidence, "Medium");
  assert.match(match.reasons.join(" "), /Comparable artist/);
  assert.match(match.reasons.join(" "), /Reference track match/);
});
