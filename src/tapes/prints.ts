import type { Album } from '../library/types';
import { VERSION } from '../version';
import type { LabelColors } from './art';

/**
 * Keeps what was worked out for a cassette: the printed inlay in the size used
 * on the table and the inks for its label. Finding, unpacking and shrinking
 * the original covers takes far longer than reading this again. Everything is
 * only a copy; if it is missing or out of date it is simply made anew.
 */
export interface Print { image: ImageBitmap; inks: LabelColors }
/** `cover: false` means the album has none, so nobody needs to look for it again. */
interface Kept { sign: string; cover: boolean; data?: ArrayBuffer; type?: string; inks?: LabelColors }

let database: Promise<IDBDatabase | null> | null = null;

const open = () => (database ??= new Promise((resolve) => {
  try {
    const request = indexedDB.open('kassettenkind-prints', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('prints');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  } catch { resolve(null); } // private windows may forbid it
}));

async function ask<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const request = run(db.transaction('prints', mode).objectStore('prints'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

/** Changes with everything that can be seen on the inlay, and with every version of the program. */
export function signature(a: Album): string {
  const file = (f: { path: string; size: number } | null) => f && [f.path, f.size];
  return JSON.stringify([VERSION, a.title, a.artist, a.series, a.coverIsGuess, file(a.cover), a.alternates.map(file), file(a.tracks[0].file), a.tracks.map((t) => t.title)]);
}

/** The kept print, `null` if the album has no cover, `undefined` if nothing is known yet. */
export async function keptPrint(album: Album): Promise<Print | null | undefined> {
  const kept = (await ask('readonly', (s) => s.get(album.id))) as Kept | null | undefined;
  if (kept?.sign !== signature(album)) return undefined;
  if (!kept.cover) return null;
  try {
    return { image: await createImageBitmap(new Blob([kept.data!], { type: kept.type })), inks: kept.inks! };
  } catch { return undefined; }
}

/** Only the inks, for the label inside the player. */
export async function keptInks(album: Album): Promise<LabelColors | null | undefined> {
  const kept = (await ask('readonly', (s) => s.get(album.id))) as Kept | null | undefined;
  return kept?.sign === signature(album) ? kept.inks ?? null : undefined;
}

export async function keepPrint(album: Album, print: { canvas: HTMLCanvasElement; inks: LabelColors } | null) {
  const sign = signature(album);
  let kept: Kept = { sign, cover: false };
  if (print) {
    const blob = await new Promise<Blob | null>((r) => print.canvas.toBlob(r, 'image/webp', 0.92));
    if (!blob) return;
    kept = { sign, cover: true, data: await blob.arrayBuffer(), type: blob.type, inks: print.inks };
  } else if (album.cover || album.alternates.length) return; // there is a picture, it could only not be read just now
  await ask('readwrite', (s) => s.put(kept, album.id));
}

/** Forgets cassettes that are no longer in the library. */
export async function tidyPrints(albums: Album[]) {
  const here = new Set(albums.map((a) => a.id));
  for (const key of (await ask('readonly', (s) => s.getAllKeys())) ?? []) {
    if (!here.has(String(key))) await ask('readwrite', (s) => s.delete(key));
  }
}
