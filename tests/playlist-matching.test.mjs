import test from "node:test";
import assert from "node:assert/strict";
import { matchPlaylistSong } from "../lib/playlistMatching.ts";

const song = {
  id: "song-1", title: "Night Drive", is_released: true, genre: "Alternative Pop",
  featured_artists: ["Nova"], release_date: "2026-01-01",
};
const targeting = {
  similar_artists: ["The Weeknd"], moods: ["Dreamy"], energy_level: ["Medium"],
  production_style: ["Synth-driven"], subgenres: ["Synth Pop"],
};

test("weighted compatibility returns all dimension weights and high confidence", () => {
  const result = matchPlaylistSong(song, {
    id: "playlist-1", genres: ["alt-pop", "synth-pop"], moods: ["dreamy"],
    similar_artists: ["the weeknd"], featured_artists: ["Nova"],
    energy_preferences: ["medium"], production_styles: ["synth driven"],
    submission_method: "Email", submission_email: "submit@example.com", availability_status: "active",
  }, targeting);
  assert.equal(result.matchScore, 100);
  assert.equal(result.matchConfidence, "High");
  assert.equal(result.confirmedArtistMatches[0], "nova");
  assert.ok(result.matchReasons.some(reason => reason.includes("genre: alternative pop")));
});

test("one broad genre match stays low confidence and cannot score as a high match", () => {
  const result = matchPlaylistSong(song, { id: "playlist-2", genres: ["alternative pop"] }, {});
  assert.equal(result.matchScore, 25);
  assert.equal(result.matchConfidence, "Low");
  assert.equal(result.matchLabel, "Possible Match");
});

test("description mentions and artwork references do not count as confirmed featured artists", () => {
  const result = matchPlaylistSong(song, {
    id: "playlist-3", description_mentioned_artists: ["Nova"],
    playlist_description: "Cover art featuring Nova", genres: ["alternative pop"],
  }, {});
  assert.equal(result.confirmedArtistMatches.length, 0);
  assert.deepEqual(result.mentionedArtistMatches, ["nova"]);
  assert.equal(result.matchScore, 50);
});

test("the same artist is counted once and confirmed track membership takes precedence", () => {
  const result = matchPlaylistSong(song, {
    id: "playlist-confirmed", genres: ["alternative pop"], featured_artists: ["Nova"],
    similar_artists: ["Nova"], description_mentioned_artists: ["Nova"],
  }, {});
  assert.deepEqual(result.confirmedArtistMatches, ["nova"]);
  assert.deepEqual(result.similarArtistMatches, []);
  assert.deepEqual(result.mentionedArtistMatches, []);
  assert.equal(result.matchScore, 75);
});

test("outreach status and eligibility are separate from musical compatibility", () => {
  const playlist = { id: "playlist-4", genres: ["alternative pop"], submission_method: "unknown", availability_status: "closed" };
  const history = [{ id: "pitch-1", record_type: "opportunity", playlist_id: "playlist-4", song_id: "song-1", status: "Placed" }];
  const result = matchPlaylistSong(song, playlist, {}, history);
  assert.equal(result.matchScore, 25);
  assert.equal(result.outreachRecord.status, "Placed");
  assert.equal(result.eligible, false);
  assert.equal(result.outreachPriority, null);
});

test("playlist-level email cannot bypass an existing contact opt-out", () => {
  const result = matchPlaylistSong(song, {
    id: "playlist-5", genres: ["alternative pop"], submission_method: "Email",
    submission_email: "curator@example.com", availability_status: "active",
  }, {}, [], [], [{ id: "contact-1", email: "curator@example.com", outreach_eligible: false, connection_status: "not_contacted" }]);
  assert.equal(result.eligible, false);
  assert.ok(result.ineligibilityReasons.some(reason => reason.includes("marked ineligible")));
});
