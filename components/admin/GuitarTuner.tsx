"use client";

import { useEffect, useRef, useState } from "react";

const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

function detectPitch(buffer: Float32Array, sampleRate: number) {
  if (buffer.length < 1024) return null;
  let mean = 0;
  for (const sample of buffer) mean += sample;
  mean /= buffer.length;

  let rms = 0;
  for (const sample of buffer) rms += (sample - mean) ** 2;
  // Ignore room noise while still accepting a quiet, close-miked guitar.
  if (Math.sqrt(rms / buffer.length) < 0.005) return null;

  // YIN's cumulative mean normalized difference resists octave errors better
  // than choosing the largest raw autocorrelation peak.
  const minLag = Math.max(2, Math.floor(sampleRate / 1200));
  const maxLag = Math.min(Math.floor(sampleRate / 55), Math.floor(buffer.length / 2));
  const normalized = new Float64Array(maxLag + 1);
  const compareLength = buffer.length - maxLag;
  let runningDifference = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < compareLength; i++) {
      const delta = (buffer[i] - mean) - (buffer[i + lag] - mean);
      sum += delta * delta;
    }
    runningDifference += sum;
    normalized[lag] = runningDifference > 0 ? (sum * lag) / runningDifference : 1;
  }

  let bestLag = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (normalized[lag] < 0.15) {
      while (lag < maxLag && normalized[lag + 1] < normalized[lag]) lag++;
      bestLag = lag;
      break;
    }
  }
  // Some plucked strings have a softer fundamental; accept a strong minimum.
  if (bestLag < 0) {
    let minimum = 1;
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (normalized[lag] < minimum) { minimum = normalized[lag]; bestLag = lag; }
    }
    if (minimum > 0.28) return null;
  }

  const left = normalized[bestLag - 1] ?? normalized[bestLag];
  const center = normalized[bestLag];
  const right = normalized[bestLag + 1] ?? center;
  const denominator = left - 2 * center + right;
  const offset = Math.abs(denominator) > 1e-9 ? 0.5 * (left - right) / denominator : 0;
  const period = bestLag + Math.max(-1, Math.min(1, offset));
  return period > 0 ? sampleRate / period : null;
}

