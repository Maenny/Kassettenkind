/**
 * Placeholder sound for M1: a quiet synthetic motor that spins up and down.
 * It makes interruptions audible when the player moves between windows.
 * Replaced by the tape engine (M2) and recorded sounds.
 */
export class Motor {
  private ctx: AudioContext | null = null;
  private source!: AudioBufferSourceNode;
  private gain!: GainNode;

  setRunning(on: boolean) {
    if (!this.ctx) {
      if (!on) return;
      this.start();
    }
    const ctx = this.ctx!;
    void ctx.resume();
    const t = ctx.currentTime;
    this.gain.gain.setTargetAtTime(on ? 0.09 : 0, t, on ? 0.12 : 0.2);
    this.source.playbackRate.setTargetAtTime(on ? 1 : 0.15, t, on ? 0.15 : 0.22);
  }

  private start() {
    const ctx = (this.ctx = new AudioContext());
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / ctx.sampleRate;
      low += (Math.random() * 2 - 1 - low) * 0.06;
      d[i] = Math.sin(2 * Math.PI * 110 * t) * 0.4 + Math.sin(2 * Math.PI * 220 * t) * 0.15 + low * 0.9;
    }
    this.source = new AudioBufferSourceNode(ctx, { buffer, loop: true, playbackRate: 0.15 });
    this.gain = new GainNode(ctx, { gain: 0 });
    this.source.connect(this.gain).connect(ctx.destination);
    this.source.start();
  }
}
