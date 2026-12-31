import { Clicks, type Sound } from '../audio/clicks';
import { Deck } from '../audio/deck';
import { openTrack, type OpenTrack } from '../audio/media';
import { Tone } from '../audio/tone';
import type { Album } from '../library/types';
import { settings, store } from '../settings';
import { flipPosition, splitSides, tapeProgress, type Side } from './sides';

export type Transport = 'stop' | 'play' | 'ff' | 'rew';

export interface PlayerState {
  album: Album | null;
  transport: Transport;
  side: number;
  sides: number;
  /** Seconds on the current side. */
  pos: number;
  /** Seconds since the start of the album, and of the whole album. For a single file that is the file. */
  elapsed: number;
  length: number;
  rate: number;
  progress: number;
  track: string;
}

const JUMP = 30; // seconds, for recordings without tracks
const SPOOL_SLOW = 14, SPOOL_FAST = 45;

interface Saved { track: number; offset: number }

export class Player {
  private ctx: AudioContext | null = null;
  private volume!: GainNode;
  private deck!: Deck;
  private clicks!: Clicks;
  private tone!: Tone;
  private ready: Promise<void> | null = null;

  private album: Album | null = null;
  private opened: OpenTrack[] = [];
  private playable: number[] = []; // indexes into album.tracks
  private sides: Side[] = [];
  private side = 0;
  private pos = 0;
  private rate = 0;
  private transport: Transport = 'stop';
  private before: Transport = 'stop';
  private spoolTimer = 0;
  private reverseTimer = 0;
  private lastSave = 0;
  private loading = 0;

  constructor(private onChange: (s: PlayerState) => void, private onError: (message: string) => void) {
    window.addEventListener('pagehide', () => this.save());
  }

  /** Must be called from a click: browsers only allow sound after one. */
  wake(): Promise<void> {
    if (!this.ready) {
      const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
      this.volume = new GainNode(ctx, { gain: settings.volume ** 2 });
      this.volume.connect(ctx.destination);
      this.clicks = new Clicks(ctx, this.volume);
      this.deck = new Deck(ctx, {
        onPosition: (pos, rate) => this.moved(pos, rate),
        onEdge: (end) => this.edge(end),
        onBadSegment: (i) => {
          const s = this.sides[this.side];
          this.onError(`Could not read "${this.album?.tracks[this.playable[s.first + i]]?.title}"`);
        },
      });
      this.tone = new Tone(ctx, this.volume, settings.retro);
      this.ready = this.deck.init(this.tone.input).then(() => this.applySettings());
    }
    void this.ctx!.resume();
    return this.ready;
  }

  sound(name: Sound) { if (this.ctx) this.clicks.play(name); }

  get current() { return this.album; }

  /** Puts in a cassette. The old one keeps playing until the new one is ready. */
  async load(album: Album): Promise<boolean> {
    const token = ++this.loading;
    await this.wake();
    const results = await Promise.allSettled(album.tracks.map((t) => openTrack(t.file)));
    const ok = results.flatMap((r, i) => (r.status === 'fulfilled' ? [{ i, t: r.value }] : []));
    if (token !== this.loading) { ok.forEach(({ t }) => t.close()); return false; }
    if (!ok.length) { this.onError(`"${album.title}" has no tracks that can be played here`); return false; }
    this.clear();
    if (ok.length < results.length) this.onError(`${results.length - ok.length} track(s) cannot be played here and were skipped`);
    this.album = album;
    this.playable = ok.map((o) => o.i);
    this.opened = ok.map((o) => o.t);
    this.layOut(store.get<Saved>(`pos:${album.id}`, { track: 0, offset: 0 }));
    store.set('last', album.id);
    this.changed();
    return true;
  }

  private clear() {
    this.save();
    this.setTransport('stop');
    this.opened.forEach((t) => t.close());
    this.opened = [];
    this.album = null;
    this.sides = [];
    this.deck?.load([], 0);
  }

  play() {
    if (!this.album) return;
    const s = this.sides[this.side];
    if (this.side === this.sides.length - 1 && this.pos > s.length - 0.2) this.toSide(0, 0); // play again
    this.setTransport('play');
  }

  stop() { this.setTransport('stop'); this.save(); }

  /** Hold to spool. Returns to what happened before when released. */
  startSpool(direction: 'ff' | 'rew') {
    if (!this.album) return;
    if (this.transport === 'play' || this.transport === 'stop') this.before = this.transport;
    this.setTransport(direction);
    const sign = direction === 'ff' ? 1 : -1;
    const t0 = performance.now();
    this.spoolTimer = window.setInterval(() => {
      const held = Math.min(1, (performance.now() - t0) / 5000);
      this.deck.setSpeed(sign * (SPOOL_SLOW + (SPOOL_FAST - SPOOL_SLOW) * held));
    }, 200);
  }

  endSpool() {
    if (this.transport === 'ff' || this.transport === 'rew') this.setTransport(this.before);
  }

  skip(direction: 1 | -1) {
    if (!this.album) return;
    const marks = this.marks(), at = this.mark(marks);
    if (marks.length === 1) { this.seek(this.pos + direction * JUMP); return; }
    const here = this.locate(), into = here.offset - marks[at].offset;
    const to = marks[direction > 0 ? at + 1 : into > 3 ? at : Math.max(0, at - 1)];
    if (to) this.toTrack(to.index, to.offset);
  }

