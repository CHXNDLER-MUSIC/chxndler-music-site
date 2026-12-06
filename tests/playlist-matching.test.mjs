import test from "node:test";
import assert from "node:assert/strict";
import { matchPlaylistSong, matchPlaylistToSongs, matchSongToPlaylists, PLAYLIST_MATCH_CONFIG } from "../lib/playlistMatching.ts";

const song = {
  id: "song-1", title: "Night Drive", slug: "night-drive", is_released: true,
  genre: "Pop", sub_genre: "Electropop", release_date: "2026-01-01",
};
const targeting = {
  recording_key: "primary", similar_artists: [{ artist_id: "artist-weeknd", name: "The Weeknd" }],
  similar_songs: [{ track_id: "track-blinding", title: "Blinding Lights" }],
  subgenres: ["Electropop"], moods: ["Dreamy"], energy_level: "High",
  production_style: "Synth-driven", instrumentation: ["Synthesizer"], bpm: 120,
  listening_occasions: ["Late Night"],
};
const fullPlaylist = {
  id: "playlist-1", playlist_artist_reference_type: "verified", research_status: "verified",
  genres: ["Pop"], subgenres: ["Electropop"], moods: ["Dreamy"],
  featured_artists: [{ artist_id: "artist-weeknd", name: "The Weeknd" }],
  reference_tracks: [{ track_id: "track-blinding", title: "Blinding Lights" }],
  energy_preferences: ["High"], production_styles: ["Synth-driven"], bpm_min: 110, bpm_max: 130,
  listening_contexts: ["Late Night"], submission_method: "Email", submission_email: "submit@example.com",
  accepts_unsolicited: "yes", availability_status: "active",
};

test("centralized weights and thresholds match the requested configuration", () => {
  assert.deepEqual(PLAYLIST_MATCH_CONFIG.weights, { artists: 30, songs: 25, genres: 15, mood: 10, production: 10, energy: 5, context: 5 });
  assert.deepEqual(PLAYLIST_MATCH_CONFIG.thresholds, { excellent: 85, strong: 70, possible: 55, weak: 35 });
});

test("verified artist and exact reference track evidence score above broad genre overlap", () => {
  const strong = matchPlaylistSong(song, fullPlaylist, targeting);
  const broadOnly = matchPlaylistSong({ ...song, sub_genre: null }, { id: "broad", genres: ["Pop"] }, {});
  assert.equal(strong.matchScore, 100);
  assert.equal(strong.matchConfidence, "High");
  assert.equal(strong.matchLabel, "Excellent Match");
  assert.equal(strong.submissionAssessment.status, "Eligible");
  assert.equal(broadOnly.matchScore, 4);
  assert.equal(broadOnly.matchConfidence, "Low");
  assert.equal(broadOnly.matchLabel, "Poor Match");
});

test("specific artist and song matches use their requested weights", () => {
  const artistOnly = matchPlaylistSong(song, {
    id: "artist-only", playlist_artist_reference_type: "verified",
    featured_artists: [{ artist_id: "artist-weeknd", name: "The Weeknd" }],
  }, targeting);
  const songOnly = matchPlaylistSong(song, { id: "song-only", reference_tracks: [{ track_id: "track-blinding", title: "Blinding Lights" }] }, targeting);
  assert.equal(artistOnly.matchScore, 30);
  assert.equal(songOnly.matchScore, 25);
  assert.ok(songOnly.trackMatches.includes("trackid:track blinding"));
});

test("description mentions and unverified track artists carry reduced weight", () => {
  const result = matchPlaylistSong(song, {
    id: "mentioned", description_mentioned_artists: [{ artist_id: "artist-weeknd", name: "The Weeknd" }],
  }, targeting);
  assert.equal(result.matchScore, 11);
  assert.equal(result.matchConfidence, "Low");
  assert.ok(result.matchReasons.some(reason => reason.includes("unverified description reference")));
});

test("missing metadata is insufficient data and unknown submission requirements do not disqualify", () => {
  const result = matchPlaylistSong({ id: "empty-song", title: "Untitled", is_released: null }, { id: "empty-playlist", availability_status: "unknown", accepts_unsolicited: "unknown" }, {});
  assert.equal(result.matchScore, 0);
  assert.equal(result.matchConfidence, "Insufficient Data");
  assert.equal(result.submissionAssessment.status, "Unknown");
  assert.equal(result.eligible, true);
  assert.ok(result.missingSubmissionInformation.includes("submission route"));
});

test("confirmed release restrictions affect submission eligibility, not compatibility", () => {
  const result = matchPlaylistSong(song, { ...fullPlaylist, confirmed_requirements: { release_statuses: ["unreleased"] } }, targeting);
  assert.equal(result.matchScore, 100);
  assert.equal(result.submissionAssessment.status, "Restricted");
  assert.equal(result.eligible, false);
  assert.ok(result.ineligibilityReasons.some(reason => reason.includes("Playlist accepts")));
});

test("explicit production preferences distinguish acoustic and electric recordings", () => {
  const profiles = [
    { song_id: song.id, recording_key: "electric", production_style: "Synth-driven", instrumentation: ["Electric guitar"] },
    { song_id: song.id, recording_key: "acoustic", production_style: "Acoustic", instrumentation: ["Acoustic guitar"] },
  ];
  const playlist = { id: "acoustic-playlist", production_styles: ["Acoustic"] };
  const results = matchPlaylistToSongs(playlist, [song], profiles, [], [], []);
  const electric = results.find(row => row.recording_key === "electric");
  const acoustic = results.find(row => row.recording_key === "acoustic");
  assert.equal(electric.matchBreakdown.find(row => row.name === "Production and instrumentation").points, 0);
  assert.equal(acoustic.matchBreakdown.find(row => row.name === "Production and instrumentation").points, 10);
});

test("song-first and playlist-first views return identical scores for each recording", () => {
  const profiles = [{ ...targeting, song_id: song.id }];
  const byPlaylist = matchPlaylistToSongs(fullPlaylist, [song], profiles, [], [], [])[0];
  const bySong = matchSongToPlaylists(song, [fullPlaylist], profiles, [], [], [])[0];
  assert.equal(byPlaylist.matchScore, bySong.matchScore);
  assert.equal(byPlaylist.matchConfidence, bySong.matchConfidence);
  assert.deepEqual(byPlaylist.matchBreakdown, bySong.matchBreakdown);
});

test("partial playlist track research reduces confidence without erasing compatibility evidence", () => {
  const complete = matchPlaylistSong(song, fullPlaylist, targeting);
  const partial = matchPlaylistSong(song, {
    ...fullPlaylist,
    playlist_track_research: {
      import: { partial: true, total_track_count: 40, researched_track_count: 4,
        research_status: "partial", tracks: [{ track_id: "track-blinding", title: "Blinding Lights", artists: [{ artist_id: "artist-weeknd", name: "The Weeknd" }], position: 1 }] },
    },
  }, targeting);
  assert.equal(partial.matchScore, complete.matchScore);
  assert.notEqual(partial.matchConfidence, "High");
  assert.ok(partial.matchReliability < complete.matchReliability);
});
