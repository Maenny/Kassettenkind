import type { AudioBufferSink, WrappedAudioBuffer } from 'mediabunny';
import workletUrl from './tape-worklet.js?url';

/** A piece of the tape: one track, placed at `start` seconds. */
export interface Segment { sink: AudioBufferSink; start: number; duration: number }

export interface DeckEvents {
  onPosition(pos: number, rate: number): void;
  /** The tape ran out at the end or was rewound to the beginning. */
  onEdge(end: boolean): void;
  onBadSegment(index: number): void;
}

const BLOCK = 4; // seconds decoded at once while rewinding
const PREROLL = 0.2; // decoders need a moment before their output is correct
const PIECE = 0.5; // seconds sent to the audio thread at once
const KEEP = 12; // seconds kept on the side the tape came from

/** Keeps the audio thread supplied with decoded audio around the current position. */
export class Deck {
  private node: AudioWorkletNode | null = null;
  private segments: Segment[] = [];
  private length = 0;
  private gen = 0;
  private pos = 0;
  private rate = 0;
  private target = 0;
  private lo = 0;
  private hi = 0;
  private forward: { gen: number; from: number; next: () => Promise<{ start: number; end: number; rate: number; ch: Float32Array[] | null } | null>; close: () => void } | null = null;
  private pumping = false;
  private options = { effects: true, hiss: true };

  constructor(readonly ctx: AudioContext, private events: DeckEvents) {}

  async init(output: AudioNode) {
    await this.ctx.audioWorklet.addModule(workletUrl);
    this.node = new AudioWorkletNode(this.ctx, 'kassettenkind-tape', { numberOfInputs: 0, outputChannelCount: [2] });
    this.node.port.onmessage = (e) => {
      const m = e.data;
      if (m.gen !== this.gen) return;
      if (m.type === 'position') {
        this.pos = m.pos;
        this.rate = m.rate;
        this.events.onPosition(m.pos, m.rate);
        void this.pump();
      } else {
        this.target = 0;
        this.events.onEdge(m.end);
      }
    };
    this.node.connect(output);
    this.setOptions(this.options);
  }

  load(segments: Segment[], pos: number) {
    this.segments = segments;
    const last = segments[segments.length - 1];
    this.length = last ? last.start + last.duration : 0;
    this.target = 0;
    this.reset(pos, true);
  }

  seek(pos: number) { this.reset(pos, false); }

  /** 1 is normal playback, 0 stop, larger or negative values spool. */
  setSpeed(target: number) {
    this.target = target;
    this.post({ type: 'speed', target });
    void this.pump();
  }

  setOptions(o: { effects: boolean; hiss: boolean }) {
    this.options = o;
    this.post({ type: 'options', ...o });
  }

  private post(message: object, transfer: Transferable[] = []) { this.node?.port.postMessage(message, transfer); }

  private reset(pos: number, halt: boolean) {
    this.gen++;
    this.pos = this.lo = this.hi = Math.min(Math.max(pos, 0), Math.max(0, this.length - 0.05));
    this.closeForward();
    this.post({ type: 'reset', gen: this.gen, pos: this.pos, length: this.length, halt });
    this.events.onPosition(this.pos, halt ? 0 : this.rate);
    void this.pump();
  }

  private closeForward() {
    this.forward?.close();
    this.forward = null;
  }

  private segmentAt(t: number): number {
    let i = this.segments.length - 1;
    while (i > 0 && this.segments[i].start > t + 1e-6) i--;
    return i;
  }

  private async pump() {
    if (this.pumping || !this.segments.length || !this.node) return;
    this.pumping = true;
    try {
      for (;;) {
        const gen = this.gen;
        const speed = Math.max(Math.abs(this.rate), Math.abs(this.target));
        const ahead = Math.min(60, 4 + speed * 1.5);
        const back = this.target < 0 || this.rate < -0.01;
        if (back ? this.lo > Math.max(0, this.pos - ahead) : this.hi < Math.min(this.length, this.pos + ahead)) {
          await (back ? this.fillBack(gen) : this.fillForward(gen));
        } else {
          break;
        }
        if (gen === this.gen) this.evict(back, ahead);
      }
    } finally {
      this.pumping = false;
    }
  }

  private evict(back: boolean, ahead: number) {
    const lo = this.pos - (back ? ahead + BLOCK * 2 : KEEP);
    const hi = this.pos + (back ? KEEP : ahead + BLOCK * 2);
    if (this.lo >= lo - BLOCK && this.hi <= hi + BLOCK) return;
    // The audio thread drops whole pieces, so stay on the safe side by one piece.
    if (this.lo < lo) this.lo = lo + PIECE;
    if (this.hi > hi) {
      this.hi = hi - PIECE;
      this.closeForward();
    }
    this.post({ type: 'evict', gen: this.gen, lo: this.lo, hi: this.hi });
  }

