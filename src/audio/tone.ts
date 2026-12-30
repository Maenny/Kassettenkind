/**
 * The NORMAL / CrO2 switch. NORMAL leaves the sound untouched. CrO2 is not a
 * simulation of chrome tape but a nostalgic sound: fuller bass, rounded
 * treble, gentle saturation and compression.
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
    const drive = new GainNode(ctx, { gain: 1.5 });
    const saturation = new WaveShaperNode(ctx, { curve: softClip(), oversample: '2x' });
    const chain: AudioNode[] = [
      this.input,
      filter({ type: 'highpass', frequency: 38, Q: 0.7 }),
      filter({ type: 'peaking', frequency: 95, Q: 0.8, gain: 4 }), // the bass bump of a tape head
      filter({ type: 'peaking', frequency: 420, Q: 0.9, gain: -1.5 }),
      drive,
      saturation,
      new DynamicsCompressorNode(ctx, { threshold: -20, knee: 18, ratio: 2.2, attack: 0.012, release: 0.22 }),
      filter({ type: 'peaking', frequency: 3200, Q: 0.7, gain: 1.8 }),
      filter({ type: 'highshelf', frequency: 7500, gain: -4 }),
      filter({ type: 'lowpass', frequency: 12500, Q: 0.6 }),
      new GainNode(ctx, { gain: 0.45 }), // brings it back to the loudness of NORMAL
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

function softClip(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    // Slightly uneven, which adds the warm even overtones.
    curve[i] = Math.tanh(1.6 * x + 0.06) / Math.tanh(1.6) - Math.tanh(0.06) / Math.tanh(1.6);
  }
  return curve;
}
