// Sound, synthesised on the spot with the Web Audio API: no audio files, nothing fetched.
// The context is only created after a click, as browsers require.

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  tone(freq, dur, type = "sine", gain = 0.5, slide = 1) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), now + dur);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur, gain = 0.3, cutoff = 900) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const frames = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const env = ctx.createGain();
    env.gain.value = gain;
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(now);
  }

  mine(blockId) {
    this.noise(0.09, 0.35, 700 + blockId * 40);
    this.tone(150 + blockId * 6, 0.07, "square", 0.12, 0.7);
  }

  place() {
    this.noise(0.07, 0.22, 1500);
    this.tone(320, 0.06, "triangle", 0.14, 1.2);
  }

  step() {
    this.noise(0.05, 0.09, 500);
  }

  shard() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.34, "sine", 0.3, 1.01), i * 85);
    });
  }

  flip() {
    this.tone(220, 0.5, "sawtooth", 0.16, 0.4);
    this.tone(330, 0.5, "sine", 0.12, 2.6);
  }

  hurt() {
    this.tone(140, 0.22, "square", 0.2, 0.6);
  }

  fail() {
    [392, 311, 233, 155].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, "triangle", 0.26, 0.94), i * 130));
  }

  win() {
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.55, "sine", 0.3, 1.005), i * 140);
    });
  }
}
