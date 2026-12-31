import { invoke } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import { Sounds } from '../audio/sounds';
import { settings, store } from '../settings';
import type { Album } from '../library/types';
import type { LibraryState } from '../tapes/browser';
import { desktopFile } from './library';

/**
 * In the desktop program the collection is a window of its own. The player
 * window owns the library and sends it over; the collection only answers
 * which cassette was picked.
 */
interface Shipment { albums: unknown[]; state: LibraryState; current: string }

type Packed = Omit<Album, 'cover' | 'tracks' | 'alternates'> & {
  cover: { path: string; size: number } | null;
  alternates: { path: string; size: number }[];
  tracks: (Omit<Album['tracks'][number], 'file'> & { file: { path: string; size: number } })[];
};

const only = ({ path, size }: { path: string; size: number }) => ({ path, size });
const pack = (a: Album): Packed => ({ ...a, cover: a.cover && only(a.cover), alternates: a.alternates.map(only), tracks: a.tracks.map((t) => ({ ...t, file: only(t.file) })) });
const unpack = (a: Packed): Album => ({ ...a, cover: a.cover && desktopFile(a.cover), alternates: a.alternates.map(desktopFile), tracks: a.tracks.map((t) => ({ ...t, file: desktopFile(t.file) })) });

/** Used by the player window. */
export class TapesWindow {
  private albums: Album[] = [];
  private state: LibraryState = 'none';
  private current = '';

  constructor(onInsert: (id: string) => void, onChooseFolder: () => void, onUpdate: () => void) {
    void listen('tapes-ready', () => this.send());
    void listen<string>('tapes-insert', (e) => onInsert(e.payload));
    void listen('tapes-choose-folder', () => onChooseFolder());
    void listen('tapes-update', () => onUpdate());
  }

  setAlbums(albums: Album[], state: LibraryState) { this.albums = albums; this.state = state; this.send(); }
  setCurrent(id: string) { this.current = id; void emitTo('tapes', 'tapes-current', id); }
  show() { void invoke('show_tapes'); }
  /** Opens the window hidden and lets it get everything ready, so that it appears at once later. */
  prepare() { void invoke('prepare_tapes'); }

  private send() {
    void emitTo('tapes', 'tapes-albums', { albums: this.albums.map(pack), state: this.state, current: this.current } satisfies Shipment);
  }
}

/** Used by the collection window. */
export async function runTapesWindow() {
  const { TapeBrowser } = await import('../tapes/browser');
  const container = document.createElement('main');
  container.className = 'whole';
  document.body.replaceChildren(container);
  // Sound of its own: volume and switch belong to the other window, so they are read each time.
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const volume = new GainNode(ctx);
  volume.connect(ctx.destination);
  const sounds = new Sounds(ctx, volume);
  let quiet = 0;
  const listenIn = (open: boolean) => {
    clearTimeout(quiet);
    if (open) void ctx.resume(); else quiet = window.setTimeout(() => void ctx.suspend(), 1500);
  };
  listenIn(false);
  const browser = new TapeBrowser(container, {
    onSound(name, how) {
      const now = { ...settings, ...store.get<Partial<typeof settings>>('settings', {}) };
      sounds.enabled = now.buttonSounds;
      volume.gain.value = now.volume ** 2;
      sounds.play(name, how);
    },
    onInsert(album) { browser.show(false); listenIn(false); void emitTo('main', 'tapes-insert', album.id); void invoke('hide_tapes'); },
    onChooseFolder: () => void emitTo('main', 'tapes-choose-folder'),
    onUpdate: () => void emitTo('main', 'tapes-update'),
    onClose: () => { listenIn(false); void invoke('hide_tapes'); }, // Esc
  });
  browser.setAlbums([], 'reading'); // the real state arrives a moment later
  // It is made hidden and says itself when it is shown or put away.
  const look = () => browser.setGraphics(store.get<Partial<typeof settings>>('settings', {}).graphics ?? 'auto');
  await listen<boolean>('tapes-visible', (e) => { if (e.payload) look(); listenIn(e.payload); if (e.payload !== browser.open) browser.show(e.payload, true); });
  await listen<Shipment>('tapes-albums', ({ payload }) => {
    browser.setCurrent(payload.current);
    browser.setAlbums((payload.albums as Packed[]).map(unpack), payload.state);
  });
  await listen<string>('tapes-current', (e) => browser.setCurrent(e.payload));
  await emitTo('main', 'tapes-ready');
  if (!browser.open && (await invoke<boolean>('tapes_visible'))) { listenIn(true); browser.show(true, true); }
}
