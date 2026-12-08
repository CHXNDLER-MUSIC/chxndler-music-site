"use client";

import { useEffect, useMemo, useState } from "react";
import { playlistOutreachTemplates } from "@/lib/playlistOutreachTemplates";
import { supabaseBrowser } from "@/lib/supabase-browser";

type Template = { id: string; name: string; channel: string; subject?: string; previewText?: string; body: string };

const templates: Template[] = [
  ...playlistOutreachTemplates,
  {
    id: "card-giveaway-personal",
    name: "Golden Card · Personal",
    channel: "DM / email",
    body: "Thought y’all might appreciate this! 👽\n\nEveryone can claim a free CHXNDLER card, and one random person is going to get the Golden Card, which wins a free custom song. I’ll write and produce it completely free.\nHope you enjoy it, and if someone comes to mind who’d love this too, I’d really appreciate you passing it along. Good luck! 💛\n\n— {{sender_name}}",
  },
  {
    id: "card-giveaway-share",
    name: "Golden Card · Share",
    channel: "DM / email",
    body: "Thought you might appreciate this! 👽\n\nThe Golden Card giveaway is officially live! Just head to {{website}} and click “Claim Your CHXNDLER Card.” One random person will pull the Golden Card and win a song that I’ll write and produce for them for free.\n\nIf you know someone who’d be into this, would really appreciate you sending it their way. Good luck! 🤘🏼\n\n— {{sender_name}}",
  },
  {
    id: "booking-intro",
    name: "Booking · Warm introduction",
    channel: "DM / email",
    body: "Hey {{contact_first_name}}! My name's {{sender_name}}, and I'm a good friend of {{mutual_contact}}. I came to see {{band_name}} at {{venue}} a couple of weeks ago, and you guys absolutely killed it.\nI'm an alt-electro pop artist based in {{city}}, and I go by CHXNDLER. I'm looking to book more shows around {{city}}, and {{mutual_contact}} mentioned that you handle bookings for {{band_name}}, so they suggested I reach out to you directly.\nI'd love to chat and hear any advice you have on getting booked at venues like {{venue}} or elsewhere in the city.\nHere's my music: {{music_link}}\nThanks! Hope to meet you soon!",
  },
  {
    id: "website-launch",
    name: "Heartverse · Website launch",
    channel: "Email",
    subject: "You’re invited into the Heartverse",
    body: "Hi {{first_name}},\n\nIt's been a while! I wanted to share something I've been pouring my heart into over the past year.\nYou may have heard that I made the decision to leave my corporate career to pursue music full time. Since then, I've been writing songs, creating music videos, performing live, and building something called the Heartverse.\nToday, I'm excited to finally invite you in.\nThe Heartverse is more than a website. It's a world built around the music, the stories, and the community.\nTo celebrate the launch, everyone can claim a free CHXNDLER Card. One randomly selected person will receive the Golden CHXNDLER Card and win a custom song that I'll write and produce just for them.\nWhether you've been following along from the beginning or we're just reconnecting, I'd love for you to be part of it.\n⭐️ Claim Your Free CHXNDLER Card → {{website}}\n\nThank you for taking a few minutes to read this. Building CHXNDLER has been one of the most rewarding experiences of my life, and I'm incredibly grateful to everyone who's supported me along the way.\n\nSee you inside. 🩷\n\n🎵 LISTEN: Spotify {{spotify_link}} | Apple {{apple_music_link}}\n⭐️ FOLLOW: Instagram {{instagram_link}} | TikTok {{tiktok_link}} | YouTube {{youtube_link}} | Facebook {{facebook_link}}\n\nP.S. If you know someone who might enjoy the Heartverse, I'd really appreciate you sharing this with them. Every new Alien helps us build this world together. 👽\n\n— {{sender_name}}",
  },
  {
    id: "booking-show-intro",
    name: "Booking · Show inquiry",
    channel: "Email",
    subject: "CHXNDLER · Booking inquiry for {{venue}}",
    body: "Hi {{contact_first_name}},\n\nMy name is {{sender_name}}, and I perform under the artist name CHXNDLER. I'm a friend of {{mutual_contact}}, and they thought we should connect.\n\nI recorded a short video to introduce myself, and I've attached my EPK so you can get a feel for the project.\n\nIntro Video: {{intro_video_link}}\n\nIf you have any upcoming dates that might be a good fit, I'd love to be considered for an upcoming show at {{venue}}.\n\nThanks for your time, and I hope to hear from you.\n\n{{website}}",
  },
  {
    id: "booking-show-venue",
    name: "Booking · Venue-specific",
    channel: "Email",
    subject: "CHXNDLER · Show inquiry for {{venue}}",
    body: "Hi {{venue}},\n\nMy name is {{sender_name}}, and I make music under the name CHXNDLER.\nI came to {{venue}} recently and really loved the atmosphere and sense of community. It felt like the kind of place where my project would fit in, so I wanted to reach out.\nI recorded a short video to introduce myself, and I've attached my one-page EPK so you can get a feel for what I do.\n\nIntro Video: {{intro_video_link}}\n\nIf you have any upcoming dates that you think could be a good fit, I'd love to be considered for a show.\nThanks for your time, and I hope to hear from you.\n\nBest,\n{{sender_name}} (CHXNDLER)\n{{website}}",
  },
  {
    id: "social-intro",
    name: "Social · Heartverse intro",
    channel: "Social / bio",
    body: "Aliens… welcome to the Heartverse.\n\nLive alt-pop, raw emotion, and real connection.\nIf you’ve ever felt like you don’t fully belong… you’re in the right place.\n\nJoin the world → {{website}}\nFollow to stay connected 🛸",
  },
];