  /** Everything FF and REW can jump to: the tracks, and the chapters inside them. */
  private marks(): { index: number; offset: number; title: string }[] {
    return this.playable.flatMap((track, index) => {
      const { title, chapters } = this.album!.tracks[track];
      const inside = chapters?.filter((c) => c.start < this.opened[index].duration - 1) ?? [];
      return inside.length > 1 ? inside.map((c) => ({ index, offset: c.start, title: c.title })) : [{ index, offset: 0, title }];
    });
  }

  /** The mark that is playing now. */
  private mark(marks: { index: number; offset: number }[]): number {
    const { index, offset } = this.locate();
    return Math.max(0, marks.findLastIndex((m) => m.index < index || (m.index === index && m.offset <= offset + 0.05)));
  }

  /** Turns the cassette over in place. */
  flip() {
    if (this.sides.length < 2) return;
    this.sound('reverse');
    const to = 1 - this.side;
    this.toSide(to, flipPosition(this.pos, this.sides[this.side], this.sides[to]));
  }

  setVolume(v: number) {
    settings.volume = Math.min(1, Math.max(0, v));
    if (this.ctx) this.volume.gain.setTargetAtTime(settings.volume ** 2, this.ctx.currentTime, 0.02);
  }

  /** Call after settings changed. */
  applySettings() {
    if (!this.ctx) return;
    this.clicks.enabled = settings.buttonSounds;
    this.deck.setOptions({ effects: settings.tapeEffects, hiss: settings.hiss && settings.retro });
    this.tone.set(settings.retro);
    const two = this.sides.length === 2;
    if (this.album && this.opened.length > 1 && two !== settings.autoReverse) {
      const { index, offset } = this.locate();
      const was = this.transport;
      this.layOut({ track: this.playable[index], offset });
      this.setTransport(was === 'play' ? 'play' : 'stop');
    }
  }

  save() {
    if (!this.album || !this.sides.length) return;
    const { index, offset } = this.locate();
    store.set(`pos:${this.album.id}`, { track: this.playable[index], offset } satisfies Saved);
  }

  private setTransport(t: Transport) {
    clearInterval(this.spoolTimer);
    clearTimeout(this.reverseTimer);
    this.transport = t;
    this.deck?.setSpeed({ stop: 0, play: 1, ff: SPOOL_SLOW, rew: -SPOOL_SLOW }[t]);
    this.changed();
  }

  private layOut(saved: Saved) {
    this.sides = splitSides(this.opened.map((t) => t.duration), settings.autoReverse);
    const index = Math.max(0, this.playable.indexOf(saved.track));
    this.toTrack(index, saved.offset);
  }

  private toTrack(index: number, offset: number) {
    const side = this.sides.findIndex((s) => index < s.first + s.count);
    const start = this.startOf(index, this.sides[side]);
    if (side === this.side && this.pos >= 0 && this.loadedSide === this.sides[side]) this.seek(start + offset);
    else this.toSide(side, start + offset);
  }

  private loadedSide: Side | null = null;

  private startOf(index: number, side: Side) {
    let t = 0;
    for (let i = side.first; i < index; i++) t += this.opened[i].duration;
    return t;
  }

  private toSide(side: number, pos: number) {
    const s = this.sides[side];
    let start = 0;
    const segments = this.opened.slice(s.first, s.first + s.count).map((t) => {
      const seg = { sink: t.sink, start, duration: t.duration };
      start += t.duration;
      return seg;
    });
    this.side = side;
    this.loadedSide = s;
    this.pos = pos;
    this.deck.load(segments, pos);
    if (this.transport !== 'stop') this.setTransport(this.transport);
    this.changed();
  }

  private seek(pos: number) {
    const s = this.sides[this.side];
    this.pos = Math.min(Math.max(0, pos), s.length);
    this.deck.seek(this.pos);
    this.save();
    this.changed();
  }

  private locate(): { index: number; offset: number } {
    const s = this.sides[this.side];
    let index = s.first, t = this.pos;
    while (index < s.first + s.count - 1 && t >= this.opened[index].duration - 0.01) t -= this.opened[index++].duration;
    return { index, offset: Math.max(0, t) };
  }

  private moved(pos: number, rate: number) {
    const still = rate === 0 && this.rate === 0 && pos === this.pos;
    this.pos = pos;
    this.rate = rate;
    if (rate !== 0 && performance.now() - this.lastSave > 5000) { this.lastSave = performance.now(); this.save(); }
    if (!still) this.changed();
  }

  /** The tape ran out. Side A continues on side B by itself, like a deck with auto reverse. */
  private edge(end: boolean) {
    const s = this.sides[this.side];
    if (!s) return;
    this.pos = end ? s.length : 0;
    this.rate = 0;
    const resume = this.transport === 'play';
    if (end && resume && this.side + 1 < this.sides.length) {
      this.sound('reverse');
      this.reverseTimer = window.setTimeout(() => this.toSide(this.side + 1, 0), settings.tapeEffects ? 450 : 0);
      this.changed();
      return;
    }
    clearInterval(this.spoolTimer);
    this.transport = this.before = 'stop';
    this.sound('up');
    this.save();
    this.changed();
  }

  private changed() {
    const s = this.sides[this.side];
    const marks = this.album && s ? this.marks() : [];
    const sum = (count: number) => this.opened.slice(0, count).reduce((t, o) => t + o.duration, 0);
    this.onChange({
      album: this.album,
      transport: this.transport,
      side: this.side,
      sides: this.sides.length,
      pos: this.pos,
      elapsed: (s ? sum(s.first) : 0) + this.pos,
      length: sum(this.opened.length),
      rate: this.rate,
      progress: s ? tapeProgress(this.side, this.pos, s) : 0,
      track: marks.length ? marks[this.mark(marks)].title : '',
    });
  }
}
