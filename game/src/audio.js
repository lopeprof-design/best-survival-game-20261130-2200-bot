// Tiny WebAudio synth: every sound is generated, no audio files, no network.
// The context only starts on a real gesture, so a headless screenshot run
// stays silent.
export function createAudio() {
  let ctx = null;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext ?? window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const c = ensure();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type ?? 'sine';
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(gain ?? 0.1, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      osc.connect(g).connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + dur);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  function noise(dur, gain, cutoff) {
    const c = ensure();
    if (!c) return;
    try {
      const len = Math.floor(c.sampleRate * dur);
      const buffer = c.createBuffer(1, len, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff ?? 900;
      const g = c.createGain();
      g.gain.value = gain ?? 0.12;
      src.connect(filter).connect(g).connect(c.destination);
      src.start();
    } catch {
      // Sound is garnish.
    }
  }

  return {
    unlock: ensure,
    chop() { noise(0.09, 0.14, 500); tone(150, 0.08, 'triangle', 0.08, 90); },
    pickup() { tone(740, 0.09, 'sine', 0.09, 990); },
    build() { tone(330, 0.1, 'triangle', 0.1); setTimeout(() => tone(440, 0.12, 'triangle', 0.1), 90); },
    hurt() { tone(220, 0.22, 'sawtooth', 0.09, 110); },
    growl() { tone(82, 0.5, 'sawtooth', 0.07, 62); },
    eat() { tone(620, 0.08, 'sine', 0.09, 830); },
    cook() { noise(0.25, 0.08, 2400); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.1), i * 130)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.09), i * 150)); },
    click() { tone(520, 0.05, 'sine', 0.06); },
  };
}
