"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { songs as catalog } from "@/lib/songs-consolidated";
import { supabaseTrackUrl } from "@/lib/supabaseTrackUrl";
import { laybackUrl } from "@/lib/layback";
import { releaseAudioSrc } from "@/components/brand-pitch/artistRelease";
import { songCoverPath } from "@/lib/songCover";
import RehearsalAudioPlayer from "@/components/admin/RehearsalAudioPlayer";

type SongInfo = { title: string; key: string; capo: string; shape: string; slug?: string; cover?: string; readyForCollab?: boolean };
// savedLyrics is the song's lyrics as last loaded, so edits and notes made here can be told apart from them.
type PracticeEntry = SongInfo & { id: string; lyrics: string; savedLyrics?: string };
function PracticeLyricsEditor({ value, onChange, title }: { value: string; onChange: (value: string) => void; title: string }) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [value]);
  return <textarea ref={textareaRef} aria-label={`Lyrics and production notes for ${title}`} value={value} onChange={event => onChange(event.target.value)} placeholder="Lyrics load automatically when available. Add production notes here…" rows={1} className="-ml-2 mt-2 min-h-48 w-[calc(100%+1rem)] resize-none overflow-hidden bg-transparent px-2 py-1 text-center text-sm leading-6 text-white placeholder:text-white/25 focus:outline-none" />;
}
const catalogInfo: SongInfo[] = [
  { title: "A LITTLE SOUL", key: "A#", capo: "3", shape: "G" },
  { title: "ALMOST HUMAN", key: "A#", capo: "3", shape: "G" }, { title: "ALMOST HUMAN (ACOUSTIC)", key: "A#", capo: "3", shape: "G" },
  { title: "ALONE", key: "E", capo: "3", shape: "C" }, { title: "ALONE (ACOUSTIC)", key: "E", capo: "3", shape: "C" },
  { title: "ALWAYS ON MY MIND", key: "D#", capo: "3", shape: "C" }, { title: "ALWAYS ON MY MIND (ACOUSTIC)", key: "D#", capo: "3", shape: "C" }, { title: "ALWAYS ON MY MIND (REMIX)", key: "B", capo: "0", shape: "B" },
  { title: "AMERICAN DREAM", key: "A#", capo: "3", shape: "G" }, { title: "AMERICAN DREAM (ACOUSTIC)", key: "A#", capo: "3", shape: "G" },
  { title: "AM I PRETTY WHEN I CRY", key: "D", capo: "2", shape: "C" }, { title: "AM I PRETTY WHEN I CRY (ACOUSTIC)", key: "D", capo: "2", shape: "C" },
  { title: "BABY", key: "A#", capo: "3", shape: "G" }, { title: "BAD IDEA", key: "G", capo: "0", shape: "G" },
  { title: "BE MY BEE", key: "B", capo: "4", shape: "G" }, { title: "BE MY BEE (ACOUSTIC)", key: "B", capo: "4", shape: "G" },
  { title: "BLUE", key: "G", capo: "0", shape: "G" }, { title: "BLUE (ACOUSTIC)", key: "G", capo: "0", shape: "G" },
  { title: "BRAIN FREEZE", key: "", capo: "", shape: "" },
  { title: "CHEERLEADER", key: "E", capo: "4", shape: "C" }, { title: "CHEERLEADER (ACOUSTIC)", key: "E", capo: "4", shape: "C" },
  { title: "COLLIDE", key: "B", capo: "0", shape: "B" }, { title: "COLORS OF OUR HOME", key: "A#", capo: "3", shape: "G" }, { title: "COLORS OF OUR HOME (ACOUSTIC)", key: "A#", capo: "3", shape: "G" }, { title: "COLORS OF OUR HOME (BLUMA Game Soundtrack)", key: "", capo: "", shape: "" },
  { title: "EMO GIRL", key: "C", capo: "0", shape: "C" }, { title: "FEELING THIS", key: "C#", capo: "0", shape: "C" },
  { title: "GAME BOY HEART (ゲームボーイの心)", key: "", capo: "", shape: "" },
  { title: "HAPPY MEAL", key: "A#", capo: "3", shape: "G" }, { title: "HAPPY MEAL (ACOUSTIC)", key: "A#", capo: "3", shape: "G" },
  { title: "IN YOUR DREAMS", key: "C#", capo: "", shape: "" },
  { title: "PLAY HOUSE", key: "F# Major", capo: "6", shape: "C" },
  { title: "HOLY", key: "F", capo: "4", shape: "C" }, { title: "HOME", key: "D", capo: "2", shape: "C" }, { title: "HOME (ACOUSTIC)", key: "D", capo: "2", shape: "C" },
  { title: "HOUSE PARTY", key: "A", capo: "2", shape: "G" }, { title: "HOUSE PARTY (ACOUSTIC)", key: "A", capo: "2", shape: "G" },
  { title: "HOW TO LOVE", key: "B", capo: "4", shape: "G" },
  { title: "I LIKE ME BETTER", key: "A", capo: "2", shape: "G" }, { title: "I MIGHT FALL IN LOVE WITH YOU", key: "F#", capo: "2", shape: "E" }, { title: "I MIGHT FALL IN LOVE WITH YOU (ACOUSTIC)", key: "F#", capo: "2", shape: "E" }, { title: "I WANT CANDY", key: "", capo: "", shape: "" },
  { title: "I WOULD DIE FOR YOUR LOVE", key: "A#", capo: "3", shape: "G" }, { title: "I WOULD DIE FOR YOUR LOVE (ACOUSTIC)", key: "A#", capo: "3", shape: "G" },
  { title: "KID FOREVER (永遠の子供)", key: "", capo: "", shape: "" },
  { title: "LETTING GO", key: "F", capo: "5", shape: "C" }, { title: "LIKE THIS", key: "B", capo: "4", shape: "G" },
  { title: "LITTLE BLACK HEART", key: "G#", capo: "1", shape: "G" }, { title: "LITTLE BLACK HEART (ACOUSTIC)", key: "G#", capo: "1", shape: "G" }, { title: "LOST IN BERMUDA", key: "A#", capo: "3", shape: "G" }, { title: "LOVE", key: "", capo: "", shape: "" },
  { title: "LOVE ME", key: "D#", capo: "3", shape: "C" }, { title: "LOVE ME (ACOUSTIC)", key: "D#", capo: "3", shape: "C" }, { title: "LOVE ME (REMIX)", key: "", capo: "", shape: "" },
  { title: "MAKE BELIEVE", key: "G", capo: "0", shape: "G" }, { title: "MR.BRIGHTSIDE", key: "C#", capo: "1", shape: "C" }, { title: "MY MOM THINKS I'M FAMOUS", key: "A", capo: "2", shape: "G" }, { title: "MY MOM THINKS I'M FAMOUS (ACOUSTIC)", key: "A", capo: "2", shape: "G" },
  { title: "OCEAN GIRL", key: "C", capo: "0", shape: "C" }, { title: "OCEAN GIRL (ACOUSTIC)", key: "C", capo: "0", shape: "C" }, { title: "OCEAN GIRL (REMIX)", key: "C", capo: "0", shape: "C" },
  { title: "PARIS", key: "A", capo: "2", shape: "G" }, { title: "PLAYDOUGH", key: "C", capo: "5", shape: "F" }, { title: "POKÉMON", key: "D", capo: "2", shape: "C" }, { title: "POKÉMON (ACOUSTIC)", key: "D", capo: "2", shape: "C" }, { title: "PINK MOON", key: "C", capo: "0", shape: "E" },
  { title: "SOMEBODY TOO", key: "C", capo: "0", shape: "C" }, { title: "SOMEBODY TOO (ACOUSTIC)", key: "C", capo: "0", shape: "C" }, { title: "SOMEBODY TO LOVE", key: "E", capo: "0", shape: "E" }, { title: "STUDIO", key: "A#", capo: "3", shape: "G" },
  { title: "SUGAR, WE'RE GOING DOWN", key: "C", capo: "0", shape: "C" }, { title: "SUGAR, WE'RE GOING DOWN (REMIX)", key: "", capo: "", shape: "" }, { title: "SUPERSTAR", key: "D#", capo: "3", shape: "C" }, { title: "SUPERSTAR (ACOUSTIC)", key: "D#", capo: "3", shape: "C" },
  { title: "THE AFTER PARTY", key: "", capo: "", shape: "" }, { title: "THREE CHEERS FOR FIVE YEARS", key: "B", capo: "0", shape: "B" }, { title: "TIENES UN AMIGO", key: "E", capo: "0", shape: "E" }, { title: "TIDE IN", key: "D#", capo: "3", shape: "C" },
  { title: "WE’RE JUST FRIENDS", key: "C", capo: "0", shape: "C" }, { title: "WE’RE JUST FRIENDS (ACOUSTIC)", key: "C", capo: "0", shape: "C" }, { title: "WE’RE JUST FRIENDS (DMVRCO Remix)", key: "C", capo: "", shape: "" }, { title: "WE’RE JUST FRIENDS (MICKEY JAS REMIX)", key: "C", capo: "", shape: "" },
  { title: "WOW NO COW", key: "G minor", capo: "", shape: "" },
  { title: "WHAT'S MY AGE AGAIN", key: "F#", capo: "5", shape: "C" }, { title: "WHO TAUGHT YOU TO LOVE?", key: "D#", capo: "3", shape: "C" },
  { title: "YOU FEEL IT", key: "A#", capo: "3", shape: "G" }, { title: "YOU FEEL IT (ACOUSTIC)", key: "A#", capo: "3", shape: "G" },
];
const catalogInfoByTitle = new Map(catalogInfo.map(info => [info.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""), info]));
const practiceCatalog: SongInfo[] = catalog.map(song => {
  const key = song.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const info = catalogInfoByTitle.get(key) || (song.slug === "mr-brightside-killers-cover" ? catalogInfoByTitle.get("mrbrightside") : undefined);
  return { title: song.title, slug: song.slug, cover: songCoverPath(song.slug, song.title), key: info?.key ?? "", capo: info?.capo ?? "", shape: info?.shape ?? "" };
});
function titleKey(title: string) { return title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
function metadataForTitle(title: string) { return catalogInfoByTitle.get(titleKey(title)) || practiceCatalog.find(info => titleKey(info.title) === titleKey(title)) || null; }
export function practiceInfoFor(title: string) { return metadataForTitle(title); }
export const PRACTICE_STORAGE_KEY = "chxndler-admin-practice-v1";
function slugify(title: string) { return title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
// Each of the 12 keys gets its own hue, 30° apart around the color wheel.
// "F# Major", "G minor" and flats such as "Bb" use their root note's color.
function keyHue(key: string) {
  const match = key.trim().match(/^([A-Ga-g])\s*([#♯b♭]?)/);
  if (!match) return null;
  const natural: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const accidental = match[2] === "#" || match[2] === "♯" ? 1 : match[2] === "b" || match[2] === "♭" ? -1 : 0;
  const pitchClass = (natural[match[1].toUpperCase()] + accidental + 12) % 12;
  return pitchClass * 30;
}
function keyColor(key: string) {
  const hue = keyHue(key);
  return hue === null ? "#d4d4dc" : `hsl(${hue} 85% 68%)`;
}
// Tight glow that hugs the characters like a neon tube, without lighting the area around them.
// Neon glow for a key's color; capo and shape keep their own fixed hues.
const CAPO_HUE = 195;
const SHAPE_HUE = 42;
function neonStyle(hue: number | null) {
  if (hue === null) return { color: "rgba(255,255,255,.45)" };
  return { color: `hsl(${hue} 95% 72%)`, textShadow: `0 0 .06em hsl(${hue} 100% 85% / .9), 0 0 .28em hsl(${hue} 100% 58% / .75)` };
}
function tileStyle(key: string) {
  const hue = keyHue(key);
  if (hue === null) return undefined;
  return { borderColor: `hsl(${hue} 90% 66% / .85)`, boxShadow: `0 0 .9rem hsl(${hue} 90% 60% / .35), inset 0 0 .9rem hsl(${hue} 90% 60% / .08)` };
}
function PracticeStat({ label, value, hue }: { label: string; value: string; hue: number | null }) {
  return <span className="flex min-w-0 flex-col items-start">
    <span title={value || undefined} className="max-w-full break-words text-xl font-black leading-none tabular-nums sm:text-2xl" style={neonStyle(value ? hue : null)}>{value || "—"}</span>
    <span className="mt-1.5 text-[.6rem] font-bold uppercase tracking-[.18em] text-white/45">{label}</span>
  </span>;
}
function keyChipStyle(key: string) {
  const hue = keyHue(key);
  if (hue === null) return { color: "rgba(255,255,255,.55)", borderColor: "rgba(255,255,255,.12)", backgroundColor: "rgba(255,255,255,.04)" };
  return { color: `hsl(${hue} 85% 72%)`, borderColor: `hsl(${hue} 85% 68% / .35)`, backgroundColor: `hsl(${hue} 85% 68% / .12)` };
}

export default function PracticeTab({ campaignSong = "", date }: { campaignSong?: string; date: string }) {
  const [entries, setEntries] = useState<PracticeEntry[]>([]), [selected, setSelected] = useState("");
  const [catalogSongs, setCatalogSongs] = useState<SongInfo[]>(practiceCatalog);
  const [collapsedSongs, setCollapsedSongs] = useState<Set<string>>(() => new Set());
  const [collapsedLyrics, setCollapsedLyrics] = useState<Set<string>>(() => new Set());
  const [songSearch, setSongSearch] = useState("");
  const [songPickerOpen, setSongPickerOpen] = useState(false);
  const songPickerButton = useRef<HTMLButtonElement>(null);
  const [songPickerPosition, setSongPickerPosition] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const lyricsRequests = useRef(new Set<string>());
  const activeDate = useRef(date);
  activeDate.current = date;
  useEffect(() => {
    let active = true;
    fetch("/api/admin/song-tracker", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(data => {
      if (!active || !Array.isArray(data?.songs)) return;
      const rows = data.songs.map((song: { title: string; slug: string; ready_for_collab?: boolean; collaboration_enabled?: boolean }) => {
        const savedInfo = metadataForTitle(song.title);
        return { title: song.title, slug: song.slug, key: savedInfo?.key || "", capo: savedInfo?.capo || "", shape: savedInfo?.shape || "", cover: songCoverPath(song.slug, song.title), readyForCollab: song.ready_for_collab === true || song.collaboration_enabled === true };
      });
      const seen = new Set(rows.map((song: SongInfo) => titleKey(song.title)));
      setCatalogSongs([...rows, ...practiceCatalog.filter(song => !seen.has(titleKey(song.title)))]);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    try { const all = JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY) || "{}"); setEntries(Array.isArray(all[date]) ? all[date] : []); }
    catch { setEntries([]); }
  }, [date]);
  useEffect(() => {
    if (campaignSong && catalogSongs.some(song => song.title === campaignSong)) {
      setSelected(entries.some(entry => entry.title === campaignSong) ? "" : campaignSong);
    }
  }, [campaignSong, entries, catalogSongs]);
  useEffect(() => {
    for (const entry of entries) {
      const song = catalogSongs.find(item => titleKey(item.title) === titleKey(entry.title)) || catalog.find(item => slugify(item.title) === slugify(entry.title) || (slugify(entry.title) === "mr-brightside" && item.slug === "mr-brightside-killers-cover"));
      const songSlug = song?.slug || entry.slug;
      if (!songSlug) continue;
      const requestKey = `${date}:${entry.id}:${songSlug}`;
      if (lyricsRequests.current.has(requestKey)) continue;
      lyricsRequests.current.add(requestKey);
      fetch(`/api/lyrics/${encodeURIComponent(songSlug)}`, { cache: "no-store" })
        .then(response => response.ok ? response.json() : null)
        .then(data => {
          const content = typeof data?.content === "string" ? data.content.trim() : "";
          if (activeDate.current !== date) { lyricsRequests.current.delete(requestKey); return; }
          if (!content) return;
          setEntries(current => {
            const next = current.map(item => item.id === entry.id && (!item.lyrics.trim() || item.lyrics === item.savedLyrics || item.lyrics === content) ? { ...item, lyrics: content, savedLyrics: content } : item);
            try { const all = JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY) || "{}"); all[date] = next; localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(all)); } catch {}
            return next;
          });
        })
        .catch(() => { lyricsRequests.current.delete(requestKey); });
    }
  }, [entries, date, catalogSongs]);
  const choices = catalogSongs;
  const filteredChoices = useMemo(() => choices.filter(song => song.title.toLowerCase().includes(songSearch.toLowerCase())), [choices, songSearch]);
  useEffect(() => {
    if (!songPickerOpen) { setSongPickerPosition(null); return; }
    const updatePosition = () => {
      const rect = songPickerButton.current?.getBoundingClientRect();
      if (!rect) return;
      const maxHeight = Math.min(window.innerHeight * 0.72, window.innerHeight - 32);
      const availableBelow = window.innerHeight - rect.bottom - 16;
      const height = Math.min(maxHeight, Math.max(180, availableBelow));
      const top = availableBelow < 360 && rect.top > height + 16 ? rect.top - height - 8 : rect.bottom + 8;
      const width = Math.min(Math.max(rect.width, 440), window.innerWidth - 32);
      const left = Math.min(Math.max(16, rect.left), window.innerWidth - width - 16);
      setSongPickerPosition({ top, left, width, height });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => { window.removeEventListener("resize", updatePosition); window.removeEventListener("scroll", updatePosition, true); };
  }, [songPickerOpen]);
  function persist(next: PracticeEntry[]) {
    setEntries(next);
    try { const all = JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY) || "{}"); all[date] = next; localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(all)); }
    catch {}
  }
  function addSong(title = selected) {
    const song = catalogSongs.find(item => item.title === title); if (!song) return;
    persist([...entries, { ...song, id: `${Date.now()}-${Math.random()}`, lyrics: "" }]); setSelected(""); setSongSearch(""); setSongPickerOpen(false);
  }
  const trackFor = (title: string) => catalogSongs.find(song => titleKey(song.title) === titleKey(title)) || catalog.find(song => slugify(song.title) === slugify(title) || (slugify(title) === "mr-brightside" && song.slug === "mr-brightside-killers-cover"));
  return <section>
    <div className="mb-5 flex flex-wrap gap-2">
      <div className="relative min-w-0 flex-1">
        <button ref={songPickerButton} type="button" aria-haspopup="listbox" aria-expanded={songPickerOpen} onClick={() => setSongPickerOpen(open => !open)} className="flex h-14 w-full items-center justify-between gap-3 rounded-lg border border-[#ff66b4] bg-[#111116] px-4 text-left text-sm shadow-[0_0_.5rem_rgba(255,102,180,.65),0_0_1.1rem_rgba(255,102,180,.3),inset_0_0_.5rem_rgba(255,102,180,.15)] focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff66b4]"><span className="font-bold text-[#ff66b4]">{selected || "SONG"}</span><span className="text-[#ff66b4]">⌄</span></button>
        {songPickerOpen && songPickerPosition && <div style={{ position: "fixed", top: songPickerPosition.top, left: songPickerPosition.left, width: songPickerPosition.width, height: songPickerPosition.height }} className="z-[150] flex flex-col overflow-hidden rounded-xl border border-white/15 bg-[#17171c] shadow-2xl">
          <input autoFocus type="search" value={songSearch} onChange={event => setSongSearch(event.target.value)} placeholder="Search songs…" aria-label="Search songs to practice" className="w-full border-b border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-white/35"/>
          <p className="border-b border-white/[.06] px-4 py-2 text-[.65rem] font-bold uppercase tracking-[.12em] text-white/40">{choices.length} songs available</p>
          <div role="listbox" aria-label="Songs to practice" className="min-h-0 flex-1 overflow-y-auto p-1.5">{filteredChoices.map(song => <button key={song.title} type="button" role="option" aria-selected={false} onClick={() => { addSong(song.title); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-white/[.07]"><img src={song.cover || songCoverPath(song.slug || slugify(song.title), song.title)} alt="" onError={event => { event.currentTarget.style.display = "none"; }} className="h-12 w-12 shrink-0 rounded-md border border-white/10 object-cover"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold" style={{ color: keyColor(song.key) }}>{song.title}</span><span className="mt-1 flex flex-wrap gap-1.5 text-[.65rem]"><span className="rounded border px-1.5 py-0.5" style={keyChipStyle(song.key)}>Key: {song.key || "—"}</span><span className="rounded border border-sky-300/20 bg-sky-300/[.08] px-1.5 py-0.5 text-sky-200">Capo: {song.capo || "—"}</span><span className="rounded border border-amber-300/20 bg-amber-300/[.08] px-1.5 py-0.5 text-amber-200">Shape: {song.shape || "—"}</span></span></span></button>)}{!filteredChoices.length && <p className="px-3 py-5 text-center text-sm text-white/40">No songs found.</p>}</div>
        </div>}
      </div>
    </div>
    {!entries.length ? <div className="rounded-xl border border-dashed border-white/15 p-10 text-center text-sm text-white/45">No songs added for this date yet. Choose one above and press +.</div> : <div className="space-y-4">{entries.map(entry => {
      const song = trackFor(entry.title); const slug = song?.slug || slugify(entry.title); const original = song ? releaseAudioSrc(slug) : supabaseTrackUrl(`${slug}.mp3`); const layback = laybackUrl(slug);
      const songCollapsed = collapsedSongs.has(entry.id);
      const songContentId = `practice-song-content-${entry.id}`;
      return <article key={entry.id} className="overflow-hidden rounded-xl border border-white/10 bg-white/[.025]" style={tileStyle(entry.key)}>
        <div className="relative">
          <button type="button" aria-expanded={!songCollapsed} aria-controls={songContentId} aria-label={`${songCollapsed ? "Expand" : "Collapse"} ${entry.title} practice tile`} onClick={() => setCollapsedSongs(current => { const next = new Set(current); if (next.has(entry.id)) next.delete(entry.id); else next.add(entry.id); return next; })} className="flex w-full items-center gap-4 p-4 pr-14 text-left transition hover:bg-white/[.025]">
            {(entry.cover || song?.cover) && <img src={entry.cover || song?.cover} alt={`${entry.title} cover art`} className="h-16 w-16 rounded-lg object-cover" />}
            <span className="min-w-0 flex-1"><span className="block font-bold" style={{ color: keyColor(entry.key) }}>{entry.title}</span><span className="mt-3 grid max-w-sm grid-cols-3 gap-3 sm:gap-6"><PracticeStat label="Key" value={entry.key} hue={keyHue(entry.key)}/><PracticeStat label="Capo" value={entry.capo} hue={CAPO_HUE}/><PracticeStat label="Shape" value={entry.shape} hue={SHAPE_HUE}/></span></span>
          </button>
          <button type="button" onClick={() => persist(entries.filter(item => item.id !== entry.id))} aria-label={`Remove ${entry.title} from practice`} title="Remove song" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center text-[#ff66b4] transition hover:text-white"><svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg></button>
        </div>
        {!songCollapsed && <div id={songContentId}><div className="border-t border-white/10 p-4"><RehearsalAudioPlayer fullSrc={original} laybackSrc={layback}/></div>
        <div className="border-t border-white/10 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><button type="button" aria-expanded={!collapsedLyrics.has(entry.id)} aria-controls={`practice-lyrics-${entry.id}`} onClick={() => setCollapsedLyrics(current => { const next = new Set(current); if (next.has(entry.id)) next.delete(entry.id); else next.add(entry.id); return next; })} className="inline-flex items-center gap-2 text-left text-[.65rem] font-bold uppercase tracking-[.15em] text-white/50 transition hover:text-white/80"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className={`h-4 w-4 transition-transform ${collapsedLyrics.has(entry.id) ? "-rotate-90" : ""}`}><path strokeLinecap="round" strokeLinejoin="round" d="m5 7 5 5 5-5"/></svg><span>LYRICS / PRODUCTION NOTES</span></button>{!entry.lyrics.trim() && <span className="text-[.65rem] text-white/35">No lyrics yet</span>}</div>{!collapsedLyrics.has(entry.id) && <div id={`practice-lyrics-${entry.id}`}><PracticeLyricsEditor title={entry.title} value={entry.lyrics} onChange={value => persist(entries.map(item => item.id === entry.id ? { ...item, lyrics: value } : item))}/></div>}</div></div>}
      </article>;
    })}</div>}
  </section>;
}
