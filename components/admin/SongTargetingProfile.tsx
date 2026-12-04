"use client";

import { useMemo, useState } from "react";
import { songCoverPath } from "@/lib/songCover";

type Values = Record<string, unknown>;
type Song = Record<string, any>;
type SectionKey = "genre" | "sound" | "meaning" | "playlist";
const sections: { key: SectionKey; title: string; fields: string[] }[] = [
  { key: "genre", title: "GENRE & SIMILARITY", fields: ["primary_genre", "subgenres", "similar_artists", "similar_songs"] },
  { key: "sound", title: "SOUND & PRODUCTION", fields: ["energy_level", "danceability", "tempo_feel", "production_style", "instrumentation", "vocal_characteristics"] },
  { key: "meaning", title: "MOOD & MEANING", fields: ["moods", "lyrical_themes", "song_background", "unique_selling_point"] },
  { key: "playlist", title: "PLAYLIST TARGETING", fields: ["target_playlist_categories", "playlist_search_keywords", "listening_occasions", "seasonal_relevance", "target_audience", "geographic_relevance", "playlist_exclusions"] },
];
const labels: Record<string, string> = {
  primary_genre: "Primary genre", subgenres: "Subgenres", similar_artists: "Similar artists", similar_songs: "Similar songs (track — artist)",
  energy_level: "Energy level", danceability: "Danceability", tempo_feel: "Tempo feel", production_style: "Production style", instrumentation: "Instrumentation", vocal_characteristics: "Vocal characteristics",
  moods: "Moods", lyrical_themes: "Lyrical themes", song_background: "Song background & inspiration", unique_selling_point: "Unique selling point",
  target_playlist_categories: "Target playlist categories", playlist_search_keywords: "Playlist search keywords", listening_occasions: "Listening occasions", seasonal_relevance: "Seasonal relevance", target_audience: "Target audience", geographic_relevance: "Geographic relevance", playlist_exclusions: "Playlist exclusions",
};
const arrays = new Set(["subgenres", "similar_artists", "similar_songs", "instrumentation", "vocal_characteristics", "moods", "lyrical_themes", "target_playlist_categories", "playlist_search_keywords", "listening_occasions", "seasonal_relevance", "geographic_relevance", "playlist_exclusions"]);
const descriptions = new Set(["production_style", "song_background", "unique_selling_point", "target_audience"]);
const genres = ["Alternative Pop", "Alt Pop", "Indie Pop", "Pop Rock", "Alternative Rock", "Indie Rock", "Synth Pop", "Bedroom Pop", "Dance Pop", "Electropop", "Acoustic Pop", "Pop Punk", "Emo Pop", "Hyperpop"];
const show = (value: unknown) => Array.isArray(value) ? value.join(", ") : value == null ? "" : String(value);
const splitTags = (value: string) => value.split(/[,\n;]/).map(item => item.trim()).filter(Boolean);

