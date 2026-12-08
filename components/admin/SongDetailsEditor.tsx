"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type Obj = Record<string, any>;
type Song = Obj & { id: string; title: string; is_released: boolean; release_date: string | null };
type Recording = { recording_key: string; song_details: Obj | null; profile?: Obj; subgenres?: string[]; similar_artists?: string[]; moods?: string[]; lyrical_themes?: string[]; production_style?: string | null; energy_level?: string | null; vocal_characteristics?: string[]; listening_occasions?: string[] };
type Props = { song: Song; recordingDetails: Recording[]; compositionDetails: Obj; agreements?: Array<{ id: string; status: string; agreement_status?: string; artist_name: string; contribution_type: string }>; onSave: (payload: Obj) => Promise<void> };

const pink = "#EF43A3";
const moods = "Dreamy,Nostalgic,Emotional,Melancholic,Euphoric,Energetic,Romantic,Introspective,Hopeful,Dark,Playful,Peaceful,Bittersweet,Uplifting,Mysterious,Anxious,Rebellious,Sentimental".split(",");
const themes = "Love,Heartbreak,Loneliness,Identity,Belonging,Self-discovery,Insecurity,Friendship,Nostalgia,Loss,Hope,Freedom,Ambition,Mental Health,Social Commentary,Childhood,Growing Up,Relationships,Acceptance,Escapism".split(",");
const styles = "Electronic,Acoustic,Atmospheric,Organic,Synth-driven,Guitar-driven,Piano-driven,Lo-fi,Cinematic,Experimental,Orchestral,Minimalist".split(",");
const contexts = "Late Night,Chill,Road Trip,Studying,Working,Relaxing,Party,Dancing,Workout,Morning,Reflection,Sleep,Heartbreak,Romantic,Background Listening".split(",");
const categories = ["Love & Relationships", "Identity & Self-Image", "Growing Up & Nostalgia", "Belonging & Reflection", "Joy & Escapism", "Dreams & Worldbuilding"];
const genres = ["Alternative Pop", "Alt Pop", "Indie Pop", "Pop Rock", "Alternative Rock", "Indie Rock", "Synth Pop", "Bedroom Pop", "Dance Pop", "Electropop", "Acoustic Pop", "Pop Punk", "Emo Pop", "Hyperpop", "Singer-Songwriter"];
const keys = ["C", "C♯/D♭", "D", "D♯/E♭", "E", "F", "F♯/G♭", "G", "G♯/A♭", "A", "A♯/B♭", "B"].flatMap(key => [`${key} major`, `${key} minor`]);
const platformOptions = ["TIDAL", "Amazon Music", "Deezer", "SoundCloud", "YouTube Music", "Bandcamp", "Universal Streaming Link", "Other"];
const base = "mt-1.5 min-h-11 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-[#EF43A3]/50";
const empty = (value: Obj | null | undefined): Obj => value && typeof value === "object" ? structuredClone(value) : {};
const list = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

