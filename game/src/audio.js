// Tiny synthesised sound effects through WebAudio: no audio files, no network. The context
// is created lazily on the first user gesture (browsers block audio before one), and every
// call is a no-op until then or while muted. Screenshot staging never creates it.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freqFrom, freqTo, duration, type, volume) {
    const ctx = ensure();
    if (ctx === null || muted || ctx.state === 'suspended') return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqFrom, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), ctx.currentTime + duration);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration + 0.02);
    } catch {
      // Audio is decoration: a failure here must never break the game.
    }
  }

  return {
    /** Call from a real user gesture so the browser lets audio start. */
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    shoot() {
      tone(880, 320, 0.09, 'square', 0.05);
    },
    explosion() {
      tone(220, 38, 0.28, 'sawtooth', 0.12);
    },
    hit() {
      tone(140, 55, 0.3, 'triangle', 0.16);
    },
    pickup() {
      tone(660, 660, 0.07, 'sine', 0.09);
      tone(990, 990, 0.1, 'sine', 0.09);
    },
    wave() {
      tone(330, 660, 0.18, 'sine', 0.08);
    },
  };
}
