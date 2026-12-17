"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Sparkles } from "lucide-react";
import { songs as songCatalog } from "@/lib/songs-consolidated";
import { SONG_ELEMENT_MAPPING } from "@/data/songElements";
import { songCardText } from "@/lib/songCards";
import { supabaseBrowser } from "@/lib/supabase-browser";

type PromptEntry = { id: string; category: string; label: string; text: string };
const cardElements = ["heart", "water", "lightning", "darkness"] as const;
const cardElementColors: Record<(typeof cardElements)[number], string> = { heart: "#FC54AF", water: "#38B6FF", lightning: "#F2EF1D", darkness: "#A78BFA" };
const songMatchKey = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s*\((?:acoustic|remix|[^)]*remix[^)]*)\)\s*$/i, "").replace(/[^a-z0-9]/g, "");
const firstCardValue = (card: Record<string, unknown> | undefined, keys: string[]) => {
  if (!card) return "";
  for (const key of keys) {
    const value = card[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
};
const cardPowerText = (name = "", description = "") => [name, description].filter(Boolean).join(": ");

const prompts: PromptEntry[] = [
  {
    id: "card-ocean-girl-acoustic",
    category: "CHXNDLER Cards",
    label: "OCEAN GIRL (ACOUSTIC) — Card artwork",
    text: `Create a Pokémon-style card sized exactly 2.5 inches wide by 3.5 inches tall. Use the exact layout, proportions, and design language of this reference card:

Card Data:
Title: OCEAN GIRL (ACOUSTIC)
Element: WATER — Color #38B6FF — Icon: https://drive.google.com/file/d/1fIm1e7uICmAcEO_P3SiHg9gHtw2bhMnr/view?usp=sharing
Power 1: Tidal Wave — 40 damage (use WATER icon)
Power 2: Ocean Eyes — 60 damage (use WATER icon)
Power 2 Description: A stare as deep and endless as the sea. You can’t look away.
Weakness: LIGHTNING — Icon: https://drive.google.com/file/d/1DMcMmykZ5uAwrKfEUAZ03Oxz3RT30HtX/view?usp=sharing
Resistance: HEART — Icon: https://drive.google.com/file/d/1pQAj058jJzjRtiB6-o_wVM7WLXDmQsQg/view?usp=sharing
Retreat Cost: LIGHTNING — Icon: https://drive.google.com/file/d/1DMcMmykZ5uAwrKfEUAZ03Oxz3RT30HtX/view?usp=sharing
Bottom Text: A love that moves like the ocean… you let go knowing they’ll always come back to you.

Main Illustration: USE THIS COVER ART AS VISUAL REFERENCE (do not ignore): [attach the song cover art as the first image]. Recreate a cinematic, painterly scene that matches the cover art’s imagery, colors, lighting, and mood. Avoid cartoon outlines unless the cover art itself is stylized. Ensure the artwork fits cleanly within the card’s art frame and apply a subtle glitter/foil overlay consistent with the reference card. Make the cover art (first image) theme throughout the template (second image).` ,
  },
  {
    id: "card-song-template",
    category: "CHXNDLER Cards",
    label: "Song Card — Reusable template",
    text: `Create a CHXNDLER collectible card for [SONG TITLE], portrait 2.5 × 3.5 inches. Use the attached CHXNDLER card as the exact layout reference and the attached song cover as the illustration and color reference. Keep the established card frame, typography, icons, stat placement, and proportions consistent with the reference.

Card details:
Title: [SONG TITLE]
Element and color: [ELEMENT / COLOR]
Power 1: [NAME / DAMAGE]
Power 2: [NAME / DAMAGE]
Power description: [SHORT DESCRIPTION]
Weakness: [ELEMENT]
Resistance: [ELEMENT]
Retreat cost: [ELEMENT]
Bottom flavor text: [ONE SHORT LINE]

Create new cinematic card art inspired by the cover image, while keeping the song's recognizable colors, mood, and subject. Fit the artwork inside the existing art frame. Preserve all supplied card text exactly, keep every label readable, and do not invent extra stats, symbols, or text. Use a restrained foil finish that matches the CHXNDLER card series.` ,
  },
  {
    id: "card-golden-template",
    category: "CHXNDLER Cards",
    label: "Golden CHXNDLER Card — Special edition",
    text: `Create a special Golden CHXNDLER collectible card for [SONG TITLE], portrait 2.5 × 3.5 inches. Use the attached CHXNDLER card as the exact structural reference and the attached song cover as the source for the illustration. Keep the card's typography, layout, icon placement, stats, and proportions intact.

Use a premium gold foil treatment with warm metallic highlights and subtle glitter, while keeping the song's colors and mood visible in the illustration. Make this feel like a rare edition from the same CHXNDLER card collection, not a different design system. Preserve all provided text exactly, ensure it remains legible, and do not add extra labels or stats.` ,
  },
  {
    id: "cover-vertical",
    category: "Cover Art & Sky",
    label: "Make Cover Art Vertical — 9:16",
    text: "Give me this image reoriented so it is framed nicely in the 9:16 aspect ratio. 1080 × 1920 pixels. Fill in missing spots.",
  },
  {
    id: "cover-background",
    category: "Cover Art & Sky",
    label: "Make Cover Art Background — 16:9",
    text: "Give me a 16:9 landscape 4K high-definition picture based on this image provided. No text.",
  },
  {
    id: "animate-background",
    category: "Cover Art & Sky",
    label: "Animate Background — Runway",
    text: "Animate this 16:9 landscape image into a cinematic background video. Preserve the original artwork, composition, colors, lighting, and all visual details. Add subtle, natural movement to the environment and atmosphere, with gentle depth and parallax. Keep the center visually calm and unobstructed so it can sit behind foreground content. No text, no new objects, no warping, no flicker, and no sudden camera movement. Create a smooth, seamless-feeling loop.",
  },
  {
    id: "animate-vertical-cover",
    category: "Cover Art & Sky",
    label: "Animate Vertical Cover Art — Runway",
    text: "Animate this 9:16 vertical cover artwork into a cinematic short loop. Preserve the subject, original composition, colors, lighting, and any existing lettering exactly; do not add, remove, or distort text or artwork. Add delicate movement to the scene and atmosphere, with a slow, gentle camera push and subtle depth. Keep the main subject centered and clearly framed for a vertical mobile screen. No morphing, warping, flicker, extra objects, or abrupt camera movement. Make the ending flow naturally back into the beginning.",
  },
  { id: "suno-home", category: "Suno Prompts", label: "HOME?", text: "Dreamy alternative hyperpop, cosmic indietronica, ethereal soundscapes, floating synths, ambient pads, pristine vocal chops, atmospheric verses, explosive pop-punk guitar drops, punchy electronic drums, euphoric choruses, nostalgic Y2K" },
  { id: "suno-signature", category: "Suno Prompts", label: "SIGNATURE PROMPT", text: "Dreamy alternative hyperpop, cosmic indietronica, emotional electronica, crystalline synths, pristine vocal chops, airy female vocals, celestial soundscapes, shimmering arpeggios, bright digital production, atmospheric verses, explosive pop-punk guitar drops, distorted power chords, punchy electronic drums, massive euphoric choruses, cinematic, futuristic, nostalgic Y2K." },
  { id: "suno-alone", category: "Suno Prompts", label: "ALONE", text: "alt pop, hip hop, hyperpop, trap, vocalizer, indietronica, progressive house, dubstep" },
  { id: "suno-alone-acoustic", category: "Suno Prompts", label: "ALONE ACOUSTIC", text: "a soft, emotional piano-led song with gentle acoustic guitar accompaniment, delicate, heartfelt vocals recorded close and natural, with breathing and imperfections left in, warm piano chords carry the emotion, while light fingerpicked guitar adds warmth and texture, subtle reverb and ambient background noise create the feeling of a late-night room performance, intimate, nostalgic, and deeply human — full of longing, honesty, and quiet beauty" },
  { id: "suno-always-acoustic", category: "Suno Prompts", label: "ALWAYS ON MY MIND (ACOUSTIC)", text: "a deeply emotional, stripped song led by clean piano and soft strummed acoustic guitar, the piano should be pure, slow, and expressive — full of space and tenderness, the acoustic guitar blends gently underneath, warm and organic, never overpowering, the vocal should feel fragile, honest, and raw — like a quiet confession, no drums or percussion, no heavy production — only natural instruments and reverb that feels like a real room, the sound should build gently through emotion, not volume, with subtle atmospheric texture near the end for lift, it should feel nostalgic, intimate, and heartbreakingly beautiful — like a memory you can still feel" },
  { id: "suno-always", category: "Suno Prompts", label: "ALWAYS ON MY MIND", text: "No prompt entered yet." },
  { id: "suno-love-me-acoustic", category: "Suno Prompts", label: "LOVE ME (ACOUSTIC)", text: "clear ballad piano, light soft chill acoustic drums, emotional, pretty, soft acoustic guitar, soft bass" },
  { id: "suno-love-me", category: "Suno Prompts", label: "LOVE ME", text: "alt pop, hip hop, hyperpop, trap, vocalizer" },
  { id: "suno-lost-bermuda", category: "Suno Prompts", label: "LOST IN BERMUDA", text: "Emotional acoustic pop with warm male vocals, conversational storytelling, fingerpicked acoustic guitar, soft piano, organic drums, subtle bass, and layered harmonies. Playful, romantic, spontaneous, and heartfelt. Feels like making reckless plans with someone you love and somehow meaning every word. Simple memorable melodies, honest lyrics, gang vocals, octave doubles, call-and-response moments, and huge singalong choruses. Taking wrong turns on scooters, missing reservations, jumping off cliffs, staying out too late, talking about the future like it's already happening, and seeing a ring you can't afford yet. Raw, youthful, hopeful, and slightly chaotic. Focus on emotion, melody, and personality over production. Feels like two people accidentally falling in love with their future" },
  { id: "suno-little-black-heart", category: "Suno Prompts", label: "LITTLE BLACK HEART (ACOUSTIC)", text: "Stripped emotional ballad in the style of The 1975 – Robbers • intimate and cinematic with piano as the main instrument • soft acoustic guitar and delicate violin textures • gentle, minimal drums for warmth and movement • raw and authentic vocals recorded close and personal • spacious production that feels honest and human • deeply vulnerable tone with slow emotional build • feels like a late-night confession captured in one take" },
  { id: "suno-cheerleader", category: "Suno Prompts", label: "CHEERLEADER", text: "pop punk, pop, atmospheric pop, new wave, vibe, lofi, trap, hip hop, soft electric guitar" },
  { id: "suno-cheerleader-acoustic", category: "Suno Prompts", label: "CHEERLEADER (ACOUSTIC)", text: "a deeply emotional, stripped song led by clean piano and soft strummed acoustic guitar, the piano should be pure, slow, and expressive — full of space and tenderness, the acoustic guitar blends gently underneath, warm and organic, never overpowering, the vocal should feel fragile, honest, and raw — like a quiet confession, no drums or percussion, no heavy production — only natural instruments and reverb that feels like a real room, the sound should build gently through emotion, not volume, with subtle atmospheric texture near the end for lift, it should feel nostalgic, intimate, and heartbreakingly beautiful — like a memory you can still feel" },
  { id: "suno-ocean-girl", category: "Suno Prompts", label: "OCEAN GIRL", text: "Tropical house, hyper pop, pop, alt pop" },
  { id: "suno-am-i-pretty", category: "Suno Prompts", label: "AM I PRETTY WHEN I CRY", text: "Emotional indie pop punk with hyperpop elements, 165 BPM, Clean plucked electric guitar intro with bright tone and light reverb, intimate and melodic fingerpicked pattern in the verses, Soft emotional male vocals with slight autotune and layered harmonies, Song builds tension with ambient synth pads and subtle trap hi hats, Explodes into massive pop punk drop chorus with distorted guitars, punchy live drums, heavy bass and 808s, and chant style vocals, Energetic, nostalgic, cinematic production, Structure: clean plucked guitar verse → rising pre chorus → huge distorted pop punk drop chorus → hyperpop glitch breakdown → final explosive chorus, Vibe: emotional, rebellious, youthful, late night heartbreak energy, Hook lyric focus: “Am I pretty when I cry?” Big festival style chorus, crowd chanting hook, explosive guitars and drums" },
  { id: "pitch-age-again", category: "Spotify Playlist Pitches", label: "WHAT’S MY AGE AGAIN", text: "“WHAT’S MY AGE AGAIN?” began as a tribute to one of the songs that shaped my love for pop-punk growing up. While creating this cover, I blended the original’s youthful energy and rebellion with cinematic electronic production and emotional storytelling. To promote the release, I’m creating a music video featuring three grandmothers reliving their teenage years through a chaotic sleepover adventure, supported by short-form video content, livestreams, and social media storytelling within The Heartverse." },
  { id: "pitch-sugar", category: "Spotify Playlist Pitches", label: "SUGAR, WE'RE GOING DOWN", text: "\"SUGAR, WE'RE GOING DOWN\" is my reimagined cover of the Fall Out Boy classic, blending the song's iconic emo and pop-punk energy with cinematic electronic production and modern alternative pop influences. Growing up, this song was part of the soundtrack of my teenage years, and I wanted to capture that same urgency and nostalgia through my own artistic lens. The release will be promoted through performance videos, livestreams, and short-form content within my artist universe, The Heartverse." },
  { id: "pitch-always", category: "Spotify Playlist Pitches", label: "ALWAYS ON MY MIND", text: "\"ALWAYS ON MY MIND\" was written as a tribute to my grandfather and the memories that continue to live on after someone is gone. While creating the song, I blended nostalgic pop production with deeply personal storytelling inspired by our relationship. To promote the release, I'm creating a music video featuring real camcorder footage of my grandfather and me throughout my childhood, giving listeners an authentic glimpse into the memories that inspired the song. The release will also be supported through livestream performances and story-driven content across social media." },
  { id: "pitch-always-acoustic", category: "Spotify Playlist Pitches", label: "ALWAYS ON MY MIND (ACOUSTIC)", text: "\"ALWAYS ON MY MIND (ACOUSTIC)\" strips the song back to its emotional core through intimate vocals and acoustic instrumentation. Inspired by memories of my grandfather, I wanted the performance to feel personal and vulnerable. The release is accompanied by a visual featuring real home video footage from my childhood, highlighting the moments that inspired the song. Promotion will include acoustic performance videos, livestreams, and storytelling content shared across social media and The Heartverse." },
  { id: "pitch-cheerleader", category: "Spotify Playlist Pitches", label: "CHEERLEADER", text: "\"CHEERLEADER\" was inspired by the experience of pursuing a dream when the people closest to you struggle to understand or support it. Written from my perspective as an independent artist, the song explores self doubt, perseverance, and choosing your own path. The music video features a cheerleader continuing to cheer while difficult and chaotic events unfold around her, symbolizing unconditional support and the lack of it. The release will be promoted through cinematic short-form content, livestreams, and story-driven visual campaigns." },
];

export default function CreativePromptLibrary({ categoriesFilter, title = "Prompt Library" }: { categoriesFilter?: string[]; title?: string }) {
  const availablePrompts = useMemo(() => categoriesFilter?.length ? prompts.filter(prompt => categoriesFilter.includes(prompt.category)) : prompts, [categoriesFilter]);
  const categories = useMemo(() => [...new Set(availablePrompts.map(prompt => prompt.category))], [availablePrompts]);
  const [selectedId, setSelectedId] = useState(prompts[0].id);
  const [copied, setCopied] = useState(false);
  const [cardSongSlug, setCardSongSlug] = useState("");
  const [cardElement, setCardElement] = useState("");
  const [cardOneLiner, setCardOneLiner] = useState("");
  const [powerOne, setPowerOne] = useState("");
  const [powerTwo, setPowerTwo] = useState("");
  const [cardCopied, setCardCopied] = useState(false);
  const [cardRecords, setCardRecords] = useState<Record<string, unknown>[]>([]);
  const selected = useMemo(() => availablePrompts.find(prompt => prompt.id === selectedId) || availablePrompts[0] || prompts[0], [availablePrompts, selectedId]);
  const cardSong = songCatalog.find(song => song.slug === cardSongSlug);
  useEffect(() => {
    let active = true;
    void supabaseBrowser.from("cards").select("*").then(({ data, error }) => {
      if (active && !error && data) setCardRecords(data as Record<string, unknown>[]);
    });
    return () => { active = false; };
  }, []);
  const cardPrompt = useMemo(() => {
    if (!cardSong) return "";
    const element = cardElement ? cardElement.toUpperCase() : "[SELECT ELEMENT]";
    const elementColor = cardElement ? cardElementColors[cardElement as keyof typeof cardElementColors] : "[ELEMENT COLOR]";
    return `Create a CHXNDLER collectible song card for ${cardSong.title}. Use the attached CHXNDLER card as the exact layout and design reference, and use the attached ${cardSong.title} cover art as the illustration reference. Make a portrait trading card, 2.5 × 3.5 inches, consistent with the CHXNDLER card series.\n\nSONG DETAILS\nTitle: ${cardSong.title}\nElement: ${element} (${elementColor})\nOfficial one-liner: ${cardOneLiner.trim() || "[ADD APPROVED ONE-LINER]"}\nPower 1: ${powerOne.trim() || "Create a distinct song-specific power name and damage value inspired by the one-liner and element."}\nPower 2: ${powerTwo.trim() || "Create a second distinct song-specific power name and damage value; make it stronger than Power 1."}\n\nCreate cinematic card artwork that reflects the cover art's subject, colors, and mood. Keep all artwork inside the card art frame. Preserve the song title, element, one-liner, and any entered power details exactly. Include exactly two powers, with clear damage values, and keep every label readable. Use a restrained foil finish that matches the reference card. Do not add unsupported lore, extra stats, or extra text.`;
  }, [cardSong, cardElement, cardOneLiner, powerOne, powerTwo]);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(selected.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }
  async function copyCardPrompt() {
    if (!cardPrompt) return;
    try {
      await navigator.clipboard.writeText(cardPrompt);
      setCardCopied(true);
      window.setTimeout(() => setCardCopied(false), 1600);
    } catch { setCardCopied(false); }
  }

  return <details className="group overflow-hidden rounded-2xl border border-[#B99AFF]/35 bg-[#111014] shadow-[0_0_24px_rgba(185,154,255,.08)]">
    <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 text-[#B99AFF] marker:hidden sm:px-5 [&::-webkit-details-marker]:hidden">
      <Sparkles aria-hidden="true" className="h-5 w-5 shrink-0" />
      <span className="flex-1 text-sm font-black uppercase tracking-[.14em]">{title}</span>
      <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
    </summary>
    <div className="space-y-3 border-t border-white/[.08] p-4 sm:p-5">
      <section className="space-y-3 rounded-xl border border-[#A78BFA]/25 bg-[#A78BFA]/[.04] p-3 sm:p-4" aria-label="CHXNDLER card prompt generator">
        <div><h3 className="text-xs font-black uppercase tracking-[.14em] text-[#D1BCFF]">CHXNDLER Card Prompt Generator</h3><p className="mt-1 text-xs leading-5 text-white/45">Choose a song to load its card details, element, and approved one-liner. Review or edit the two powers, then copy the generated prompt.</p></div>
        <label className="block text-xs font-semibold text-white/55">SONG<select value={cardSongSlug} onChange={event => {
          const song = songCatalog.find(item => item.slug === event.target.value);
          setCardSongSlug(event.target.value);
          const matched = song ? cardRecords.find(card => songMatchKey(firstCardValue(card, ["card_name", "name", "title"])) === songMatchKey(song.title)) : undefined;
          const dbElement = firstCardValue(matched, ["element", "card_element"]).toLowerCase();
          const mappedElement = song ? SONG_ELEMENT_MAPPING[song.slug] : undefined;
          const fallbackElement = song?.element?.toLowerCase();
          setCardElement(cardElements.includes(dbElement as (typeof cardElements)[number]) ? dbElement : mappedElement || (fallbackElement && cardElements.includes(fallbackElement as (typeof cardElements)[number]) ? fallbackElement : ""));
          const approved = song ? songCardText(song.title) : null;
          setCardOneLiner(firstCardValue(matched, ["one_liner", "oneLiner", "card_one_liner", "flavor_text", "bottom_text", "card_description", "description"]) || approved?.oneLiner || song?.subtitle || "");
          setPowerOne(cardPowerText(firstCardValue(matched, ["power_1_name"]), firstCardValue(matched, ["power_1_description"])) || cardPowerText(approved?.powers[0].name, approved?.powers[0].description));
          setPowerTwo(cardPowerText(firstCardValue(matched, ["power_2_name"]), firstCardValue(matched, ["power_2_description"])) || cardPowerText(approved?.powers[1].name, approved?.powers[1].description));
          setCardCopied(false);
        }} className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0b0e] px-3 py-2.5 text-sm text-white"><option value="">Choose a song…</option>{songCatalog.map(song => <option key={song.slug} value={song.slug}>{song.title}</option>)}</select></label>
        {cardSong && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-white/55">ELEMENT<select value={cardElement} onChange={event => setCardElement(event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0b0e] px-3 py-2.5 text-sm text-white"><option value="">Choose element…</option>{cardElements.map(element => <option key={element} value={element}>{element.toUpperCase()}</option>)}</select></label>
            <label className="block text-xs font-semibold text-white/55">ONE-LINER<input value={cardOneLiner} onChange={event => setCardOneLiner(event.target.value)} placeholder="Approved song one-liner" className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0b0e] px-3 py-2.5 text-sm text-white placeholder:text-white/30"/></label>
            <label className="block text-xs font-semibold text-white/55">POWER 1<input value={powerOne} onChange={event => setPowerOne(event.target.value)} placeholder="Name and damage, e.g. Tidal Wave — 40" className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0b0e] px-3 py-2.5 text-sm text-white placeholder:text-white/30"/></label>
            <label className="block text-xs font-semibold text-white/55">POWER 2<input value={powerTwo} onChange={event => setPowerTwo(event.target.value)} placeholder="Name and damage, e.g. Ocean Eyes — 60" className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0b0e] px-3 py-2.5 text-sm text-white placeholder:text-white/30"/></label>
          </div>
          <button type="button" onClick={() => void copyCardPrompt()} disabled={!cardElement || !cardOneLiner.trim()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#A78BFA] px-4 py-2.5 text-sm font-bold text-black transition hover:bg-[#c4b5fd] disabled:cursor-not-allowed disabled:opacity-45">{cardCopied ? <Check aria-hidden="true" className="h-4 w-4"/> : <Copy aria-hidden="true" className="h-4 w-4"/>}{cardCopied ? "Copied" : "Copy generated card prompt"}</button>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-white/[.08] bg-black/30 p-3 text-xs leading-5 text-white/70">{cardPrompt}</pre>
        </>}
      </section>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="creative-prompt-select" className="sr-only">Choose a saved prompt</label>
        <select id="creative-prompt-select" value={selectedId} onChange={event => { setSelectedId(event.target.value); setCopied(false); }} className="min-w-0 flex-1 rounded-xl border border-white/[.12] bg-[#0b0b0e] px-3 py-3 text-sm font-semibold text-white outline-none focus:border-[#B99AFF]/65">
          {categories.map(category => <optgroup key={category} label={category}>{availablePrompts.filter(prompt => prompt.category === category).map(prompt => <option key={prompt.id} value={prompt.id}>{prompt.label}</option>)}</optgroup>)}
        </select>
        <button type="button" onClick={() => void copyPrompt()} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#B99AFF]/35 bg-[#B99AFF]/10 px-4 py-3 text-sm font-bold text-[#D1BCFF] transition hover:bg-[#B99AFF]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B99AFF]">{copied ? <Check aria-hidden="true" className="h-4 w-4"/> : <Copy aria-hidden="true" className="h-4 w-4"/>}{copied ? "Copied" : "Copy prompt"}</button>
      </div>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-white/[.08] bg-black/25 p-4 text-xs leading-6 text-white/75 sm:text-sm">{selected.text}</pre>
    </div>
  </details>;
}