function Field({ label, value, onChange, kind = "text", options = [], placeholder = "" }: { label: string; value: any; onChange: (value: any) => void; kind?: "text" | "url" | "number" | "date" | "textarea" | "select" | "choice" | "tags"; options?: string[]; placeholder?: string }) {
  const id = `song-detail-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return <label htmlFor={id} className={`block min-w-0 text-xs font-medium text-white/50 ${kind === "tags" || kind === "textarea" ? "sm:col-span-2 lg:col-span-3" : ""}`}>{label}
    {kind === "textarea" ? <textarea id={id} value={value ?? ""} onChange={event => onChange(event.target.value)} rows={3} placeholder={placeholder} className={`${base} min-h-24 resize-y`} /> : null}
    {kind === "select" ? <><input id={id} list={`${id}-options`} value={value ?? ""} onChange={event => onChange(event.target.value)} placeholder={placeholder || "Search or enter a value"} className={base} /><datalist id={`${id}-options`}>{options.map(option => <option key={option} value={option} />)}</datalist></> : null}
    {kind === "choice" ? <select id={id} value={value ?? ""} onChange={event => onChange(event.target.value)} className={base}><option value="">Not specified</option>{value && !options.includes(String(value)) && <option value={value}>{value} · existing</option>}{options.map(option => <option key={option}>{option}</option>)}</select> : null}
    {kind === "text" || kind === "url" || kind === "number" || kind === "date" ? <input id={id} type={kind} value={value ?? ""} onChange={event => onChange(kind === "number" ? event.target.value === "" ? "" : Number(event.target.value) : event.target.value)} placeholder={placeholder} className={base} /> : null}
    {kind === "tags" ? <TagField label={label} values={list(value)} options={options} onChange={onChange} /> : null}
  </label>;
}

function TagField({ label, values, options, onChange }: { label: string; values: string[]; options: string[]; onChange: (value: string[]) => void }) {
  const [query, setQuery] = useState("");
  const matches = options.filter(option => option.toLowerCase().includes(query.toLowerCase()) && !values.includes(option)).slice(0, 8);
  function add(value: string) { const item = value.trim(); if (item && !values.some(existing => existing.toLowerCase() === item.toLowerCase())) onChange([...values, item]); setQuery(""); }
  return <div className="mt-1.5 rounded-lg border border-white/10 bg-black/20 p-2.5"><div className="flex flex-wrap gap-1.5">{values.map((value, index) => <span key={`${value}-${index}`} className="inline-flex items-center gap-1 rounded-full border border-[#EF43A3]/25 bg-[#EF43A3]/[.08] px-2.5 py-1.5 text-xs text-pink-100">{value}<button type="button" aria-label={`Remove ${value} from ${label}`} onClick={() => onChange(values.filter((_, at) => at !== index))} className="ml-0.5 min-h-5 min-w-5 text-pink-200/70 hover:text-white">×</button></span>)}</div><input aria-label={`Add ${label}`} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter" || event.key === ",") { event.preventDefault(); add(query); } }} placeholder="Search or add a tag" className="mt-2 min-h-10 w-full bg-transparent px-1 text-sm text-white outline-none placeholder:text-white/30" />{query && <div className="flex flex-wrap gap-1.5 border-t border-white/[.07] pt-2">{matches.map(item => <button type="button" key={item} onClick={() => add(item)} className="rounded-full border border-white/10 px-2.5 py-1.5 text-xs text-white/60 hover:border-[#EF43A3]/50">{item}</button>)}{!matches.some(item => item.toLowerCase() === query.toLowerCase()) && <button type="button" onClick={() => add(query)} className="rounded-full border border-[#EF43A3]/25 px-2.5 py-1.5 text-xs text-pink-100">+ Add “{query}”</button>}</div>}</div>;
}

function Section({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return <details open={open} onToggle={event => setOpen(event.currentTarget.open)} className="border-b border-white/[.08] py-4 last:border-0"><summary className="min-h-10 cursor-pointer list-none text-sm font-bold uppercase tracking-[.1em] text-white/75 marker:hidden">{title}</summary><div className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div></details>;
}

function SplitField({ label, values, onChange }: { label: string; values: Obj[]; onChange: (values: Obj[]) => void }) {
  const [name, setName] = useState("");
  const [share, setShare] = useState("");
  const total = values.reduce((sum, row) => sum + (Number(row.share) || 0), 0);
  return <div className="sm:col-span-2 lg:col-span-3"><p className="text-xs font-medium text-white/50">{label}</p><div className="mt-2 space-y-2">{values.map((row, index) => <div key={`${row.name}-${index}`} className="grid grid-cols-[minmax(0,1fr)_6rem_2.5rem] gap-2"><input aria-label={`${label} contributor ${index + 1}`} value={row.name || ""} onChange={event => onChange(values.map((item, at) => at === index ? { ...item, name: event.target.value } : item))} placeholder="Contributor" className={base} /><input aria-label={`${label} share for ${row.name || `contributor ${index + 1}`}`} type="number" min="0" max="100" step="0.01" value={row.share ?? ""} onChange={event => onChange(values.map((item, at) => at === index ? { ...item, share: event.target.value === "" ? "" : Number(event.target.value) } : item))} placeholder="%" className={base} /><button type="button" aria-label={`Remove ${row.name || "contributor"}`} onClick={() => onChange(values.filter((_, at) => at !== index))} className="mt-1.5 min-h-11 rounded-lg border border-white/10 text-white/55 hover:text-white">×</button><details className="col-span-3 rounded-lg border border-white/[.07] px-3 py-2"><summary className="cursor-pointer text-[11px] text-white/40">PRO / IPI / publisher details</summary><div className="mt-2 grid gap-2 sm:grid-cols-3">{([["pro", "PRO"], ["ipi", "IPI / CAE"], ["publisher", "Publisher"]] as const).map(([key, title]) => <label key={key} className="text-[11px] text-white/40">{title}<input aria-label={`${row.name || "Contributor"} ${title}`} value={row[key] || ""} onChange={event => onChange(values.map((item, at) => at === index ? { ...item, [key]: event.target.value } : item))} className={base} /></label>)}</div></details></div>)}</div><div className="mt-2 grid grid-cols-[minmax(0,1fr)_6rem_auto] gap-2"><input aria-label={`New ${label} contributor`} value={name} onChange={event => setName(event.target.value)} placeholder="Add contributor" className={base} /><input aria-label={`New ${label} ownership percentage`} type="number" min="0" max="100" step="0.01" value={share} onChange={event => setShare(event.target.value)} placeholder="%" className={base} /><button type="button" onClick={() => { if (name.trim()) onChange([...values, { name: name.trim(), share: share === "" ? null : Number(share) }]); setName(""); setShare(""); }} className="mt-1.5 min-h-11 rounded-lg border border-white/10 px-3 text-xs text-white/70">Add</button></div><p className={`mt-1.5 text-xs ${values.length && Math.abs(total - 100) > .001 ? "text-amber-200" : "text-white/35"}`}>Current total: {total.toFixed(2)}%{values.length && Math.abs(total - 100) > .001 ? " · Split is incomplete; you can still save." : ""}</p></div>;
}

export default function SongDetailsEditor({ song, recordingDetails, compositionDetails, agreements = [], onSave }: Props) {
  const [recordingKey, setRecordingKey] = useState("primary");
  const [customKey, setCustomKey] = useState("");
  const [details, setDetails] = useState<Obj>({});
  const [composition, setComposition] = useState<Obj>({});
  const [extraLinks, setExtraLinks] = useState<Obj[]>([]);
  const [newPlatform, setNewPlatform] = useState("TIDAL");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [detectedDuration, setDetectedDuration] = useState("");
  const initialState = useRef("");
  const availableKeys = useMemo(() => [...new Set(["primary", ...recordingDetails.map(row => row.recording_key), recordingKey])], [recordingDetails, recordingKey]);
  const audioFilename = `${song.slug}${recordingKey === "primary" ? "" : `-${recordingKey}`}.mp3`;
  const audioUrl = `/api/audio?path=${encodeURIComponent(audioFilename)}`;
  useEffect(() => { const row = recordingDetails.find(item => item.recording_key === recordingKey); const next = empty(row?.song_details); const legacy = row?.profile || {}; const music = { subgenres: row?.subgenres || [], similar_artists: row?.similar_artists || [], moods: row?.moods || [], production_style: typeof row?.production_style === "string" ? row.production_style.split(/[,;|]/).map((item: string) => item.trim()).filter(Boolean) : [], energy: row?.energy_level || "", vocal_type: row?.vocal_characteristics?.[0] || "", listening_contexts: row?.listening_occasions || [], ...((next.music || {}) as Obj) }; const restored: Obj = { ...next, music, song_type: next.song_type ?? legacy.recording_type ?? "", electric_acoustic: next.electric_acoustic ?? legacy.electric_acoustic ?? "", language: next.language ?? legacy.language ?? "", explicit_lyrics: next.explicit_lyrics ?? legacy.explicit_lyrics ?? "Unknown", duration: next.duration ?? legacy.duration ?? "" }; const nextComposition = empty(compositionDetails); setDetails(restored); setComposition(nextComposition); setExtraLinks(Array.isArray(restored.links?.additional) ? structuredClone(restored.links.additional) : []); initialState.current = JSON.stringify([restored, nextComposition]); }, [recordingDetails, recordingKey, compositionDetails]);
  useEffect(() => {
    setDetectedDuration("");
    const audio = new Audio(audioUrl);
    audio.preload = "metadata";
    const loaded = () => { if (Number.isFinite(audio.duration) && audio.duration > 0) { const seconds = Math.round(audio.duration); setDetectedDuration(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`); } };
    audio.addEventListener("loadedmetadata", loaded);
    audio.addEventListener("durationchange", loaded);
    return () => { audio.removeEventListener("loadedmetadata", loaded); audio.removeEventListener("durationchange", loaded); audio.src = ""; };
  }, [audioUrl]);
  const selectedRecording = recordingDetails.find(item => item.recording_key === recordingKey);
  const shared = composition.general || {};
  const music = details.music || {};
  const rights = details.rights || {};
  const setSection = (key: string, field: string, value: any) => setDetails((current: Obj) => ({ ...current, [key]: { ...(current[key] || {}), [field]: value } }));
  const setShared = (field: string, value: any) => setComposition((current: Obj) => ({ ...current, general: { ...(current.general || {}), [field]: value } }));
  const setRights = (section: string, field: string, value: any) => setDetails((current: Obj) => ({ ...current, rights: { ...(current.rights || {}), [section]: { ...(current.rights?.[section] || {}), [field]: value } } }));
  const status = song.is_released ? "Released" : song.release_date && song.release_date > new Date().toISOString().slice(0, 10) ? "Scheduled" : "Unreleased";
  const categoryValue = shared.category ?? song.category ?? "";
  const subgenres = list(music.subgenres).length ? list(music.subgenres) : [song.sub_genre, song.sub_genre_2].filter(Boolean);
  const links = details.links || {};
  const isDirty = JSON.stringify([details, composition]) !== initialState.current;
  function updateAdditional(next: Obj[]) { setExtraLinks(next); setDetails((current: Obj) => ({ ...current, links: { ...(current.links || {}), additional: next } })); }
  async function save() {
    setSaving(true); setNotice("");
    try {
      const savedDetails = { ...details, music: { ...music, bpm: music.bpm === "" ? null : music.bpm }, duration: details.duration || detectedDuration, links: { ...links, additional: extraLinks } };
      await onSave({ recordingKey, details: savedDetails, compositionDetails: composition, song: { meaning: shared.meaning ?? song.meaning ?? "", category: categoryValue, genre: music.primary_genre ?? song.genre ?? "", sub_genre: subgenres[0] || "", sub_genre_2: subgenres[1] || "", bpm: music.bpm === "" ? null : music.bpm ?? song.bpm ?? null, musical_key: music.musical_key ?? song.musical_key ?? "", capo_fret: music.capo_fret === "" ? null : music.capo_fret ?? song.capo_fret ?? null, chord_shape: music.chord_shape ?? song.chord_shape ?? "", release_date: music.release_date ?? song.release_date ?? null, spotify_url: links.spotify_url ?? song.spotify_url ?? "", apple_music_url: links.apple_music_url ?? song.apple_music_url ?? "", youtube_music_video_url: links.youtube_music_video_url ?? song.youtube_music_video_url ?? "", sky_video_url: links.sky_video_url ?? song.sky_video_url ?? "", karaoke_url: links.karaoke_url ?? song.karaoke_url ?? "" } });
      setNotice("Song Details saved.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save Song Details. Your edits are still here."); }
    finally { setSaving(false); }
  }
  function addVersion() { const key = customKey.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, ""); if (!key || availableKeys.includes(key)) return; setRecordingKey(key); setCustomKey(""); }
  return <div className="space-y-1" aria-label="Song Details editor">
    <div className="flex flex-wrap items-center gap-2 border-b border-white/[.08] pb-3"><span className="mr-auto text-xs text-white/40">Recording metadata {isDirty && <span className="ml-2 text-amber-200">· Unsaved changes</span>}<span className="ml-2 text-white/25">Audio source: {audioFilename}</span></span><select aria-label="Recording version" value={recordingKey} disabled={isDirty} onChange={event => setRecordingKey(event.target.value)} className="min-h-10 rounded-lg border border-white/10 bg-[#111116] px-3 text-sm text-white disabled:opacity-50">{availableKeys.map(key => <option key={key} value={key}>{key === "primary" ? "Primary recording" : key.replaceAll("-", " ")}</option>)}</select><input aria-label="New recording version name" value={customKey} onChange={event => setCustomKey(event.target.value)} placeholder="Add version" className="min-h-10 w-32 rounded-lg border border-white/10 bg-black/20 px-3 text-sm text-white"/><button type="button" disabled={isDirty} onClick={addVersion} className="min-h-10 rounded-lg border border-white/10 px-3 text-xs text-white/65 disabled:opacity-45">Add</button></div>
    <Section title="1. General Information">
      <Field label="Meaning" kind="textarea" value={shared.meaning ?? song.meaning ?? ""} onChange={value => setShared("meaning", value)} />
      <Field label="Category" kind="choice" options={categories} value={categoryValue} onChange={value => setShared("category", value)} />
      <Field label="Song Type" kind="choice" options={["Original", "Cover", "Remix", "Other"]} value={shared.song_type ?? details.song_type ?? ""} onChange={value => setShared("song_type", value)} />
      <Field label="Language" kind="tags" value={shared.languages ?? (shared.language ? [shared.language] : Array.isArray(details.language) ? details.language : details.language ? String(details.language).split(/[,;|]/).map((item: string) => item.trim()).filter(Boolean) : [])} onChange={value => setShared("languages", value)} options={["English", "Spanish", "French", "Portuguese", "Other"]} />
      <Field label="Electric / Acoustic Version" kind="choice" options={["Electric", "Acoustic", "Instrumental", "Live", "Other"]} value={details.electric_acoustic ?? ""} onChange={value => setDetails((current: Obj) => ({ ...current, electric_acoustic: value }))} />
      <Field label="Release Date" kind="date" value={music.release_date ?? song.release_date ?? ""} onChange={value => setSection("music", "release_date", value)} />
      <Field label="UPC (release-level)" value={composition.release?.upc ?? ""} onChange={value => setComposition((current: Obj) => ({ ...current, release: { ...(current.release || {}), upc: value } }))} />
      <label className="block text-xs font-medium text-white/50">Release Status<input disabled value={status} className={`${base} cursor-not-allowed opacity-70`} /><span className="mt-1 block text-[11px] text-white/30">Derived from release data to keep catalog status consistent.</span></label>
      <Field label="Explicit Lyrics" kind="choice" options={["Yes", "No", "Unknown"]} value={details.explicit_lyrics ?? "Unknown"} onChange={value => setDetails((current: Obj) => ({ ...current, explicit_lyrics: value }))} />
    </Section>
    <Section title="2. Music Profile">
      <Field label="Primary Genre" kind="select" options={genres} value={music.primary_genre ?? song.genre ?? ""} onChange={value => setSection("music", "primary_genre", value)} />
      <Field label="Subgenres" kind="tags" options={genres} value={subgenres} onChange={value => setSection("music", "subgenres", value)} />
      <Field label="BPM" kind="number" value={music.bpm ?? song.bpm ?? ""} onChange={value => setSection("music", "bpm", value)} />
      <Field label="Duration" value={details.duration ?? ""} onChange={value => setDetails((current: Obj) => ({ ...current, duration: value }))} placeholder={detectedDuration ? `Detected ${detectedDuration}` : "Not detected"} />
      <Field label="Musical Key" kind="select" options={keys} value={music.musical_key ?? song.musical_key ?? ""} onChange={value => setSection("music", "musical_key", value)} />
      <Field label="Capo Fret" kind="number" value={music.capo_fret ?? song.capo_fret ?? ""} onChange={value => setSection("music", "capo_fret", value)} />
      <Field label="Chord Shape" value={music.chord_shape ?? song.chord_shape ?? ""} onChange={value => setSection("music", "chord_shape", value)} placeholder="e.g. G" />
      <Field label="Energy" kind="choice" options={["Low", "Medium", "High"]} value={music.energy ?? ""} onChange={value => setSection("music", "energy", value)} />
      <Field label="Vocal Type" kind="choice" options={["Male Vocals", "Female Vocals", "Mixed Vocals", "Instrumental", "Other"]} value={music.vocal_type ?? ""} onChange={value => setSection("music", "vocal_type", value)} />
      <Field label="Production Style" kind="tags" options={styles} value={music.production_style} onChange={value => setSection("music", "production_style", value)} />
      <Field label="Moods" kind="tags" options={moods} value={music.moods} onChange={value => setSection("music", "moods", value)} />
      <Field label="Lyrical Themes" kind="tags" options={themes} value={shared.lyrical_themes ?? selectedRecording?.lyrical_themes ?? music.lyrical_themes} onChange={value => setShared("lyrical_themes", value)} />
      <Field label="Similar Artists" kind="tags" value={music.similar_artists} onChange={value => setSection("music", "similar_artists", value)} />
      <Field label="Listening Contexts" kind="tags" options={contexts} value={music.listening_contexts} onChange={value => setSection("music", "listening_contexts", value)} />
      <Field label="Song Pitch" kind="textarea" value={music.song_pitch ?? ""} onChange={value => setSection("music", "song_pitch", value)} />
    </Section>
    <Section title="3. Streaming & Associated Links">
      {([ ["Spotify", "spotify_url"], ["Apple Music", "apple_music_url"], ["Music Video", "youtube_music_video_url"], ["Sky Video", "sky_video_url"], ["Karaoke", "karaoke_url"] ] as const).map(([label, key]) => <Field key={key} label={label} kind="url" value={links[key] ?? song[key] ?? ""} onChange={value => setDetails((current: Obj) => ({ ...current, links: { ...(current.links || {}), [key]: value } }))} placeholder="https://" />)}
      <div className="sm:col-span-2 lg:col-span-3"><p className="text-xs font-medium text-white/50">Additional links</p>{extraLinks.map((link, index) => <div key={`${link.platform}-${index}`} className="mt-2 grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_2.75rem] gap-2"><input aria-label="Link platform" list="extra-stream-platforms" value={link.platform || ""} onChange={event => updateAdditional(extraLinks.map((row, at) => at === index ? { ...row, platform: event.target.value } : row))} className={base}/><input aria-label={`${link.platform || "Streaming"} URL`} type="url" value={link.url || ""} onChange={event => updateAdditional(extraLinks.map((row, at) => at === index ? { ...row, url: event.target.value } : row))} placeholder="https://" className={base}/><button type="button" aria-label={`Remove ${link.platform || "link"}`} onClick={() => updateAdditional(extraLinks.filter((_, at) => at !== index))} className="mt-1.5 min-h-11 rounded-lg border border-white/10 text-white/55">×</button></div>)}<datalist id="extra-stream-platforms">{platformOptions.map(option => <option key={option} value={option}/>)}</datalist><div className="mt-2 flex justify-end"><select aria-label="New link platform" value={newPlatform} onChange={event => setNewPlatform(event.target.value)} className="min-h-10 rounded-l-lg border border-white/10 bg-[#111116] px-3 text-xs text-white">{platformOptions.map(option => <option key={option}>{option}</option>)}</select><button type="button" onClick={() => updateAdditional([...extraLinks, { platform: newPlatform, url: "" }])} className="min-h-10 rounded-r-lg border border-l-0 border-white/10 px-3 text-xs text-pink-200">+ Add Link</button></div></div>
    </Section>
    <Section title="4. Recording & Rights" defaultOpen={false}>
      <div className="sm:col-span-2 lg:col-span-3"><h3 className="text-xs font-bold uppercase tracking-wider text-pink-200">Recording Information</h3></div>
      <Field label="ISRC" value={rights.recording?.isrc ?? ""} onChange={value => setRights("recording", "isrc", value)} />
      <Field label="Recording Artist" value={rights.recording?.artist ?? "CHXNDLER"} onChange={value => setRights("recording", "artist", value)} />
      {(["featured_artists", "producers", "mixing_engineers", "mastering_engineers"] as const).map(field => <Field key={field} label={field.replaceAll("_", " ")} kind="tags" value={rights.recording?.[field]} onChange={value => setRights("recording", field, value)} />)}
      <Field label="Record Label" value={rights.recording?.record_label ?? ""} onChange={value => setRights("recording", "record_label", value)} />
      <Field label="Distributor" value={rights.recording?.distributor ?? ""} onChange={value => setRights("recording", "distributor", value)} placeholder="Only if confirmed" />
      <Field label="Recording Copyright Year (℗)" kind="number" value={rights.recording?.copyright_year ?? ""} onChange={value => setRights("recording", "copyright_year", value)} />
      <Field label="Master Recording Owner" value={rights.recording?.master_owner ?? ""} onChange={value => setRights("recording", "master_owner", value)} />
      <Field label="CHXNDLER Master Ownership %" kind="number" value={rights.recording?.chxndler_master_share ?? ""} onChange={value => setRights("recording", "chxndler_master_share", value)} />
      <SplitField label="Master owner splits" values={rights.recording?.owner_splits || []} onChange={value => setRights("recording", "owner_splits", value)} />
      <div className="sm:col-span-2 lg:col-span-3 border-t border-white/[.07] pt-4"><h3 className="text-xs font-bold uppercase tracking-wider text-pink-200">Composition & Publishing</h3></div>
      <SplitField label="Songwriters and shares" values={composition.contributors?.songwriters || []} onChange={value => setComposition((current: Obj) => ({ ...current, contributors: { ...(current.contributors || {}), songwriters: value } }))} />
      <Field label="Composers" kind="tags" value={composition.contributors?.composers} onChange={value => setComposition((current: Obj) => ({ ...current, contributors: { ...(current.contributors || {}), composers: value } }))} />
      <Field label="Lyricists" kind="tags" value={composition.contributors?.lyricists} onChange={value => setComposition((current: Obj) => ({ ...current, contributors: { ...(current.contributors || {}), lyricists: value } }))} />
      <Field label="Publishing Company" value={composition.publishing_company ?? ""} onChange={value => setComposition((current: Obj) => ({ ...current, publishing_company: value }))} />
      <Field label="PRO" kind="choice" options={["ASCAP", "BMI", "SESAC", "GMR", "Other", "None"]} value={composition.pro ?? ""} onChange={value => setComposition((current: Obj) => ({ ...current, pro: value }))} />
      <Field label="IPI / CAE Number" value={composition.ipi_cae ?? ""} onChange={value => setComposition((current: Obj) => ({ ...current, ipi_cae: value }))} />
      <Field label="ISWC" value={composition.iswc ?? ""} onChange={value => setComposition((current: Obj) => ({ ...current, iswc: value }))} />
      <Field label="PRO Work ID" value={composition.pro_work_id ?? ""} onChange={value => setComposition((current: Obj) => ({ ...current, pro_work_id: value }))} />
      <Field label="Composition Copyright Year" kind="number" value={composition.copyright_year ?? ""} onChange={value => setComposition((current: Obj) => ({ ...current, copyright_year: value }))} />
      <Field label="CHXNDLER Publishing Ownership %" kind="number" value={composition.chxndler_publishing_share ?? ""} onChange={value => setComposition((current: Obj) => ({ ...current, chxndler_publishing_share: value }))} />
      <Field label="Publishing Registration Status" kind="choice" options={["Not Registered", "Pending", "Registered", "Unknown"]} value={composition.registration_status ?? "Unknown"} onChange={value => setComposition((current: Obj) => ({ ...current, registration_status: value }))} />
      <div className="sm:col-span-2 lg:col-span-3 border-t border-white/[.07] pt-4"><h3 className="text-xs font-bold uppercase tracking-wider text-pink-200">Licensing & Rights Clearance</h3></div>
      {([ ["master_rights_controlled", "Master Rights Controlled", ["Yes", "No", "Partial", "Unknown"]], ["composition_rights_controlled", "Composition Rights Controlled", ["Yes", "No", "Partial", "Unknown"]], ["one_stop_clearance", "One-Stop Clearance", ["Yes", "No", "Unknown"]], ["sync_availability", "Sync Licensing Availability", ["Available", "Restricted", "Not Available", "Unknown"]], ["samples_used", "Samples Used", ["Yes", "No", "Unknown"]], ["sample_clearance", "Sample Clearance Status", ["Not Applicable", "Pending", "Cleared", "Unknown"]], ["cover_licensing", "Cover Licensing Status", ["Not Applicable", "Required", "Pending", "Obtained", "Unknown"]] ] as const).map(([field, label, options]) => <Field key={field} label={label} kind="choice" options={[...options]} value={rights.clearance?.[field] ?? "Unknown"} onChange={value => setRights("clearance", field, value)} />)}
      <Field label="Rights Restrictions" kind="textarea" value={rights.clearance?.restrictions ?? ""} onChange={value => setRights("clearance", "restrictions", value)} />
      <Field label="Rights Notes (internal)" kind="textarea" value={rights.clearance?.notes ?? ""} onChange={value => setRights("clearance", "notes", value)} />
      <Field label="Associated Agreements / rights documents" kind="tags" value={rights.clearance?.documents} onChange={value => setRights("clearance", "documents", value)} />
      <div className="sm:col-span-2 lg:col-span-3"><p className="text-xs font-medium text-white/50">Existing collaboration agreements</p>{agreements.length ? <ul className="mt-2 flex flex-wrap gap-2">{agreements.map(agreement => <li key={agreement.id}><a href={`/admin/collaborations/${agreement.id}`} className="inline-flex min-h-9 items-center rounded-full border border-white/10 px-3 text-xs text-pink-100 hover:border-[#EF43A3]/45">{agreement.artist_name || agreement.contribution_type || "Collaboration"} · {agreement.agreement_status || agreement.status}</a></li>)}</ul> : <p className="mt-1 text-xs text-white/35">No associated collaboration agreements.</p>}</div>
    </Section>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[.08] pt-4"><span aria-live="polite" className={`text-xs ${notice.includes("saved") ? "text-emerald-300" : notice ? "text-rose-200" : "text-white/35"}`}>{notice}</span><button type="button" disabled={saving} onClick={() => void save()} className="min-h-11 rounded-lg bg-[#EF43A3] px-5 text-sm font-bold text-[#170d14] disabled:opacity-55">{saving ? "Saving…" : "Save Song Details"}</button></div>
  </div>;
}
