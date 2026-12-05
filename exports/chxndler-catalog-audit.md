# CHXNDLER Catalog Audit

Snapshot: 2026-12-05T16:00:00.786Z

## Counts

- Unique catalog records: 88 (song IDs are distinct; strict duplicate ID/slug/title checks: 0/0/0)
- Released songs: 37
- Unreleased songs: 51
- Recording-version records: 88 song rows plus 3 collaboration audio uploads
- Songs missing lyrics: 17
- Songs missing genres: 1
- Songs missing BPM: 3
- Songs missing musical keys: 20
- Songs missing promotional links (all Spotify, Apple Music, music video, Sky video and karaoke links blank): 34
- Songs missing structured recording and rights fields in the song catalog: 88

## Data limitations and findings

- The application has no dedicated song recording/version, songwriter/contributor, or song-rights tables among the queried schema. 44 requested fields are not implemented as columns on public.songs; some related ideas appear in song targeting profiles or collaboration agreement terms. There are 7 song-linked collaboration request/agreement records.
- The catalog song table has 40 columns; export preserves every song column. Empty fields and absent schema fields are identified separately in each song record.
- Lyrics were resolved from the exact markdown files used by the app endpoint or the database lyrics field. 17 catalog records had no lyrics source.
- Audio references use the app’s authorized /api/audio endpoint. Default filename references are included where applicable, but storage existence was not verified. Three uploaded collaboration audio versions retain their stored filename/path references.
- No duplicate IDs, slugs, or normalized titles were detected. Explicit release status values are counted from is_released; no status was inferred.
- Unavailable candidate version/media tables: song_media_assets, song_versions, recordings.
- No database writes were performed.

## Tables queried

- song_targeting_profiles: present, 1 related records
- collab_demo_versions: present, 3 related records
- collaboration_requests: present, 7 related records
- collaboration_agreement_versions: present, 3 related records
- collaboration_request_events: present, 20 related records
- collaboration_invites: present, 0 related records
- music_video_projects: present, 35 related records
- music_video_people: present, 0 related records
- song_content_items: present, 0 related records
- sync_opportunities: present, 0 related records
- sync_placements: present, 0 related records
- sync_ideas: present, 32 related records
- outreach_records: present, 10 related records
- song_outreach_status: present, 115 related records
- youtube_content: present, 22 related records
- brand_pitches: present, 8 related records
- song_media_assets: not present
- song_versions: not present
- recordings: not present
