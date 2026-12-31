import { examine } from '../audio/media';
import { store } from '../settings';
import { buildAlbums, isAudio } from './albums';
import { naturalCompare } from './names';
import type { Album, FileEntry, Problem, Tags } from './types';

/** Changes when more is read from the files than before, so that everything is read once more. */
const KEPT = 'tags3';
try { localStorage.removeItem('kk:tags2'); } catch { /* nothing is remembered then */ }

/** What is known about a file: its size, its tags and why it cannot be played. */
type Known = [size: number, tags: Tags, bad?: string];

/** Files that cannot be played are left out. */
function build(files: FileEntry[], known: Map<string, Known>): Album[] {
  return buildAlbums(files.filter((f) => !known.get(f.path)?.[2]), new Map([...known].map(([path, [, tags]]) => [path, tags])));
}

const lastTime = (files: FileEntry[]) => {
  const kept = store.get<Record<string, Known>>(KEPT, {});
  return new Map(files.flatMap((f) => (Object.hasOwn(kept, f.path) && kept[f.path][0] === f.size ? [[f.path, kept[f.path]] as const] : [])));
};

const problems = (known: Map<string, Known>): Problem[] => [...known].flatMap(([path, [, , reason]]) => (reason ? [{ path, reason }] : [])).sort((a, b) => naturalCompare(a.path, b.path));

/** The albums as they were last time, without opening a single file. */
export function recall(files: FileEntry[]): { albums: Album[]; problems: Problem[] } {
  const known = lastTime(files);
  return { albums: build(files, known), problems: problems(known) };
}

/**
 * Turns files into albums: at once from the names, then better and better
 * while the tags are being read. Tags are kept, so the next start is fast.
 * `whole` waits for the complete result: half known, a folder may look like one
 * album, and cassettes that already lie on the table would vanish for a moment.
 * It also gives files another try that could not be played.
 */
export async function collect(files: FileEntry[], onUpdate: (albums: Album[], done: boolean, problems: Problem[]) => void, cancelled: () => boolean, whole = false) {
  const audio = files.filter((f) => isAudio(f.path));
  const known = lastTime(audio);
  const passing = new Set<string>();
  const missing = audio.filter((f) => !known.has(f.path) || (whole && known.get(f.path)![2]));
  const tell = (done: boolean) => onUpdate(build(files, known), done, problems(known));
  if (!whole || !missing.length) tell(!missing.length);
  if (!missing.length) return;

  let last = performance.now(), next = 0;
  const worker = async () => {
    while (next < missing.length && !cancelled()) {
      const f = missing[next++];
      const { tags, bad, passing: again } = await examine(f).catch(() => ({ tags: {}, bad: undefined, passing: true }));
      known.set(f.path, bad ? [f.size, tags, bad] : [f.size, tags]);
      if (again) passing.add(f.path);
      if (!whole && performance.now() - last > 1500) { last = performance.now(); tell(false); }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (cancelled()) return;
  store.set(KEPT, Object.fromEntries([...known].filter(([path]) => !passing.has(path))));
  tell(true);
}
