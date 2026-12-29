import { baseName, dirName, naturalCompare, parseDisc, parseFileName, parseFolderName, type NameInfo } from './names';
import type { Album, FileEntry, Tags, Track } from './types';

const AUDIO = /\.(mp3|m4a|m4b|aac|flac|ogg|oga|opus|wav)$/i;
const IMAGE = /\.(jpe?g|png|webp)$/i;
const LONG = 25 * 60;

export const isAudio = (path: string) => AUDIO.test(path) && !baseName(path).startsWith('.');
export const isImage = (path: string) => IMAGE.test(path) && !baseName(path).startsWith('.');

/** Folder that forms the album, with `CD1`, `Disc 2` and the like merged into one. */
function albumFolder(dir: string): { key: string; disc: number } {
  const d = parseDisc(baseName(dir));
  if (!d) return { key: dir, disc: 0 };
  const parent = dirName(dir);
  return { key: d.rest ? (parent ? `${parent}/${d.rest}` : d.rest) : parent, disc: d.disc };
}

const albumTag = (t?: Tags) => (t?.album ? (parseDisc(t.album)?.rest || t.album).trim().toLowerCase() : '');

function mostCommon(values: (string | undefined)[]): string | undefined {
  const count = new Map<string, number>();
  for (const v of values) if (v) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function pickCover(images: FileEntry[]): FileEntry | null {
  const rank = (f: FileEntry) => {
    const n = baseName(f.path).toLowerCase();
    const i = ['cover', 'folder', 'front'].findIndex((w) => n.startsWith(w));
    if (i >= 0) return i;
    if (/front|cover/.test(n)) return 3;
    return /back|inlay|booklet|cd|disc/.test(n) ? 5 : 4;
  };
  return [...images].sort((a, b) => rank(a) - rank(b) || naturalCompare(a.path, b.path))[0] ?? null;
}

/** Groups files into albums. Works on names alone and gets better with tags. */
export function buildAlbums(files: FileEntry[], tags: Map<string, Tags> = new Map()): Album[] {
  const folders = new Map<string, { audio: { file: FileEntry; disc: number }[]; images: FileEntry[] }>();
  const folder = (key: string) => {
    let f = folders.get(key);
    if (!f) folders.set(key, (f = { audio: [], images: [] }));
    return f;
  };
  for (const file of files) {
    const { key, disc } = albumFolder(dirName(file.path));
    if (isAudio(file.path)) folder(key).audio.push({ file, disc });
    else if (isImage(file.path)) folder(key).images.push(file);
  }

  const albums: Album[] = [];
  for (const [key, { audio, images }] of folders) {
    if (!audio.length) continue;
    for (const [suffix, group] of splitFolder(key, audio, tags)) {
      const single = suffix.startsWith('file:');
      const fromTags = group.map(({ file }) => tags.get(file.path));
      const names = group.map(({ file }) => parseFileName(file.path));
      const folderInfo = parseFolderName(baseName(key));

      const tracks: Track[] = group.map(({ file, disc }, i) => ({
        file,
        title: fromTags[i]?.title || names[i].title,
        disc: disc || fromTags[i]?.disc || names[i].disc || 1,
        number: fromTags[i]?.track || names[i].number || 0,
      }));
      tracks.sort((a, b) => a.disc - b.disc || a.number - b.number || naturalCompare(a.file.path, b.file.path));

      const tagAlbum = mostCommon(fromTags.map((t) => t?.album));
      const tagArtist = mostCommon(fromTags.map((t) => t?.albumArtist)) ?? mostCommon(fromTags.map((t) => t?.artist));
      albums.push({
        id: suffix ? `${key}#${suffix}` : key || '#',
        title: single
          ? fromTags[0]?.title || numberedTitle(names[0])
          : (tagAlbum && (parseDisc(tagAlbum)?.rest || tagAlbum)) || mostCommon(names.map((n) => n.album)) || folderInfo.title || 'Loose tracks',
        artist: tagArtist || (single && names[0].artist) || folderInfo.artist || mostCommon(names.map((n) => n.artist)) || '',
        tracks,
        cover: pickCover(images),
      });
    }
  }
  return albums.sort((a, b) => naturalCompare(a.artist, b.artist) || compareInside(a, b));
}

/** Keeps the episode number visible when a single file becomes a cassette. */
const numberedTitle = (n: NameInfo) =>
  (n.number === undefined || /\d/.test(n.title) ? n.title : `${String(n.number).padStart(2, '0')} - ${n.title}`);

/** Episodes from one folder follow their file names, because tags often lack the number. */
function compareInside(a: Album, b: Album): number {
  const [x, y] = [a.tracks[0].file.path, b.tracks[0].file.path];
  const episodes = a.id.includes('#file:') && b.id.includes('#file:') && dirName(x) === dirName(y);
  return episodes ? naturalCompare(x, y) : naturalCompare(a.title, b.title);
}

type Entry = { file: FileEntry; disc: number };

/** One folder is one album, except for collections of long episodes and mixed download folders. */
function splitFolder(key: string, audio: Entry[], tags: Map<string, Tags>): [string, Entry[]][] {
  const hasDiscs = audio.some((a) => a.disc);
  if (audio.length === 1 || hasDiscs) return [['', audio]];

  const each = (list: Entry[]): [string, Entry[]][] => list.map((a) => [`file:${baseName(a.file.path)}`, [a]]);
  const lengths = audio.map((a) => tags.get(a.file.path)?.duration);
  if (lengths.every((d) => d !== undefined && d >= LONG)) return each(audio);

  const byTag = new Map<string, Entry[]>();
  for (const a of audio) {
    const t = albumTag(tags.get(a.file.path));
    byTag.set(t, [...(byTag.get(t) ?? []), a]);
  }
  const loose = byTag.get('') ?? [];
  if (byTag.size > 1 || key === '') {
    byTag.delete('');
    // Untagged files beside one tagged album most likely belong to it.
    if (key !== '' && byTag.size === 1) return [['', audio]];
    return [...[...byTag].map(([t, list]): [string, Entry[]] => [`album:${t}`, list]), ...each(loose)];
  }
  return [['', audio]];
}
