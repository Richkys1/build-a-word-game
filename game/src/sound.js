// Sound: every effect is synthesized with WebAudio — no audio files, no network.
// The first user gesture unlocks the audio context (browsers block sound before that).
export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (!context) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function tone(frequency, startAt, duration, type, volume) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, ctx.currentTime + startAt);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startAt + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(ctx.currentTime + startAt);
    oscillator.stop(ctx.currentTime + startAt + duration + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** A soft tick as a tile joins the word. */
    select() {
      tone(520, 0, 0.07, 'sine', 0.08);
    },
    /** A rising two-note chime when a word scores. */
    score(chained) {
      tone(523.25, 0, 0.12, 'triangle', 0.12);
      tone(659.25, 0.07, 0.14, 'triangle', 0.12);
      if (chained) tone(783.99, 0.14, 0.2, 'triangle', 0.14);
    },
    /** A low buzz when a word is refused. */
    error() {
      tone(160, 0, 0.16, 'sawtooth', 0.06);
    },
    /** A short fanfare when the chain grows. */
    chain(level) {
      const base = 440 + Math.min(level, 5) * 40;
      tone(base, 0, 0.1, 'triangle', 0.12);
      tone(base * 1.25, 0.08, 0.12, 'triangle', 0.12);
      tone(base * 1.5, 0.16, 0.18, 'triangle', 0.12);
    },
    /** The clock's last-ten-seconds tick. */
    tick() {
      tone(880, 0, 0.05, 'square', 0.04);
    },
    /** The end-of-game chord. */
    over() {
      tone(392, 0, 0.3, 'triangle', 0.12);
      tone(523.25, 0.12, 0.3, 'triangle', 0.12);
      tone(659.25, 0.24, 0.5, 'triangle', 0.12);
    },
  };
}