export default function GuitarTuner() {
  const [active, setActive] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pitch, setPitch] = useState<number | null>(null);
  const [inTuneHeld, setInTuneHeld] = useState(false);
  const [error, setError] = useState("");
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const requestRef = useRef(0);
  const inTuneNoteRef = useRef<string | null>(null);
  const inTuneSinceRef = useRef<number | null>(null);
  const chimedNoteRef = useRef<string | null>(null);
  const smoothedMidiRef = useRef<number | null>(null);
  const recentMidiRef = useRef<number[]>([]);
  const lastPitchAtRef = useRef<number | null>(null);

  async function start() {
    const request = ++requestRef.current;
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Microphone access requires a secure connection.");
      return;
    }
    let acquiredStream: MediaStream | null = null;
    let audioContext: AudioContext | null = null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      acquiredStream = stream;
      if (request !== requestRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const context = new AudioContext();
      audioContext = context;
      if (context.state === "suspended") await context.resume();
      if (request !== requestRef.current) {
        stream.getTracks().forEach(track => track.stop());
        void context.close();
        return;
      }
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);
      streamRef.current = stream;
      contextRef.current = context;
      acquiredStream = null;
      audioContext = null;
      setActive(true);
      const samples = new Float32Array(analyser.fftSize);
      let frame = 0;
      const update = () => {
        if (frame++ % 3 === 0) {
          analyser.getFloatTimeDomainData(samples);
          const detectedPitch = detectPitch(samples, context.sampleRate);
          if (detectedPitch !== null) {
            lastPitchAtRef.current = performance.now();
            const detectedMidi = 69 + 12 * Math.log2(detectedPitch / 440);
            recentMidiRef.current = [...recentMidiRef.current.slice(-4), detectedMidi];
            const orderedMidi = [...recentMidiRef.current].sort((a, b) => a - b);
            const medianMidi = orderedMidi[Math.floor(orderedMidi.length / 2)];
            const previous = smoothedMidiRef.current;
            // Smooth small frame-to-frame changes but keep the display responsive
            // when a new note is plucked.
            const smoothedMidi = previous === null ? medianMidi : previous + (medianMidi - previous) * 0.22;
            smoothedMidiRef.current = smoothedMidi;
            setPitch(440 * 2 ** ((smoothedMidi - 69) / 12));
          } else if (lastPitchAtRef.current !== null && performance.now() - lastPitchAtRef.current > 280) {
            lastPitchAtRef.current = null;
            recentMidiRef.current = [];
            smoothedMidiRef.current = null;
            setPitch(null);
          }
        }
        frameRef.current = requestAnimationFrame(update);
      };
      update();
    } catch {
      acquiredStream?.getTracks().forEach(track => track.stop());
      if (audioContext && audioContext.state !== "closed") void audioContext.close();
      setActive(false);
      setError("Microphone unavailable. Allow mic access and try again.");
    }
  }

  function stop() {
    requestRef.current++;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== "closed") void context.close();
    setActive(false);
    setPitch(null);
    setInTuneHeld(false);
    smoothedMidiRef.current = null;
    recentMidiRef.current = [];
    lastPitchAtRef.current = null;
    inTuneNoteRef.current = null;
    inTuneSinceRef.current = null;
    chimedNoteRef.current = null;
  }

  useEffect(() => {
    if (collapsed) {
      stop();
      return;
    }
    void start();
    return stop;
  }, [collapsed]);

  const midi = pitch ? Math.round(69 + 12 * Math.log2(pitch / 440)) : null;
  const note = midi === null ? null : NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = midi === null ? null : Math.floor(midi / 12) - 1;
  const cents = pitch && midi !== null ? Math.round(1200 * Math.log2(pitch / (440 * 2 ** ((midi - 69) / 12)))) : null;
  const inTune = cents !== null && Math.abs(cents) <= 5;
  const pitchKey = note !== null && octave !== null ? `${note}${octave}` : null;
  const pitchColor = cents === null ? "#94a3b8" : inTune ? "#34d399" : cents < 0 ? "#38bdf8" : "#fb7185";
  const pitchStatus = cents === null
    ? active ? "PLAY A STRING" : ""
    : inTune ? inTuneHeld ? "IN TUNE · HELD" : "HOLD STEADY FOR 2 SECONDS"
    : cents < 0 ? "FLAT · TUNE UP" : "SHARP · TUNE DOWN";
  const markerPosition = cents === null ? 50 : Math.max(0, Math.min(100, 50 + cents * 2));

  useEffect(() => {
    if (!active || !inTune || !pitchKey) {
      inTuneNoteRef.current = null;
      inTuneSinceRef.current = null;
      chimedNoteRef.current = null;
      setInTuneHeld(false);
      return;
    }

    if (inTuneNoteRef.current !== pitchKey || inTuneSinceRef.current === null) {
      inTuneNoteRef.current = pitchKey;
      inTuneSinceRef.current = performance.now();
      chimedNoteRef.current = null;
      setInTuneHeld(false);
    }

    const noteAtStart = pitchKey;
    const timer = window.setInterval(() => {
      const startedAt = inTuneSinceRef.current;
      if (inTuneNoteRef.current !== noteAtStart || startedAt === null || performance.now() - startedAt < 2000) return;
      setInTuneHeld(true);
      if (chimedNoteRef.current === noteAtStart) return;
      chimedNoteRef.current = noteAtStart;
      const context = contextRef.current;
      if (!context || context.state !== "running") return;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(1046.5, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.1, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.29);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }, 80);
    return () => window.clearInterval(timer);
  }, [active, inTune, pitchKey]);

  return <section aria-label="Guitar tuner" className="mb-5 rounded-xl border border-[#ff66b4]/20 bg-[#111116] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3"><h2 className="text-[.65rem] font-bold uppercase tracking-[.18em] text-[#ff9dcd]">Tuner</h2>{!collapsed && !error && <span className={`rounded-full px-2.5 py-1 text-[.6rem] font-bold uppercase tracking-[.12em] ${active ? "bg-emerald-300/10 text-emerald-200" : "bg-white/[.06] text-white/45"}`}>{active ? "Mic on" : "Starting"}</span>}</div>
      <div className="flex items-center gap-3">
        {error && <button type="button" onClick={() => void start()} className="text-xs font-bold text-white underline underline-offset-4">Try again</button>}
        <button type="button" aria-expanded={!collapsed} aria-label={collapsed ? "Expand tuner" : "Collapse tuner"} onClick={() => setCollapsed(value => !value)} className="grid h-9 w-9 place-items-center rounded-full border-0 bg-transparent text-white/70 transition hover:bg-white/10 hover:text-white">
          <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-5 w-5 transition-transform ${collapsed ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </div>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}
    {!collapsed && !error && <div className="mt-5 grid items-center gap-5 sm:grid-cols-[112px_minmax(0,1fr)] sm:gap-7">
      <div className="mx-auto grid h-24 w-24 place-items-center rounded-2xl border-2 bg-black/25 text-center shadow-inner" style={{ borderColor: `${pitchColor}88`, color: pitchColor, boxShadow: `0 0 24px ${pitchColor}18, inset 0 0 18px ${pitchColor}10` }} aria-live="polite" aria-label={note ? `${note}${octave}` : "No pitch detected"}>
        {note ? <span className="flex items-baseline font-black tabular-nums"><span className="text-4xl leading-none">{note}</span><sub className="ml-1 text-sm">{octave}</sub></span> : <span className="text-3xl font-bold text-white/25">—</span>}
      </div>
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div><p className="text-sm font-extrabold tracking-[.08em]" style={{ color: pitchColor }}>{pitchStatus}</p><p className="mt-1 text-xs tabular-nums text-white/55">{cents === null ? "Play one string at a time" : `${cents > 0 ? "+" : ""}${cents} cents`}</p></div>
          <p className="text-sm font-semibold tabular-nums text-white/70">{pitch ? `${pitch.toFixed(1)} Hz` : ""}</p>
        </div>
        <div className="mb-1 flex justify-between text-[.6rem] font-bold uppercase tracking-[.12em] text-white/40"><span>Flat · tune up</span><span>Sharp · tune down</span></div>
        <div className="relative h-4 rounded-full" style={{ background: "linear-gradient(90deg, #38bdf8 0%, #38bdf8 22%, #fbbf24 42%, #34d399 48%, #34d399 52%, #fbbf24 58%, #fb7185 78%, #fb7185 100%)" }}>
          {[-25, -10, -5, 0, 5, 10, 25].map(mark => <span key={mark} aria-hidden="true" className={`absolute top-1/2 w-px -translate-x-1/2 -translate-y-1/2 ${mark === 0 ? "h-7 bg-white" : Math.abs(mark) === 5 ? "h-5 bg-white/80" : "h-3 bg-black/50"}`} style={{ left: `${50 + mark * 2}%` }} />)}
          {cents !== null && <span aria-hidden="true" className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_12px_rgba(255,255,255,.6)]" style={{ left: `${markerPosition}%`, backgroundColor: pitchColor }} />}
        </div>
        <div className="mt-2 flex justify-between text-[.6rem] tabular-nums text-white/35"><span>−25¢</span><span>−10¢</span><span>−5¢</span><span className="font-bold text-emerald-200">0¢</span><span>+5¢</span><span>+10¢</span><span>+25¢</span></div>
        <p className="mt-3 min-h-4 text-[.65rem] text-white/40">{inTune ? inTuneHeld ? "Pitch held steady — confirmation chime played." : "Keep the string steady; a chime sounds after 2 seconds." : "The focused scale shows ±25 cents around the target."}</p>
      </div>
    </div>}
  </section>;
}