const samples: Record<string, string> = {
  first_name: "Alex", contact_first_name: "Jason", sender_name: "Chandler", mutual_contact: "JP",
  band_name: "Recess", venue: "Mercury Lounge", city: "Brooklyn", website: "https://chxndler.world",
  music_link: "https://www.youtube.com/@chxndlerthealien", intro_video_link: "[Add intro video link]",
  spotify_link: "[Spotify link]", apple_music_link: "[Apple Music link]", instagram_link: "[Instagram link]",
  tiktok_link: "[TikTok link]", youtube_link: "https://www.youtube.com/@chxndlerthealien", facebook_link: "[Facebook link]",
  recipient_first_name: "Alex", recipient_display_name: "Alex Rivera", song_title: "OCEAN GIRL", playlist_name: "Late Night Indie", playlist_names: "Late Night Indie", personalized_pitch: "I came across your Late Night Indie playlist and thought OCEAN GIRL could be a fit for its late-night alternative pop sound.", release_date_clause: " on August 8.", private_invitation_url: "https://chxndler.world/playlist-invite/sample-preview", match_reason: "Its intimate, atmospheric feel could sit naturally alongside the songs you feature.",
};
const inputClass = "w-full rounded-lg border border-white/10 bg-[#101014] px-3 py-2 text-sm text-white";
type SetlistSong = { id: string; title: string; musical_key: string | null; bpm: number | null; capo_fret: number | null; chord_shape: string | null };

