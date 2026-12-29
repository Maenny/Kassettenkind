import { embeddedCover } from '../audio/media';
import type { Album } from '../library/types';
import { settings, type Settings } from '../settings';

export interface PanelEvents {
  onAlbum(a: Album): void;
  onChooseFolder(): void;
  onClose(): void;
  onSettings(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...children);
  return e;
}

const OPTIONS: [keyof Settings & ('tapeEffects' | 'hiss' | 'buttonSounds' | 'autoReverse'), string][] = [
  ['tapeEffects', 'Tape effects'],
  ['hiss', 'Tape hiss'],
  ['buttonSounds', 'Button sounds'],
  ['autoReverse', 'Auto reverse'],
];

/** Plain list of cassettes and settings. Stands in for the 3D collection (M4). */
export class Panel {
  readonly root = el('section', { id: 'panel', hidden: true });
  private list = el('ul');
  private empty = el('p', { className: 'empty' });
  private search = el('input', { type: 'search', placeholder: 'Search' });
  private folder = el('button', { type: 'button', className: 'main-button' });
  private albums: Album[] = [];
  private covers = new Map<string, Promise<string | null>>();
  private watcher: IntersectionObserver;
  private shown = new WeakMap<Element, Album>();
  private current = '';

  constructor(events: PanelEvents) {
    this.root.setAttribute('aria-label', 'Your cassettes');
    const close = el('button', { type: 'button', title: 'Close', textContent: '×', onclick: () => events.onClose() });
    const header = el('header', {}, el('h1', { textContent: 'Your cassettes' }), close);
    header.setAttribute('data-tauri-drag-region', '');
    this.folder.onclick = () => events.onChooseFolder();
    this.search.oninput = () => this.render();
    this.search.setAttribute('aria-label', 'Search cassettes');

    const options = el('fieldset', {}, ...OPTIONS.map(([key, text]) => {
      const box = el('input', { type: 'checkbox', checked: settings[key] });
      box.onchange = () => { settings[key] = box.checked; events.onSettings(); };
      return el('label', {}, box, text);
    }));
    this.list.onclick = (e) => {
      const button = (e.target as Element).closest('button');
      const album = button && this.shown.get(button);
      if (album) events.onAlbum(album);
    };
    this.root.append(header, el('div', { className: 'tools' }, this.search, this.folder), this.empty, this.list, options);
    this.watcher = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { this.watcher.unobserve(e.target); void this.showCover(e.target); }
    });
    this.setAlbums([], 'none');
  }

  get open() { return !this.root.hidden; }

  toggle(open: boolean) {
    this.root.hidden = !open;
    if (open) this.list.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' });
  }

  setAlbums(albums: Album[], state: 'none' | 'locked' | 'reading' | 'ready') {
    this.albums = albums;
    this.folder.textContent = state === 'locked' ? 'Reopen my folder' : state === 'none' ? 'Choose folder' : 'Change folder';
    this.folder.disabled = state === 'reading' && !albums.length;
    this.empty.textContent = {
      none: 'Choose the folder with your radio plays, podcasts or music. Files stay on your computer.',
      locked: 'Your browser needs a click to open your folder again.',
      reading: 'Reading your folder…',
      ready: 'No audio files found in this folder.',
    }[state];
    this.render();
  }

  setCurrent(id: string) {
    this.current = id;
    for (const b of this.list.querySelectorAll('button')) b.setAttribute('aria-current', String(this.shown.get(b)?.id === id));
  }

  private render() {
    const words = this.search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const found = this.albums.filter((a) => {
      const text = `${a.artist} ${a.title}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    this.empty.hidden = found.length > 0;
    if (this.albums.length && !found.length) this.empty.textContent = 'Nothing found.';
    this.watcher.disconnect();
    const top = this.list.scrollTop;
    this.list.replaceChildren(...found.map((a) => {
      const count = a.tracks.length;
      const button = el('button', { type: 'button' },
        el('div', { className: 'blank' }),
        el('span', {}, el('b', { textContent: a.title }), el('small', { textContent: a.artist })),
        el('i', { textContent: count > 1 ? `${count} tracks` : '' }));
      button.setAttribute('aria-current', String(a.id === this.current));
      this.shown.set(button, a);
      this.watcher.observe(button);
      return el('li', {}, button);
    }));
    this.list.scrollTop = top;
  }

  private async showCover(button: Element) {
    const album = this.shown.get(button);
    if (!album) return;
    let cover = this.covers.get(album.id);
    if (!cover) {
      cover = loadCover(album).catch(() => null);
      this.covers.set(album.id, cover);
    }
    const url = await cover;
    if (url) button.querySelector('.blank')?.replaceWith(el('img', { src: url, alt: '' }));
  }
}

async function loadCover(album: Album): Promise<string | null> {
  const blob = album.cover
    ? new Blob([(await album.cover.read(0, album.cover.size)) as BlobPart])
    : await embeddedCover(album.tracks[0].file);
  if (!blob) return null;
  // Covers can have several megapixels, the list needs a thumbnail.
  const bitmap = await createImageBitmap(blob, { resizeWidth: 132, resizeQuality: 'medium' });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return URL.createObjectURL(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 }));
}
