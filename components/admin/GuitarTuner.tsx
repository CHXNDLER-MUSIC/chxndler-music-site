"use client";

import { useEffect, useRef, useState } from "react";

const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

// Standard tuning, low to high.
const STRINGS = [
  { label: "E", midi: 40 },
  { label: "A", midi: 45 },
  { label: "D", midi: 50 },
  { label: "G", midi: 55 },
  { label: "B", midi: 59 },
  { label: "e", midi: 64 },
];

// Detection settings. A note is acquired from a clear, loud enough signal;
// while it rings out we only search near that note, which keeps it locked
// even when the string is barely above the room noise.
const MIN_ACQUIRE_RMS = 0.0015;
const ACQUIRE_ABOVE_NOISE = 1.6;
const SUSTAIN_RMS = 0.0004;
const ACQUIRE_CLARITY = 0.3;
const SUSTAIN_CLARITY = 0.65;
// Search window around the tracked note while sustaining (about ±70 cents).
const SUSTAIN_WINDOW = 1.042;
// How long without a usable reading before the display is marked as stale.
const STALE_AFTER_MS = 1000;
// Lowest pitch considered: below drop D (73 Hz) but above 50/60 Hz mains hum.
const MIN_FREQUENCY = 70;

type PitchReading = { frequency: number; clarity: number };

/** With room noise, YIN's dip at twice the true period is often deeper than
 * the one at the period itself, which reads an octave low. A dip at half the
 * period is never deep unless the note really is there, so prefer the
 * shorter period when its dip is reasonably close. */
function nearlyAsDeep(candidate: number, deepest: number) {
  return candidate <= Math.max(deepest + 0.1, Math.min(deepest * 3, 0.4));
}

function refinedFrequency(normalized: Float64Array, lag: number, sampleRate: number) {
  const left = normalized[lag - 1] ?? normalized[lag];
  const center = normalized[lag];
  const right = normalized[lag + 1] ?? center;
  const denominator = left - 2 * center + right;
  const offset = Math.abs(denominator) > 1e-9 ? 0.5 * (left - right) / denominator : 0;
  const period = lag + Math.max(-1, Math.min(1, offset));
  return period > 0 ? sampleRate / period : null;
}

function signalLevel(buffer: Float32Array) {
  let mean = 0;
  for (const sample of buffer) mean += sample;
  mean /= buffer.length;
  let power = 0;
  for (const sample of buffer) power += (sample - mean) ** 2;
  return Math.sqrt(power / buffer.length);
}

/** YIN pitch detection. Pass the frequency being tracked to follow a ringing
 * note; a clear new note still takes over. */
