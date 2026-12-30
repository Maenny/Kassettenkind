import { baseName, dirName } from './names';
import type { Album } from './types';

/** Says nothing about a series. */
const ANYONE = /^(?:various(?: artists?)?|va|v\.? ?a\.?|diverse(?: interpreten)?|verschiedene(?: interpreten)?|unknown(?: artist)?|unbekannt(?:er interpret|er künstler)?|h(?:ö|oe)rspiele?|h(?:ö|oe)rbuch|podcasts?|soundtrack|audiobook|music|musik)$/;
const COUNT = /[\s\-–—_.,:#([]*(?:\b(?:folge|episode|ep|fall|teil|vol|volume|nr|staffel|season|band|cd|mc)\b\.?)?[\s\-_#]*\d{1,4}(?!\d)/i;

const plain = (s: string) => s.toLowerCase().normalize('NFC').replace(/_/g, ' ').replace(/[\s\-–—.,:;!#()[\]]+/g, ' ').trim();
const enough = (s: string) => ((s.match(/\p{L}/gu)?.length ?? 0) >= 3 && !ANYONE.test(s) ? s : '');

/** `Van Dusen 12 - Title`, `VDI02`: what stands before the number names the series. */
function beforeNumber(text: string): string {
  const m = text.match(COUNT);
  return m?.index ? enough(plain(text.slice(0, m.index))) : '';
}

function hints(a: Album): string[] {
  const path = a.tracks[0].file.path, dir = dirName(path);
  const names = [a.title, baseName(path).replace(/\.[^.]+$/, ''), baseName(dir)];
  const lead = a.title.match(/^(.+?)\s+[-–—:]\s+\S/)?.[1] ?? '';
  // A folder that holds several releases of its own does not name them, only its name before a number does.
  return [...new Set([beforeNumber(a.artist) || enough(plain(a.artist)), enough(plain(lead)), ...names.map(beforeNumber)])].filter(Boolean);
}

/**
 * Finds out which releases belong to one series, so that they get the same
 * inlay. Sharing one hint is enough: artist, or the name before the episode
 * number in title, file or folder. Releases on their own get their own name.
 */
export function nameSeries(albums: Album[]) {
  const parent = new Map<string, string>();
  const root = (k: string): string => {
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(k, r);
    return r;
  };
  const all = albums.map((a) => {
    const keys = hints(a);
    if (!keys.length) keys.push(`#${a.id}`);
    for (const k of keys) if (!parent.has(k)) parent.set(k, k);
    for (const k of keys) {
      const [x, y] = [root(keys[0]), root(k)].sort(); // the first in the alphabet speaks for all
      parent.set(y, x);
    }
    return keys[0];
  });
  albums.forEach((a, i) => { a.series = root(all[i]); });
}
