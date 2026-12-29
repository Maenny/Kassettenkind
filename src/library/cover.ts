import { embeddedCover } from '../audio/media';
import type { Album } from './types';

/** Finds the picture of a cassette: a certain match first, then the one inside the file, then a guess. */
export async function coverBlob(album: Album): Promise<Blob | null> {
  const { cover } = album;
  const fromFile = async () => (cover ? new Blob([(await cover.read(0, cover.size)) as BlobPart]) : null);
  if (cover && !album.coverIsGuess) {
    const blob = await fromFile().catch(() => null);
    if (blob && (await decodes(blob))) return blob;
  }
  const inside = await embeddedCover(album.tracks[0].file).catch(() => null);
  if (inside && (await decodes(inside))) return inside;
  const guess = album.coverIsGuess ? await fromFile().catch(() => null) : null;
  return guess && (await decodes(guess)) ? guess : null;
}

async function decodes(blob: Blob) {
  try {
    (await createImageBitmap(blob, { resizeWidth: 8, resizeHeight: 8 })).close();
    return true;
  } catch {
    return false;
  }
}
