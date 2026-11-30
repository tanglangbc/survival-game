// Emberfall Isle — every sound is a small WebAudio synth: no audio files,
// no network. Chop, pickup, build, bite, growl, eating, dawn and rescue.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, low) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low;
    const gain = ac.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
  }

  return {
    get muted() {
      return muted;
    },
    unlock() {
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.22;
      return muted;
    },
    chop() {
      noise(0.09, 0.5, 900);
      tone(140, 0.08, 'triangle', 0.4, 70);
    },
    pickup() {
      tone(620, 0.09, 'sine', 0.35, 880);
    },
    build() {
      tone(180, 0.12, 'triangle', 0.45, 120);
      noise(0.12, 0.3, 500);
      setTimeout(() => tone(240, 0.14, 'triangle', 0.4, 160), 90);
    },
    eat() {
      tone(500, 0.07, 'sine', 0.3, 700);
      setTimeout(() => tone(660, 0.08, 'sine', 0.3, 900), 80);
    },
    hurt() {
      tone(220, 0.25, 'sawtooth', 0.4, 90);
      noise(0.15, 0.3, 700);
    },
    growl() {
      tone(70, 0.7, 'sawtooth', 0.25, 55);
    },
    wolfDown() {
      tone(320, 0.2, 'square', 0.2, 520);
    },
    dawn() {
      [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.3), i * 130));
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.35), i * 150));
    },
    over() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'triangle', 0.3), i * 180));
    },
  };
}
