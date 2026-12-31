import type { PlayerState } from '../player/player';
import type { Album } from '../library/types';

/**
 * Play, stop, next and previous on keyboards and headphones, also while
 * another program is in front. Browsers give these keys only to pages with a
 * playing media element, but the tape is made of single samples. So a silent
 * recording runs beside it, for as long as the tape does.
 */
export class MediaKeys {
  private silence: HTMLAudioElement | null = null;
  private album: Album | null = null;
  private playing = false;
  private told = 0;

  /** `picture` finds the cover, which the system shows beside the title. */
  constructor(keys: { play(): void; stop(): void; skip(direction: 1 | -1): void }, private picture: (album: Album) => Promise<string | null>) {
    if (!('mediaSession' in navigator)) return;
    const on = (action: MediaSessionAction, run: () => void) => {
      try { navigator.mediaSession.setActionHandler(action, run); } catch { /* unknown to this browser */ }
    };
    on('play', () => keys.play());
    on('pause', () => keys.stop());
    on('stop', () => keys.stop());
    on('nexttrack', () => keys.skip(1));
    on('previoustrack', () => keys.skip(-1));
  }

  update(s: PlayerState) {
    if (!('mediaSession' in navigator)) return;
    const session = navigator.mediaSession, playing = s.transport !== 'stop' && !!s.album;
    if (s.album !== this.album) { this.album = s.album; void this.describe(s); }
    else if (session.metadata && s.album && session.metadata.title !== title(s)) session.metadata.title = title(s);

    const now = performance.now();
    if (playing !== this.playing || now - this.told > 5000) {
      this.told = now;
      // Without a known length the system shows no progress, that is fine.
      try { session.setPositionState(s.length > 0 ? { duration: s.length, position: Math.min(Math.max(s.elapsed, 0), s.length) } : undefined); } catch { /* not supported */ }
    }
    if (playing === this.playing) return;
    this.playing = playing;
    session.playbackState = playing ? 'playing' : s.album ? 'paused' : 'none';
    if (playing) void (this.silence ??= silence()).play().catch(() => { /* before the first click, nothing plays then either */ });
    else this.silence?.pause();
  }

  private async describe(s: PlayerState) {
    const { album } = s;
    if (!album) { navigator.mediaSession.metadata = null; return; }
    const about = { title: title(s), artist: album.artist || 'Kassettenkind', album: album.title };
    navigator.mediaSession.metadata = new MediaMetadata(about);
    const src = await this.picture(album).catch(() => null);
    if (src && this.album === album) {
      const now = navigator.mediaSession.metadata;
      navigator.mediaSession.metadata = new MediaMetadata({ ...about, title: now?.title ?? about.title, artwork: [{ src, sizes: '256x256', type: 'image/jpeg' }] });
    }
  }
}

const title = (s: PlayerState) => (s.album && s.album.tracks.length > 1 ? s.track : s.album?.title) ?? '';

/** Ten seconds of nothing. Browsers do not count anything shorter as a recording. */
function silence(): HTMLAudioElement {
  const RATE = 8000, length = RATE * 10;
  const wav = new DataView(new ArrayBuffer(44 + length));
  const write = (at: number, text: string) => [...text].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
  write(0, 'RIFF'); wav.setUint32(4, 36 + length, true); write(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
  wav.setUint32(24, RATE, true); wav.setUint32(28, RATE, true); wav.setUint16(32, 1, true); wav.setUint16(34, 8, true);
  write(36, 'data'); wav.setUint32(40, length, true);
  new Uint8Array(wav.buffer, 44).fill(128); // the middle, for 8 bits
  const audio = new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })));
  audio.loop = true;
  return audio;
}
