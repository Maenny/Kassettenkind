import { embeddedCover } from '../audio/media';
import { cardScan, hintsAtCassette, type CardScan } from './shape';
import type { Album, FileEntry } from './types';

export interface Cover { image: ImageBitmap; scan: CardScan | null }

/**
 * Finds the picture of a cassette. A scan of the real cassette cover wins,
 * then comes the certain match, the picture inside the audio file, and at
 * last a guess. Without a result the cassette lies on the table without case.
 */
export async function loadCover(album: Album): Promise<Cover | null> {
  const own = album.cover && !album.coverIsGuess ? [album.cover, ...album.alternates] : album.alternates;
  // Pictures that call themselves cassette covers are looked at first.
  const files = [...own].sort((a, b) => Number(hintsAtCassette(b.path)) - Number(hintsAtCassette(a.path)));
  const seen = new Map<FileEntry, Cover>();
  let best: Cover | null = null;
  for (const file of files) {
    const cover = await fromFile(file);
    if (!cover) continue;
    seen.set(file, cover);
    if (cover.scan) { best = cover; break; }
  }
  best ??= own.map((f) => seen.get(f)).find(Boolean) ?? null;
  for (const c of seen.values()) if (c !== best) c.image.close();
  if (best) return best;

  const inside = await embeddedCover(album.tracks[0].file).catch(() => null);
  return (inside && (await decode(inside, ''))) || (album.cover ? fromFile(album.cover) : null);
}

async function fromFile(file: FileEntry): Promise<Cover | null> {
  const data = await file.read(0, file.size).catch(() => null);
  return data && decode(new Blob([data as BlobPart]), file.path.slice(file.path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, ''));
}

const LARGEST = 1800; // pixels, enough for a cassette held up close

async function decode(blob: Blob, name: string): Promise<Cover | null> {
  try {
    let image = await createImageBitmap(blob);
    // Huge pictures would only slow down drawing. Shrinking happens in the background.
    const k = LARGEST / Math.max(image.width, image.height);
    if (k < 1) {
      const small = await createImageBitmap(image, { resizeWidth: Math.round(image.width * k), resizeHeight: Math.round(image.height * k), resizeQuality: 'high' });
      image.close();
      image = small;
    }
    return { image, scan: cardScan(image.width, image.height, name) };
  } catch {
    return null;
  }
}
