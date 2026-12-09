"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Sparkles } from "lucide-react";

type PromptEntry = { id: string; category: string; label: string; text: string };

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

const categories = [...new Set(prompts.map(prompt => prompt.category))];

export default function CreativePromptLibrary() {
  const [selectedId, setSelectedId] = useState(prompts[0].id);
  const [copied, setCopied] = useState(false);
  const selected = useMemo(() => prompts.find(prompt => prompt.id === selectedId) || prompts[0], [selectedId]);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(selected.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return <details className="group overflow-hidden rounded-2xl border border-[#B99AFF]/35 bg-[#111014] shadow-[0_0_24px_rgba(185,154,255,.08)]">
    <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 text-[#B99AFF] marker:hidden sm:px-5 [&::-webkit-details-marker]:hidden">
      <Sparkles aria-hidden="true" className="h-5 w-5 shrink-0" />
      <span className="flex-1 text-sm font-black uppercase tracking-[.14em]">Prompt Library</span>
      <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
    </summary>
    <div className="space-y-3 border-t border-white/[.08] p-4 sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="creative-prompt-select" className="sr-only">Choose a saved prompt</label>
        <select id="creative-prompt-select" value={selectedId} onChange={event => { setSelectedId(event.target.value); setCopied(false); }} className="min-w-0 flex-1 rounded-xl border border-white/[.12] bg-[#0b0b0e] px-3 py-3 text-sm font-semibold text-white outline-none focus:border-[#B99AFF]/65">
          {categories.map(category => <optgroup key={category} label={category}>{prompts.filter(prompt => prompt.category === category).map(prompt => <option key={prompt.id} value={prompt.id}>{prompt.label}</option>)}</optgroup>)}
        </select>
        <button type="button" onClick={() => void copyPrompt()} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#B99AFF]/35 bg-[#B99AFF]/10 px-4 py-3 text-sm font-bold text-[#D1BCFF] transition hover:bg-[#B99AFF]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B99AFF]">{copied ? <Check aria-hidden="true" className="h-4 w-4"/> : <Copy aria-hidden="true" className="h-4 w-4"/>}{copied ? "Copied" : "Copy prompt"}</button>
      </div>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-white/[.08] bg-black/25 p-4 text-xs leading-6 text-white/75 sm:text-sm">{selected.text}</pre>
    </div>
  </details>;
}