function detectPitch(buffer: Float32Array, sampleRate: number, trackedFrequency: number | null, acquireRms: number): PitchReading | null {
  if (buffer.length < 1024) return null;
  const level = signalLevel(buffer);
  if (level < (trackedFrequency === null ? acquireRms : SUSTAIN_RMS)) return null;

  // YIN's cumulative mean normalized difference resists octave errors better
  // than choosing the largest raw autocorrelation peak.
  const minLag = Math.max(2, Math.floor(sampleRate / 1200));
  const maxLag = Math.min(Math.floor(sampleRate / MIN_FREQUENCY), Math.floor(buffer.length / 2));
  const normalized = new Float64Array(maxLag + 2);
  const compareLength = buffer.length - maxLag - 1;
  let runningDifference = 0;
  normalized[0] = 1;
  for (let lag = 1; lag <= maxLag + 1; lag++) {
    let sum = 0;
    for (let i = 0; i < compareLength; i++) {
      const delta = buffer[i] - buffer[i + lag];
      sum += delta * delta;
    }
    runningDifference += sum;
    normalized[lag] = runningDifference > 0 ? (sum * lag) / runningDifference : 1;
  }

  // A clear note anywhere in range: the first dip under the threshold.
  let clearLag = -1;
  if (level >= acquireRms) {
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (normalized[lag] < 0.15) {
        while (lag < maxLag && normalized[lag + 1] < normalized[lag]) lag++;
        clearLag = lag;
        break;
      }
    }
  }

  if (trackedFrequency === null) {
    if (clearLag > 0) {
      const frequency = refinedFrequency(normalized, clearLag, sampleRate);
      if (frequency) return { frequency, clarity: normalized[clearLag] };
    }
  } else {
    // Following a ringing note. As a string fades, YIN can slip to a whole
    // multiple of its period (an octave or more lower), so a clear reading
    // there is ignored. Any other clear reading wins: a new note, or an octave
    // above that corrects a lock made from the pluck's first, noisy frame.
    const expectedLag = sampleRate / trackedFrequency;
    if (clearLag > 0) {
      const ratio = clearLag / expectedLag;
      const sameNoteOrLower = [1, 2, 3, 4].some(multiple => Math.abs(ratio / multiple - 1) < 0.03);
      if (!sameNoteOrLower) {
        const frequency = refinedFrequency(normalized, clearLag, sampleRate);
        if (frequency) return { frequency, clarity: normalized[clearLag] };
      }
    }
    const deepestNear = (centerLag: number) => {
      const low = Math.max(minLag, Math.floor(centerLag / SUSTAIN_WINDOW));
      const high = Math.min(maxLag, Math.ceil(centerLag * SUSTAIN_WINDOW));
      let found = -1;
      for (let lag = low; lag <= high; lag++) {
        if (found < 0 || normalized[lag] < normalized[found]) found = lag;
      }
      return found;
    };
    let bestLag = deepestNear(expectedLag);
    // If the dip an octave up is nearly as deep, the lock was an octave low.
    const octaveUpLag = deepestNear(expectedLag / 2);
    if (bestLag > 0 && octaveUpLag > 0 && nearlyAsDeep(normalized[octaveUpLag], normalized[bestLag])) bestLag = octaveUpLag;
    if (bestLag > 0 && normalized[bestLag] <= SUSTAIN_CLARITY) {
      const frequency = refinedFrequency(normalized, bestLag, sampleRate);
      if (frequency) return { frequency, clarity: normalized[bestLag] };
    }
    return null;
  }

  // Some plucked strings have a softer fundamental. Use the deepest dip, but
  // prefer an earlier dip nearly as deep: the deepest is often at twice the
  // period, which would read an octave low.
  if (level < acquireRms) return null;
  let deepest = 1;
  for (let lag = minLag; lag <= maxLag; lag++) deepest = Math.min(deepest, normalized[lag]);
  if (deepest > ACQUIRE_CLARITY) return null;
  let bestLag = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (nearlyAsDeep(normalized[lag], deepest) && normalized[lag] <= Math.max(ACQUIRE_CLARITY, deepest * 3)) {
      while (lag < maxLag && normalized[lag + 1] < normalized[lag]) lag++;
      bestLag = lag;
      break;
    }
  }
  if (bestLag < 0) return null;
  const frequency = refinedFrequency(normalized, bestLag, sampleRate);
  return frequency ? { frequency, clarity: normalized[bestLag] } : null;
}

