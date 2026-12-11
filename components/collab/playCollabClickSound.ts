let sharedContext: AudioContext | null = null;

export function playCollabClickSound() {
  if (typeof window === "undefined") return;
  const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return;
  if (!sharedContext || sharedContext.state === "closed") sharedContext = new AudioContextCtor();
  const context = sharedContext;
  if (!context) return;
  const play = () => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(740, now);
    oscillator.frequency.exponentialRampToValueAtTime(460, now + 0.065);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.09);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  };
  if (context.state === "suspended") void context.resume().then(play).catch(() => {});
  else play();
}