export default function OutreachTemplatesTab() {
  const [selectedId, setSelectedId] = useState(templates[0].id);
  const [values, setValues] = useState(samples);
  const [subjectDraft, setSubjectDraft] = useState(templates[0].subject || "");
  const [bodyDraft, setBodyDraft] = useState(templates[0].body);
  const [previewDraft, setPreviewDraft] = useState(templates[0].previewText || "");
  const [templateOverrides, setTemplateOverrides] = useState<Record<string, Partial<Template>>>({});
  const [copied, setCopied] = useState(false);
  const [testEmail, setTestEmail] = useState("alien@chxndler.world");
  const [sendingTest, setSendingTest] = useState(false);
  const [testNotice, setTestNotice] = useState("");
  const [catalogSongs, setCatalogSongs] = useState<SetlistSong[]>([]);
  const [setlistIds, setSetlistIds] = useState<string[]>([]);
  const [songSearch, setSongSearch] = useState("");
  const [setlistCopied, setSetlistCopied] = useState(false);
  const [songLoadError, setSongLoadError] = useState("");
  const template = templates.find(item => item.id === selectedId) || templates[0];
  useEffect(() => { void supabaseBrowser.from("songs").select("id,title,musical_key,bpm,capo_fret,chord_shape").order("title").then(({ data, error }) => { if (error) setSongLoadError(error.message); else setCatalogSongs((data || []) as SetlistSong[]); }); }, []);
  const selectedSongs = setlistIds.map(id => catalogSongs.find(song => song.id === id)).filter((song): song is SetlistSong => !!song);
  const setlistText = selectedSongs.map((song, index) => `${index + 1}. ${song.title} · Key: ${song.musical_key || "—"} · BPM: ${song.bpm ?? "—"} · Capo: ${song.capo_fret ?? "—"} · Shape: ${song.chord_shape || "—"}`).join("\n");
  const availableSongs = catalogSongs.filter(song => !setlistIds.includes(song.id) && song.title.toLowerCase().includes(songSearch.toLowerCase()));
  useEffect(() => { try { setTemplateOverrides(JSON.parse(localStorage.getItem("chxndler-outreach-template-edits") || "{}")); } catch { setTemplateOverrides({}); } }, []);
  useEffect(() => { const saved = templateOverrides[selectedId] || {}; setSubjectDraft(saved.subject ?? template.subject ?? ""); setBodyDraft(saved.body ?? template.body); setPreviewDraft(saved.previewText ?? template.previewText ?? ""); }, [selectedId, templateOverrides]);
  function editTemplate(field: "subject" | "previewText" | "body", value: string) {
    const next = { ...templateOverrides, [selectedId]: { ...templateOverrides[selectedId], [field]: value } };
    setTemplateOverrides(next);
    try { localStorage.setItem("chxndler-outreach-template-edits", JSON.stringify(next)); } catch { /* Template edits remain usable for this session when storage is unavailable. */ }
    if (field === "subject") setSubjectDraft(value);
    if (field === "body") setBodyDraft(value);
    if (field === "previewText") setPreviewDraft(value);
  }
  const variables = useMemo(() => [...new Set(`${subjectDraft}\n${bodyDraft}\n${previewDraft}`.match(/{{\s*([\w]+)\s*}}/g) || [])].map(match => match.replace(/[{}\s]/g, "")), [subjectDraft, bodyDraft, previewDraft]);
  const render = (value: string) => value.replace(/{{\s*([\w]+)\s*}}/g, (_match, key: string) => values[key] ?? `{{${key}}}`);
  const subject = subjectDraft ? render(subjectDraft) : "";
  const body = render(bodyDraft);
  async function copyDraft() {
    await navigator.clipboard?.writeText(`${subject ? `${subject}\n\n` : ""}${body}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }
  async function sendTest() {
    setSendingTest(true); setTestNotice("");
    try {
      const response = await fetch("/api/admin/outreach-workspace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "send-test-template", email: testEmail, templateName: template.name, subject, previewText: render(previewDraft), message: body }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Test email could not be sent.");
      setTestNotice(`Test email sent to ${testEmail}.`);
    } catch (error) { setTestNotice(error instanceof Error ? error.message : "Test email could not be sent."); }
    finally { setSendingTest(false); }
  }
  function resetSample() { setValues(samples); }

  return <div className="space-y-5"><section aria-label="Website setlist builder" className="rounded-xl border border-[#86efac]/20 bg-[#86efac]/[.04] p-4 sm:p-5">
    <div className="flex flex-wrap items-center gap-3"><div className="mr-auto"><p className="text-[.62rem] font-bold uppercase tracking-[.15em] text-[#86efac]">Website</p><h2 className="mt-1 text-lg font-bold">Setlist builder</h2><p className="mt-1 text-xs text-white/45">Choose songs to build a setlist with each song’s key, BPM, capo, and chord shape.</p></div><button type="button" disabled={!selectedSongs.length} onClick={() => { void navigator.clipboard?.writeText(setlistText); setSetlistCopied(true); window.setTimeout(() => setSetlistCopied(false), 1600); }} className="rounded-lg bg-[#86efac] px-3 py-2 text-xs font-bold text-black disabled:opacity-40">{setlistCopied ? "Copied" : "Copy setlist"}</button></div>
    {songLoadError && <p role="alert" className="mt-3 text-xs text-rose-300">Songs could not be loaded: {songLoadError}</p>}
    <div className="mt-4 grid gap-4 md:grid-cols-2"><div><label className="block text-xs text-white/50">Add a song<input value={songSearch} onChange={event => setSongSearch(event.target.value)} placeholder="Search songs…" className={`${inputClass} mt-1`}/></label><div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-white/[.08]">{availableSongs.slice(0, 30).map(song => <button key={song.id} type="button" onClick={() => setSetlistIds(ids => [...ids, song.id])} className="flex w-full items-center justify-between border-b border-white/[.05] px-3 py-2 text-left text-sm text-white/75 last:border-0 hover:bg-white/[.05]"><span>{song.title}</span><span className="text-[#86efac]">＋</span></button>)}{!availableSongs.length && <p className="p-3 text-xs text-white/40">{songSearch ? "No matching songs." : "All songs are on the setlist."}</p>}</div></div><div className="space-y-2">{selectedSongs.length ? selectedSongs.map((song, index) => <div key={song.id} className="flex items-center gap-2 rounded-lg border border-white/[.08] bg-black/20 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{index + 1}. {song.title}</p><p className="mt-1 text-[.68rem] text-white/45">Key {song.musical_key || "—"} · {song.bpm ?? "—"} BPM · Capo {song.capo_fret ?? "—"} · Shape {song.chord_shape || "—"}</p></div><button type="button" aria-label={`Move ${song.title} up`} disabled={index === 0} onClick={() => setSetlistIds(ids => { const next = [...ids]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} className="px-1 text-white/60 disabled:opacity-25">↑</button><button type="button" aria-label={`Remove ${song.title}`} onClick={() => setSetlistIds(ids => ids.filter(id => id !== song.id))} className="px-1 text-rose-200">×</button></div>) : <p className="rounded-lg border border-dashed border-white/10 p-5 text-center text-sm text-white/40">Add songs to start your setlist.</p>}</div></div>
  </section><section className="grid gap-5 lg:grid-cols-[minmax(15rem,.7fr)_minmax(0,1.3fr)]">
    <div className="space-y-4">
      <label className="block text-xs font-semibold text-white/55">MESSAGE TEMPLATE
        <select value={selectedId} onChange={event => setSelectedId(event.target.value)} className={`${inputClass} mt-1`}>
          {templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <p className="text-xs text-white/40">{template.channel} · {templates.length} ready-to-use drafts</p>
      <div className="space-y-3 rounded-xl border border-white/[.08] bg-white/[.025] p-4"><label className="block text-xs text-white/55">Subject line<input value={subjectDraft} onChange={event => editTemplate("subject", event.target.value)} className={`${inputClass} mt-1`}/></label><label className="block text-xs text-white/55">Preview text<input value={previewDraft} onChange={event => editTemplate("previewText", event.target.value)} className={`${inputClass} mt-1`}/></label><label className="block text-xs text-white/55">Email message<textarea rows={8} value={bodyDraft} onChange={event => editTemplate("body", event.target.value)} className={`${inputClass} mt-1 leading-6`}/></label><p className="text-[.68rem] text-white/35">Edits save in this browser and are used for preview, copy, and test send. Outreach records keep their own saved subject and personalized pitch.</p></div>
      <div className="rounded-xl border border-white/[.08] bg-white/[.025] p-4">
        <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Test with sample details</h3><button type="button" onClick={resetSample} className="text-xs text-[#FD52AF]">Reset samples</button></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">{variables.map(key => <label key={key} className="block text-xs capitalize text-white/45">{key.replaceAll("_", " ")}<input value={values[key] ?? ""} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} className={`${inputClass} mt-1`}/></label>)}</div>
        <p className="mt-3 text-[.68rem] text-white/35">Changing these values updates the preview instantly. Test sends go only to the address below and do not log curator outreach.</p>
        <label className="mt-4 block text-xs font-semibold text-white/55">TEST EMAIL ADDRESS<input type="email" required value={testEmail} onChange={event => setTestEmail(event.target.value)} className={`${inputClass} mt-1`} placeholder="you@example.com" /></label>
        <button type="button" onClick={() => void sendTest()} disabled={sendingTest || !testEmail.trim()} className="mt-3 w-full rounded-lg bg-[#FD52AF] px-4 py-2.5 text-sm font-bold text-black disabled:cursor-wait disabled:opacity-50">{sendingTest ? "Sending test…" : "Send test email"}</button>
        {testNotice && <p role="status" className="mt-2 text-xs text-white/70">{testNotice}</p>}
      </div>
    </div>
    <div className="min-w-0 rounded-xl border border-white/[.08] bg-[#101014] p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><p className="text-[.62rem] font-bold uppercase tracking-[.15em] text-[#ff78ba]">Preview · {template.channel}</p><h3 className="mt-1 text-base font-bold">{template.name}</h3></div><button type="button" onClick={() => void copyDraft()} className="rounded-lg bg-[#FD52AF] px-3 py-2 text-xs font-bold text-black">{copied ? "Copied" : "Copy draft"}</button></div>
      {subject && <div className="mb-3 rounded-lg bg-white/[.04] px-3 py-2"><p className="text-[.62rem] uppercase tracking-wide text-white/35">Subject</p><p className="mt-1 text-sm font-semibold text-white/85">{subject}</p></div>}
      <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-6 text-white/75">{body}</pre>
    </div>
  </section></div>;
}