export default function GuitarTuner() {
  const [active, setActive] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pitch, setPitch] = useState<number | null>(null);
  const [live, setLive] = useState(false);
  const [pickString, setPickString] = useState(false);
  // null = auto-pick the string closest to what's being played.
  const [lockedString, setLockedString] = useState<number | null>(null);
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
      // Keep only the guitar's range: cut mains hum and rumble below the low E,
      // and hiss above the strings' fundamentals and first harmonics.
      const highPass = context.createBiquadFilter();
      highPass.type = "highpass";
      highPass.frequency.value = 65;
      highPass.Q.value = 0.707;
      const lowPass = context.createBiquadFilter();
      lowPass.type = "lowpass";
      lowPass.frequency.value = 1400;
      lowPass.Q.value = 0.707;
      source.connect(highPass);
      highPass.connect(lowPass);
      lowPass.connect(analyser);
      streamRef.current = stream;
      contextRef.current = context;
      acquiredStream = null;
      audioContext = null;
      setActive(true);
      const samples = new Float32Array(analyser.fftSize);
      let frame = 0;
      // Room noise level, following quiet moments quickly and rising slowly.
      let noiseFloor: number | null = null;
      const update = () => {
        if (frame++ % 3 === 0) {
          analyser.getFloatTimeDomainData(samples);
          const now = performance.now();
          const level = signalLevel(samples);
          noiseFloor = noiseFloor === null ? level : level < noiseFloor ? noiseFloor + (level - noiseFloor) * 0.3 : noiseFloor * 1.004;
          const acquireRms = Math.max(MIN_ACQUIRE_RMS, noiseFloor * ACQUIRE_ABOVE_NOISE);
          const previous = smoothedMidiRef.current;
          const tracking = previous !== null && lastPitchAtRef.current !== null && now - lastPitchAtRef.current < STALE_AFTER_MS;
          const trackedFrequency = tracking && previous !== null ? 440 * 2 ** ((previous - 69) / 12) : null;
          const detection = detectPitch(samples, context.sampleRate, trackedFrequency, acquireRms);
          const detectedMidi = detection ? 69 + 12 * Math.log2(detection.frequency / 440) : null;
          if (detectedMidi !== null) {
            lastPitchAtRef.current = now;
            recentMidiRef.current = [...recentMidiRef.current.slice(-4), detectedMidi];
            const orderedMidi = [...recentMidiRef.current].sort((a, b) => a - b);
            const medianMidi = orderedMidi[Math.floor(orderedMidi.length / 2)];
            // Smooth small frame-to-frame changes, but snap straight to a new
            // note instead of sliding through the ones in between.
            const smoothedMidi = previous === null || Math.abs(medianMidi - previous) > 0.6
              ? medianMidi
              : previous + (medianMidi - previous) * 0.22;
            smoothedMidiRef.current = smoothedMidi;
            setPitch(440 * 2 ** ((smoothedMidi - 69) / 12));
            setLive(true);
          } else if (lastPitchAtRef.current !== null && now - lastPitchAtRef.current > STALE_AFTER_MS) {
            // Keep the last reading on screen (dimmed) until the next note, but
            // start the next detection fresh.
            lastPitchAtRef.current = null;
            recentMidiRef.current = [];
            smoothedMidiRef.current = null;
            setLive(false);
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
    setLive(false);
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

  const playedMidi = pitch ? 69 + 12 * Math.log2(pitch / 440) : null;
  // Closest string, allowing for a reading an octave off (a faint string can
  // read an octave low). An exact-octave match wins over an octave-shifted one.
  const stringDistance = (stringMidi: number) => playedMidi === null ? Infinity
    : Math.min(Math.abs(stringMidi - playedMidi), Math.abs(stringMidi - playedMidi - 12) + 0.5, Math.abs(stringMidi - playedMidi + 12) + 0.5);
  const autoString = playedMidi === null ? null : STRINGS.reduce((best, string, index) =>
    stringDistance(string.midi) < stringDistance(STRINGS[best].midi) ? index : best, 0);
  const targetString = pickString ? lockedString ?? autoString : null;
  const target = targetString === null ? null : STRINGS[targetString];
  // In string mode the needle measures against the chosen string; otherwise
  // against whichever note is closest.
  const midi = target ? target.midi : pitch ? Math.round(69 + 12 * Math.log2(pitch / 440)) : null;
  const note = midi === null ? null : NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = midi === null ? null : Math.floor(midi / 12) - 1;
  let rawCents = pitch && midi !== null ? 1200 * Math.log2(pitch / (440 * 2 ** ((midi - 69) / 12))) : null;
  // A picked string can read an octave off from a strong harmonic; fold it back.
  if (target && rawCents !== null) {
    while (rawCents > 600) rawCents -= 1200;
    while (rawCents < -600) rawCents += 1200;
  }
  const cents = rawCents === null ? null : Math.round(rawCents);
  const inTune = live && cents !== null && Math.abs(cents) <= 5;
  const pitchKey = note !== null && octave !== null ? `${note}${octave}` : null;
  const pitchColor = cents === null ? "#94a3b8" : inTune ? "#34d399" : cents < 0 ? "#38bdf8" : "#fb7185";
  const pitchStatus = cents === null
    ? active ? "PLAY A STRING" : ""
    : !live ? "LAST READING · PLAY AGAIN"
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
        {!collapsed && <button type="button" aria-pressed={pickString} onClick={() => setPickString(value => !value)} className={`rounded-full border px-2.5 py-1 text-[.6rem] font-bold uppercase tracking-[.12em] transition ${pickString ? "border-[#ff66b4]/60 bg-[#ff66b4]/15 text-[#ff9dcd]" : "border-white/15 bg-transparent text-white/55 hover:text-white"}`}>Pick string</button>}
        {error && <button type="button" onClick={() => void start()} className="text-xs font-bold text-white underline underline-offset-4">Try again</button>}
        <button type="button" aria-expanded={!collapsed} aria-label={collapsed ? "Expand tuner" : "Collapse tuner"} onClick={() => setCollapsed(value => !value)} className="grid h-9 w-9 place-items-center rounded-full border-0 bg-transparent text-white/70 transition hover:bg-white/10 hover:text-white">
          <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-5 w-5 transition-transform ${collapsed ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </div>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}
    {!collapsed && !error && pickString && <div role="group" aria-label="Target string" className="mt-4 flex flex-wrap gap-2">
      <button type="button" aria-pressed={lockedString === null} onClick={() => setLockedString(null)} className={`grid h-9 flex-1 place-items-center rounded-lg border px-3 text-[.65rem] font-bold uppercase tracking-[.12em] transition sm:flex-none ${lockedString === null ? "border-[#ff66b4] bg-[#ff66b4]/20 text-white" : "border-white/10 bg-white/[.04] text-white/60 hover:text-white"}`}>Auto</button>
      {STRINGS.map((string, index) => <button key={string.midi} type="button" aria-pressed={lockedString === index} onClick={() => setLockedString(current => current === index ? null : index)} className={`grid h-9 min-w-9 flex-1 place-items-center rounded-lg border text-sm font-black transition sm:flex-none sm:px-3 ${lockedString === index ? "border-[#ff66b4] bg-[#ff66b4]/20 text-white" : lockedString === null && targetString === index ? "border-[#ff66b4]/50 bg-[#ff66b4]/10 text-[#ff9dcd]" : "border-white/10 bg-white/[.04] text-white/60 hover:text-white"}`}>{string.label}<span className="sr-only"> string, {NOTE_NAMES[string.midi % 12]}{Math.floor(string.midi / 12) - 1}</span></button>)}
    </div>}
    {!collapsed && !error && <div className="mt-5 grid items-center gap-5 sm:grid-cols-[112px_minmax(0,1fr)] sm:gap-7">
      <div className={`mx-auto grid h-24 w-24 place-items-center rounded-2xl border-2 bg-black/25 text-center shadow-inner transition-opacity ${live || !note ? "opacity-100" : "opacity-50"}`} style={{ borderColor: `${pitchColor}88`, color: pitchColor, boxShadow: `0 0 24px ${pitchColor}18, inset 0 0 18px ${pitchColor}10` }} aria-live="polite" aria-label={note ? `${note}${octave}` : "No pitch detected"}>
        {note ? <span className="flex items-baseline font-black tabular-nums"><span className="text-4xl leading-none">{note}</span><sub className="ml-1 text-sm">{octave}</sub></span> : <span className="text-3xl font-bold text-white/25">—</span>}
      </div>
      <div className={`min-w-0 transition-opacity ${live || cents === null ? "opacity-100" : "opacity-60"}`}>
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
