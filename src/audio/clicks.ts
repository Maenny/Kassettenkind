/**
 * Mechanical noises, made up from filtered noise bursts.
 * Placeholders until recorded or free sounds are chosen.
 */
type Burst = { at: number; freq: number; q: number; gain: number; decay: number };

const SOUNDS = {
  down: [{ at: 0, freq: 1900, q: 1.2, gain: 0.5, decay: 0.012 }, { at: 0.018, freq: 420, q: 2, gain: 0.7, decay: 0.03 }],
  up: [{ at: 0, freq: 2600, q: 1.5, gain: 0.35, decay: 0.01 }, { at: 0.012, freq: 700, q: 2, gain: 0.3, decay: 0.02 }],
  reverse: [
    { at: 0, freq: 900, q: 2, gain: 0.6, decay: 0.03 }, { at: 0.09, freq: 300, q: 2, gain: 0.9, decay: 0.05 },
    { at: 0.2, freq: 1700, q: 1.5, gain: 0.5, decay: 0.02 },
  ],
  door: [{ at: 0, freq: 1300, q: 1, gain: 0.5, decay: 0.02 }, { at: 0.07, freq: 260, q: 1.5, gain: 1, decay: 0.07 }],
} satisfies Record<string, Burst[]>;

export type Sound = keyof typeof SOUNDS;

export class Clicks {
  enabled = true;
  private noise: AudioBuffer;

  constructor(private ctx: AudioContext, private out: AudioNode) {
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  play(name: Sound) {
    if (!this.enabled) return;
    for (const b of SOUNDS[name]) {
      const t = this.ctx.currentTime + b.at;
      const src = new AudioBufferSourceNode(this.ctx, { buffer: this.noise });
      const band = new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: b.freq * (0.95 + Math.random() * 0.1), Q: b.q });
      const gain = new GainNode(this.ctx, { gain: 0 });
      gain.gain.setValueAtTime(b.gain, t);
      gain.gain.setTargetAtTime(0, t, b.decay);
      src.connect(band).connect(gain).connect(this.out);
      src.start(t, Math.random() * 0.5, b.decay * 8);
    }
  }
}