  private async fillForward(gen: number) {
    if (!this.forward || this.forward.gen !== gen) {
      this.closeForward();
      this.forward = this.openForward(gen, this.hi);
    }
    const piece = await this.forward.next();
    if (gen !== this.gen) return;
    if (!piece) { this.hi = this.length; return; }
    this.hi = piece.end;
    this.send(gen, piece);
  }

  private send(gen: number, chunk: { start: number; end: number; rate: number; ch: Float32Array[] | null }) {
    this.post({ type: 'chunk', gen, chunk }, chunk.ch?.map((c) => c.buffer) ?? []);
  }

  /** One continuous decoder run from `from` to the end of the tape, without seams. */
  private openForward(gen: number, from: number) {
    const self = this;
    let closed = false;
    let current: AsyncGenerator<WrappedAudioBuffer> | null = null;
    async function* run() {
      let at = from;
      for (let i = self.segmentAt(from); i < self.segments.length; i++) {
        const seg = self.segments[i];
        const end = seg.start + seg.duration;
        const local = at - seg.start;
        const piece = new Piece(at);
        try {
          current = seg.sink.buffers(Math.max(0, local - PREROLL));
          for await (const b of current) {
            if (closed) return;
            const done = piece.add(b, seg.start, end);
            if (piece.seconds >= PIECE || done) { const p = piece.take(); if (p) yield p; }
            if (done) break;
          }
        } catch (e) {
          if (closed) return;
          console.warn('Decoding failed', e);
          self.events.onBadSegment(i);
        }
        const rest = piece.take();
        if (rest) yield rest;
        // Files are often a little shorter than they claim. Without this the tape would stick.
        if (piece.at < end - 1e-6) yield { start: piece.at, end, rate: 1, ch: null };
        at = end;
      }
    }
    const it = run();
    return {
      gen, from,
      next: async () => { const r = await it.next(); return r.done ? null : r.value; },
      close: () => { closed = true; void current?.return(undefined).catch(() => {}); },
    };
  }

  private async fillBack(gen: number) {
    const end = this.lo;
    const seg = this.segments[this.segmentAt(end - 1e-4)];
    const start = Math.max(seg.start, end - BLOCK);
    const piece = new Piece(start);
    try {
      for await (const b of seg.sink.buffers(Math.max(0, start - seg.start - PREROLL), end - seg.start)) {
        if (gen !== this.gen) return;
        if (piece.add(b, seg.start, end)) break;
      }
    } catch (e) {
      console.warn('Decoding failed', e);
    }
    if (gen !== this.gen) return;
    const p = piece.take();
    if (p) this.send(gen, p);
    if (piece.at < end - 1e-6) this.send(gen, { start: piece.at, end, rate: 1, ch: null });
    this.lo = start;
  }
}

/** Joins the decoder's many tiny buffers and cuts them to the wanted range. */
class Piece {
  private parts: Float32Array[][] = [];
  private frames = 0;
  private rate = 0;
  private start: number;

  constructor(public at: number) { this.start = at; }

  get seconds() { return this.rate ? this.frames / this.rate : 0; }

  /** Returns true when `end` is reached. */
  add({ buffer, timestamp }: WrappedAudioBuffer, offset: number, end: number): boolean {
    const t = timestamp + offset;
    const rate = buffer.sampleRate;
    const from = Math.max(0, Math.round((this.at - t) * rate));
    const to = Math.min(buffer.length, Math.round((end - t) * rate));
    if (to > from) {
      this.rate = rate;
      const channels = Math.min(2, buffer.numberOfChannels);
      this.parts.push(Array.from({ length: channels }, (_, c) => buffer.getChannelData(c).subarray(from, to)));
      this.frames += to - from;
      this.at += (to - from) / rate;
    }
    return t + buffer.length / rate >= end - 1e-6;
  }

  take() {
    if (!this.frames) return null;
    const channels = Math.min(...this.parts.map((p) => p.length));
    const ch = Array.from({ length: channels }, (_, c) => {
      const out = new Float32Array(this.frames);
      let o = 0;
      for (const p of this.parts) { out.set(p[c], o); o += p[c].length; }
      return out;
    });
    const result = { start: this.start, end: this.at, rate: this.rate, ch };
    this.parts = [];
    this.frames = 0;
    this.start = this.at;
    return result;
  }
}
