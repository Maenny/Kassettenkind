/**
 * The NORMAL / CrO2 switch. NORMAL leaves the sound untouched. CrO2 is not a
 * simulation of chrome tape but a nostalgic sound, meant to be pleasant for
 * hours: a little more warmth below, slightly rounded treble, and saturation
 * that only touches loud peaks. The amounts follow what good cassette decks
 * did and what tape effects call subtle: a head bump of 2 to 3 dB and treble
 * up to about 15 kHz. Hiss and flutter are made in tape-worklet.js.
 */
export class Tone {
  readonly input: GainNode;
  private dry: GainNode;
  private wet: GainNode;

  constructor(private ctx: AudioContext, output: AudioNode, retro: boolean) {
    this.input = new GainNode(ctx);
    this.dry = new GainNode(ctx, { gain: retro ? 0 : 1 });
    this.wet = new GainNode(ctx, { gain: retro ? 1 : 0 });

    const filter = (o: BiquadFilterOptions) => new BiquadFilterNode(ctx, o);
    const chain: AudioNode[] = [
      this.input,
      filter({ type: 'highpass', frequency: 30, Q: 0.7 }),
      filter({ type: 'peaking', frequency: 85, Q: 0.7, gain: 2.4 }), // the bass bump of a tape head
      new GainNode(ctx, { gain: 1 / ROOM }),
      new WaveShaperNode(ctx, { curve: softClip(), oversample: '2x' }),
      new DynamicsCompressorNode(ctx, { threshold: -16, knee: 14, ratio: 1.5, attack: 0.02, release: 0.25 }),
      filter({ type: 'highshelf', frequency: 8000, gain: -2 }),
      filter({ type: 'lowpass', frequency: 15500, Q: 0.6 }),
      new GainNode(ctx, { gain: LEVEL }), // brings it back to the loudness of NORMAL
      this.wet,
      output,
    ];
    chain.reduce((a, b) => a.connect(b));
    this.input.connect(this.dry).connect(output);
  }

  set(retro: boolean) {
    const t = this.ctx.currentTime;
    this.dry.gain.setTargetAtTime(retro ? 0 : 1, t, 0.025);
    this.wet.gain.setTargetAtTime(retro ? 1 : 0, t, 0.025);
  }
}

/** Measured, so that switching does not change the loudness. */
const LEVEL = 0.82;

const DRIVE = 0.75;
/** The curve reaches this far beyond full level, so that loud basses are rounded and never cut off. */
const ROOM = 2;

function softClip(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049);
  const shape = (x: number) => Math.tanh(DRIVE * x + 0.04); // slightly uneven, which adds warm even overtones
  const slope = DRIVE * (1 - Math.tanh(0.04) ** 2);
  for (let i = 0; i < curve.length; i++) {
    const x = ((i / (curve.length - 1)) * 2 - 1) * ROOM;
    curve[i] = (shape(x) - shape(0)) / slope; // quiet sounds pass unchanged
  }
  return curve;
}