export default function SongTargetingProfile({ song, profile, onSaveSection }: { song: Song; profile: Values; onSaveSection: (section: string, values: Values) => Promise<void> }) {
  const [editing, setEditing] = useState<SectionKey | null>(null);
  const [draft, setDraft] = useState<Values>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [metadataOpen, setMetadataOpen] = useState(false);
  const [copyState, setCopyState] = useState("");
  const currentGenre = String(profile.primary_genre !== undefined ? profile.primary_genre || "" : song.genre || "");
  const oneLiner = String(song.meaning || "");
  const summary = useMemo(() => [
    ["Primary genre", currentGenre], ["BPM", song.bpm], ["Release status", song.is_released ? "Released" : "Unreleased"], ["Song meaning", oneLiner],
  ].filter(([, value]) => value !== null && value !== undefined && String(value).trim()), [currentGenre, song.bpm, song.is_released, oneLiner]);

  function beginEdit(key: SectionKey) {
    if (editing && editing !== key) { setNotice("Save or cancel the current section before editing another."); return; }
    setNotice(""); setError(""); setDraft(Object.fromEntries(sections.find(section => section.key === key)!.fields.map(field => [field, normalize(field, field === "primary_genre" ? profile.primary_genre ?? song.genre : profile[field])]))); setEditing(key);
  }
  function normalize(field: string, value: unknown): unknown { return arrays.has(field) ? (Array.isArray(value) ? value : typeof value === "string" ? splitTags(value) : []) : value ?? ""; }
  function setField(field: string, value: unknown) { setDraft(current => ({ ...current, [field]: value })); }
  async function save(key: SectionKey) {
    setSaving(true); setError("");
    try { await onSaveSection(key, draft); setEditing(null); setDraft({}); setNotice("Changes saved."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save this section."); }
    finally { setSaving(false); }
  }
  async function copyProfile() {
    const lines: string[] = [`SONG TARGETING PROFILE — ${song.title || "Untitled song"}`];
    const metadata = [["Artist", "CHXNDLER"], ["Release status", song.is_released ? "Released" : "Unreleased"], ["Release date", song.release_date], ["Spotify", song.spotify_url], ["BPM", song.bpm], ["Version", profile.electric_acoustic], ["Recording type", profile.recording_type]];
    const present = metadata.filter(([, value]) => value !== null && value !== undefined && String(value).trim());
    if (present.length) { lines.push("", "SONG METADATA"); for (const [label, value] of present) lines.push(`${label}: ${value}`); }
    for (const section of sections) {
      const values = section.fields.filter(field => show(profile[field]).trim());
      if (!values.length) continue;
      lines.push("", section.title);
      for (const field of values) lines.push(`${labels[field]}: ${show(profile[field])}`);
    }
    if (oneLiner) lines.push("", "SONG MEANING", oneLiner);
    try { await navigator.clipboard.writeText(lines.join("\n")); setCopyState("Profile copied"); setTimeout(() => setCopyState(""), 2200); }
    catch { setCopyState("Clipboard unavailable"); setTimeout(() => setCopyState(""), 2200); }
  }

  const fieldView = (field: string) => {
    const value = field === "primary_genre" ? profile.primary_genre ?? song.genre : profile[field];
    const missing = value == null || value === "" || (Array.isArray(value) && !value.length);
    return <div key={field} className={descriptions.has(field) ? "sm:col-span-2" : ""}>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-white/45">{labels[field]}</div>
      {missing ? <p className="mt-1 text-sm text-white/30">Not specified</p> : arrays.has(field) ? <div className="mt-1.5 flex flex-wrap gap-1.5">{(Array.isArray(value) ? value : splitTags(String(value))).map((item: string, index: number) => <span key={`${item}-${index}`} className={`rounded-full border px-2 py-1 text-xs ${field === "target_playlist_categories" ? "border-[#FD52AF]/25 bg-[#FD52AF]/[.07] text-pink-100/85" : "border-white/10 bg-white/[.025] text-white/70"}`}>{item}</span>)}</div> : <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-white/75">{String(value)}</p>}
    </div>;
  };
  const renderField = (field: string) => {
    const value = draft[field];
    if (arrays.has(field)) return <TagInput key={field} label={labels[field]} values={Array.isArray(value) ? value as string[] : []} onChange={next => setField(field, next)} />;
    const base = "mt-1 w-full rounded-md border border-white/10 bg-black/20 px-2.5 py-2 text-sm text-white outline-none focus:border-[#FD52AF]/45";
    if (field === "energy_level" || field === "danceability") return <label key={field} className="block text-xs text-white/55">{labels[field]}<select value={String(value || "")} onChange={event => setField(field, event.target.value)} className={base}><option value="">Not specified</option>{["Low", "Medium", "High"].map(item => <option key={item}>{item}</option>)}</select></label>;
    if (field === "tempo_feel") return <label key={field} className="block text-xs text-white/55">{labels[field]}<select value={String(value || "")} onChange={event => setField(field, event.target.value)} className={base}><option value="">Not specified</option>{["Slow", "Midtempo", "Fast"].map(item => <option key={item}>{item}</option>)}</select></label>;
    if (descriptions.has(field)) return <label key={field} className="block text-xs text-white/55">{labels[field]}<textarea value={String(value || "")} onChange={event => setField(field, event.target.value)} rows={field === "target_audience" ? 2 : 3} className={base} /></label>;
    return <label key={field} className="block text-xs text-white/55">{labels[field]}<input list={field === "primary_genre" ? "song-targeting-genres" : undefined} value={String(value || "")} onChange={event => setField(field, event.target.value)} className={base} />{field === "primary_genre" && <datalist id="song-targeting-genres">{genres.map(genre => <option key={genre} value={genre} />)}</datalist>}</label>;
  };

  return <div className="space-y-3">
    <div className="flex flex-wrap items-start gap-3 border-b border-white/[.08] pb-3">
      <div className="min-w-0 flex-1"><h3 className="text-base font-bold text-white">{song.title || "Song Targeting Profile"}</h3><div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/50">{summary.slice(0, 3).map(([label, value]) => <span key={label}>{label}: <b className="font-medium text-white/75">{value}</b></span>)}</div>{oneLiner && <p className="mt-2 max-w-4xl text-sm leading-5 text-white/70">{oneLiner}</p>}</div>
      <button type="button" onClick={() => void copyProfile()} title="Copy profile for playlist research" aria-label="Copy song targeting profile" className="shrink-0 rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-white/65 hover:border-[#FD52AF]/35 hover:text-pink-100">▢ <span className="hidden sm:inline">Copy Profile</span></button>
    </div>
    {(notice || copyState) && <p role="status" className="text-xs text-emerald-200/80">{notice || copyState}</p>}
    {sections.map(section => <section key={section.key} className="border-b border-white/[.07] pb-3 last:border-0">
      <div className="flex items-center gap-2"><button type="button" onClick={() => editing === section.key ? setNotice("Use Cancel or Save Changes to leave this section.") : beginEdit(section.key)} aria-label={`Edit ${section.title}`} className="mr-auto text-left text-[11px] font-bold tracking-[.14em] text-[#FD52AF] hover:text-pink-200">{section.title}</button><button type="button" onClick={() => beginEdit(section.key)} aria-label={`Edit ${section.title}`} title="Edit section" className="rounded p-1 text-xs text-white/35 hover:text-pink-200">✎</button></div>
      {editing === section.key ? <div className="mt-3">
        <div className={section.key === "sound" ? "grid gap-3 sm:grid-cols-3" : "grid gap-3 sm:grid-cols-2"}>{section.fields.map(renderField)}</div>
        {error && <p role="alert" className="mt-2 text-xs text-rose-200">{error}</p>}
        <div className="mt-3 flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => { setEditing(null); setDraft({}); setError(""); setNotice(""); }} className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-white/60 disabled:opacity-40">Cancel</button><button type="button" disabled={saving} onClick={() => void save(section.key)} className="rounded-md bg-[#FD52AF] px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-50">{saving ? "Saving…" : "Save Changes"}</button></div>
      </div> : <div className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">{section.fields.map(fieldView)}</div>}
    </section>)}
    <section className="pt-1"><button type="button" aria-expanded={metadataOpen} onClick={() => setMetadataOpen(value => !value)} className="flex w-full items-center text-left text-[11px] font-bold tracking-[.14em] text-white/55"><span className="mr-auto">SONG METADATA</span><span>{metadataOpen ? "−" : "+"}</span></button>
      {metadataOpen && <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">{[
        ["Song title", song.title], ["Artist", "CHXNDLER"], ["BPM", song.bpm], ["Release date", song.release_date], ["Release status", song.is_released ? "Released" : "Unreleased"], ["Original / cover / remix", profile.recording_type], ["Electric / acoustic", profile.electric_acoustic], ["Language", profile.language], ["Explicit lyrics", profile.explicit_lyrics], ["Duration", profile.duration || "Not specified"],
        ["Spotify", song.spotify_url ? <a className="text-pink-200 underline" href={song.spotify_url} target="_blank" rel="noreferrer">Open Spotify</a> : "Not specified"], ["Song meaning", oneLiner || "Not specified"], ["Lyrics", song.lyrics ? <a className="text-pink-200 underline" href={`/api/lyrics/${encodeURIComponent(song.slug || "")}`} target="_blank" rel="noreferrer">View existing lyrics</a> : "Not specified"], ["Cover artwork", song.slug ? <a className="text-pink-200 underline" href={songCoverPath(song.slug, song.title || "")} target="_blank" rel="noreferrer">View cover artwork</a> : "Not specified"],
      ].map(([label, value]) => <div key={String(label)}><div className="text-[10px] font-semibold uppercase tracking-wider text-white/40">{label}</div><div className="mt-1 text-white/70">{value || "Not specified"}</div></div>)}</div>}
    </section>
  </div>;
}

function TagInput({ label, values, onChange }: { label: string; values: string[]; onChange: (values: string[]) => void }) {
  const [entry, setEntry] = useState("");
  function add(value: string) { const additions = splitTags(value); if (additions.length) onChange([...new Set([...values, ...additions])]); setEntry(""); }
  return <div className="text-xs text-white/55"><label>{label}<input value={entry} onChange={event => { const value = event.target.value; if (value.includes(",") || value.includes("\n")) { const parts = value.split(/[,\n]/); add(parts.slice(0, -1).join(",")); setEntry(parts.at(-1) || ""); } else setEntry(value); }} onPaste={event => { const text = event.clipboardData.getData("text"); if (text.includes(",") || text.includes("\n") || text.includes(";")) { event.preventDefault(); add(text); } }} onKeyDown={event => { if (event.key === "Enter" || event.key === ",") { event.preventDefault(); add(entry); } }} className="mt-1 w-full rounded-md border border-white/10 bg-black/20 px-2.5 py-2 text-sm text-white outline-none focus:border-[#FD52AF]/45" placeholder="Type and press Enter; paste comma-separated values" /></label><div className="mt-1.5 flex flex-wrap gap-1.5">{values.map((value, index) => <span key={`${value}-${index}`} className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-1 text-[11px] text-white/70">{value}<button type="button" onClick={() => onChange(values.filter((_, at) => at !== index))} aria-label={`Remove ${value}`} className="text-white/40 hover:text-white">×</button></span>)}</div></div>;
}
