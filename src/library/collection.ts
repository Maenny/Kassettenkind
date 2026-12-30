import { readTags } from '../audio/media';
import { store } from '../settings';
import { buildAlbums, isAudio } from './albums';
import type { Album, FileEntry, Tags } from './types';

/** Changes when more is read from the files than before, so that everything is read once more. */
const KEPT = 'tags2';

/** The albums as they were last time, without opening a single file. */
export function recall(files: FileEntry[]): Album[] {
  const known = store.get<Record<string, [number, Tags]>>(KEPT, {});
  return buildAlbums(files, new Map(files.flatMap((f) => (known[f.path]?.[0] === f.size ? [[f.path, known[f.path][1]] as const] : []))));
}

/**
 * Turns files into albums: at once from the names, then better and better
 * while the tags are being read. Tags are kept, so the next start is fast.
 * `whole` waits for the complete result: half known, a folder may look like one
 * album, and cassettes that already lie on the table would vanish for a moment.
 */
export async function collect(files: FileEntry[], onUpdate: (albums: Album[], done: boolean) => void, cancelled: () => boolean, whole = false) {
  const audio = files.filter((f) => isAudio(f.path));
  const known = store.get<Record<string, [number, Tags]>>(KEPT, {});
  const tags = new Map<string, Tags>();
  const missing = audio.filter((f) => {
    const k = known[f.path];
    if (k?.[0] !== f.size) return true;
    tags.set(f.path, k[1]);
    return false;
  });
  if (!whole || !missing.length) onUpdate(buildAlbums(files, tags), !missing.length);
  if (!missing.length) return;

  let last = performance.now(), next = 0;
  const worker = async () => {
    while (next < missing.length && !cancelled()) {
      const f = missing[next++];
      // An empty entry marks files without readable tags, their names are used.
      tags.set(f.path, await readTags(f).catch(() => ({})));
      if (!whole && performance.now() - last > 1500) { last = performance.now(); onUpdate(buildAlbums(files, tags), false); }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (cancelled()) return;
  store.set(KEPT, Object.fromEntries(audio.map((f) => [f.path, [f.size, tags.get(f.path) ?? {}]])));
  onUpdate(buildAlbums(files, tags), true);
}
