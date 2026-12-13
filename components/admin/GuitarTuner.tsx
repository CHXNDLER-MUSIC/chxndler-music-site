"use client";

import { useEffect, useRef, useState } from "react";

const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

function detectPitch(buffer: Float32Array, sampleRate: number) {
  let rms = 0;
  for (const sample of buffer) rms += sample * sample;
  // Phone and laptop microphones can deliver a clean guitar signal well below
  // this level. Correlation is normalized below, so this is only a noise gate.
  if (Math.sqrt(rms / buffer.length) < 0.003) return null;

  const minLag = Math.floor(sampleRate / 1100);
  const maxLag = Math.min(Math.floor(sampleRate / 65), buffer.length / 2);
  let bestLag = -1;
  let bestCorrelation = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0;
    let left = 0;
    let right = 0;
    for (let i = 0; i < buffer.length - lag; i++) {
      const a = buffer[i];
      const b = buffer[i + lag];
      cross += a * b;
      left += a * a;
      right += b * b;
    }
    const correlation = cross / Math.sqrt(left * right || 1);
    if (correlation > bestCorrelation) {
      bestCorrelation = correlation;
      bestLag = lag;
    }
  }
  return bestCorrelation > 0.7 && bestLag > 0 ? sampleRate / bestLag : null;
}

export default function GuitarTuner() {
  const [active, setActive] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pitch, setPitch] = useState<number | null>(null);
  const [error, setError] = useState("");
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const requestRef = useRef(0);
  const inTuneRef = useRef(false);
  const smoothedPitchRef = useRef<number | null>(null);
  const recentPitchesRef = useRef<number[]>([]);

  async function start() {
    const request = ++requestRef.current;
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Microphone access requires a secure connection.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
      });
      if (request !== requestRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const context = new AudioContext();
      if (context.state === "suspended") await context.resume();
      if (request !== requestRef.current) {
        stream.getTracks().forEach(track => track.stop());
        void context.close();
        return;
      }
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      source.connect(analyser);
      streamRef.current = stream;
      contextRef.current = context;
      setActive(true);
      const samples = new Float32Array(analyser.fftSize);
      let frame = 0;
      const update = () => {
        if (frame++ % 3 === 0) {
          analyser.getFloatTimeDomainData(samples);
          const detectedPitch = detectPitch(samples, context.sampleRate);
          // Keep the last note through quiet gaps and smooth noisy pitch changes.
          if (detectedPitch !== null) {
            recentPitchesRef.current = [...recentPitchesRef.current.slice(-4), detectedPitch];
            const orderedPitches = [...recentPitchesRef.current].sort((a, b) => a - b);
            const stablePitch = orderedPitches[Math.floor(orderedPitches.length / 2)];
            const previous = smoothedPitchRef.current;
            const smoothed = previous === null ? stablePitch : previous + (stablePitch - previous) * 0.06;
            smoothedPitchRef.current = smoothed;
            setPitch(smoothed);
          }
        }
        frameRef.current = requestAnimationFrame(update);
      };
      update();
    } catch {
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
    smoothedPitchRef.current = null;
    recentPitchesRef.current = [];
    inTuneRef.current = false;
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

  useEffect(() => {
    if (cents === null) return;
    if (inTune && !inTuneRef.current) {
      const context = contextRef.current;
      if (context && context.state === "running") {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const now = context.currentTime;
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.17);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      }
    }
    // A small hysteresis prevents repeated chimes while the string wavers
    // around the in-tune threshold.
    if (!inTune && Math.abs(cents) > 12) inTuneRef.current = false;
    else if (inTune) inTuneRef.current = true;
  }, [cents, inTune]);

  return <section aria-label="Guitar tuner" className="mb-5 rounded-xl border border-[#ff66b4]/20 bg-[#111116] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-[.65rem] font-bold uppercase tracking-[.18em] text-[#ff9dcd]">Tuner</h2>
      <div className="flex items-center gap-3">
        {error && <button type="button" onClick={() => void start()} className="text-xs font-bold text-white underline underline-offset-4">Try again</button>}
        <button type="button" aria-expanded={!collapsed} aria-label={collapsed ? "Expand tuner" : "Collapse tuner"} onClick={() => setCollapsed(value => !value)} className="grid h-9 w-9 place-items-center rounded-full border-0 bg-transparent text-white/70 transition hover:bg-white/10 hover:text-white">
          <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-5 w-5 transition-transform ${collapsed ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </div>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}
    {!collapsed && !error && <div className="mt-4 flex flex-col items-center gap-3 text-center">
      <div className={`grid h-16 w-16 shrink-0 place-items-center rounded-xl border text-2xl font-black ${inTune ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-200" : "border-white/10 bg-black/20 text-white"}`}>{note ? <>{note}<sub className="ml-0.5 text-xs">{octave}</sub></> : <span className="text-white/30">—</span>}</div>
      <div className="w-full">
        <p className="text-xs font-semibold text-white/55">{cents === null ? (active ? "Listening…" : "") : `${cents > 0 ? "+" : ""}${cents} cents${inTune ? " · In tune" : ""}`}</p>
        <div className="mt-2 flex justify-between text-[.65rem] text-white/40"><span>♭</span><span>♯</span></div>
        <div className="relative h-2 rounded-full bg-white/10">
          {[-50, -25, -10, 0, 10, 25, 50].map(mark => <span key={mark} aria-hidden="true" className={`absolute top-1/2 w-px -translate-x-1/2 -translate-y-1/2 ${mark === 0 ? "h-4 bg-emerald-300/80" : Math.abs(mark) === 25 ? "h-3 bg-white/40" : "h-2 bg-white/25"}`} style={{ left: `${50 + mark / 2}%` }} />)}
          {cents !== null && <div className={`absolute top-[-3px] h-3.5 w-3.5 rounded-full shadow ${inTune ? "bg-emerald-300" : "bg-[#ff9dcd]"}`} style={{ left: `calc(${Math.max(0, Math.min(100, 50 + cents / 2))}% - 7px)` }} />}
        </div>
        <p className="mt-2 text-xs text-white/50">{pitch ? `${pitch.toFixed(1)} Hz` : ""}</p>
      </div>
    </div>}
  </section>;
}
