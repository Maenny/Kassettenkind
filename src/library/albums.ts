import { fold, likeness, LIKELY, pair, parseName, weigher, type Name } from './match';
import { asSeries, displayName, parseEpisode, same, telling, withoutSeries, type Episode } from './naming';
import { baseName, dirName, naturalCompare, parseDisc, parseFileName, parseFolderName } from './names';
import { nameSeries } from './series';
import type { Album, FileEntry, Tags, Track } from './types';

const AUDIO = /\.(mp3|m4a|m4b|aac|flac|ogg|oga|opus|wav)$/i;
const IMAGE = /\.(jpe?g|png|webp)$/i;
const LONG = 25 * 60;

export const isAudio = (path: string) => AUDIO.test(path) && !baseName(path).startsWith('.');
export const isImage = (path: string) => IMAGE.test(path) && !baseName(path).startsWith('.');

type Entry = { file: FileEntry; disc: number };
interface Folder { audio: Entry[]; images: FileEntry[] }
/** Files that belong on one cassette. `stem` is their common name if they share a folder with others. */
interface Release { suffix: string; stem: string; entries: Entry[] }

/** Folders that only hold pictures for the folder above. */
const ART_FOLDER = /^(covers?|artworks?|art|scans?|images?|pictures?|bilder|booklets?)$/i;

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

const withoutExtension = (path: string) => baseName(path).replace(/\.[^.]+$/, '');

/** Groups files into albums. Works on names alone and gets better with tags. */
export function buildAlbums(files: FileEntry[], tags: Map<string, Tags> = new Map()): Album[] {
  const folders = new Map<string, Folder>();
  const folder = (key: string) => {
    let f = folders.get(key);
    if (!f) folders.set(key, (f = { audio: [], images: [] }));
    return f;
  };
  for (const file of files) {
    let dir = dirName(file.path);
    if (isAudio(file.path)) {
      const { key, disc } = albumFolder(dir);
      folder(key).audio.push({ file, disc });
    } else if (isImage(file.path)) {
      if (ART_FOLDER.test(baseName(dir))) dir = dirName(dir);
      folder(albumFolder(dir).key).images.push(file);
    }
  }

  const found: Found[] = [];
  for (const [key, { audio, images }] of folders) {
    if (!audio.length) continue;
    const releases = splitFolder(key, audio, images, tags);
    for (const r of releases) found.push(makeAlbum(key, r, releases.length > 1, tags));
  }
  assignCovers(folders, found);
  nameEpisodes(found);
  for (const f of found) f.album.lines = linesFor(f);
  nameSeries(found.map((f) => f.album));
  const lead = (f: Found) => (f.episode?.number !== undefined && f.episode.series) || f.album.artist;
  const count = (f: Found) => (f.episode?.season ?? 0) * 10000 + (f.episode?.number ?? 0);
  return found.sort((a, b) => naturalCompare(lead(a), lead(b)) || count(a) - count(b) || compareInside(a.album, b.album)).map((f) => f.album);
}

// ---- Which files form a cassette? -------------------------------------------

/** `Teil 1`, `Part 2`, `CD1`, `Kapitel 3`, `(1/4)`: a piece of something larger. */
const PIECE = /[\s_\-.,([]*(?:\b(?:teil|part|pt|cd|disc|disk|seite|side|kapitel|chapter|track|titel)\.?[\s_\-]*(?:\d{1,3}|[a-d])\b|\b\d{1,2}\s*(?:von|of)\s*\d{1,2}\b)[)\]]?/gi;
const EPISODE = /\b(?:folge|episode|ep|fall|vol|volume)\.?[\s_\-#]*(\d{1,4})\b/i;

/** The name without everything that only tells pieces apart. */
function stemOf(path: string): string {
  const name = withoutExtension(path).replace(/_/g, ' ');
  const stem = name.replace(PIECE, ' ').replace(/\s+/g, ' ').replace(/^[\s\-]+|[\s\-]+$/g, '');
  if (stem === name.trim()) return stem;
  // "01 - Title Teil 1", "02 - Title Teil 2": here the leading number counts pieces as well.
  return stem.replace(/^\d{1,2}[\s.\-]+(?=\D)/, '') || name;
}

function groupBy(list: Entry[], keyOf: (e: Entry) => string): Map<string, Entry[]> {
  const groups = new Map<string, Entry[]>();
  for (const e of list) {
    const k = keyOf(e);
    const g = groups.get(k);
    if (g) g.push(e); else groups.set(k, [e]);
  }
  return groups;
}

/**
 * Most folders are one album. Several cassettes are assumed only with evidence:
 * different album tags, different episode numbers, only long recordings, or
 * pictures that fit individual files.
 */
function splitFolder(key: string, audio: Entry[], images: FileEntry[], tags: Map<string, Tags>): Release[] {
  const whole: Release[] = [{ suffix: '', stem: '', entries: audio }];
  if (audio.length === 1 || audio.some((a) => a.disc)) return whole;

  const byStem = (list: Entry[]): Release[] =>
    [...groupBy(list, (e) => fold(stemOf(e.file.path)))].map(([k, entries]) => ({
      suffix: entries.length > 1 ? `set:${k}` : `file:${baseName(entries[0].file.path)}`,
      stem: stemOf(entries[0].file.path),
      entries,
    }));

  const byTag = groupBy(audio, (e) => albumTag(tags.get(e.file.path)));
  const untagged = byTag.get('') ?? [];
  byTag.delete('');
  if (byTag.size > 1 || (key === '' && byTag.size)) {
    const tagged = [...byTag].map(([t, entries]): Release => ({ suffix: `album:${t}`, stem: '', entries }));
    // Untagged files join the album their name resembles most.
    const names = tagged.map((r) => parseName(r.suffix.slice(6)));
    const weight = weigher(names);
    const alone = untagged.filter((e) => {
      const name = parseName(stemOf(e.file.path));
      const scores = names.map((n) => likeness(name, n, weight));
      const best = scores.indexOf(Math.max(...scores));
      if (scores[best] < LIKELY) return true;
      tagged[best].entries.push(e);
      return false;
    });
    return [...tagged, ...byStem(alone)];
  }

  const stems = byStem(audio);
  if (stems.length < 2) return whole;
  if (key === '') return stems;

  const long = audio.every((a) => (tags.get(a.file.path)?.duration ?? 0) >= LONG);
  if (long) return stems;

  const episode = (e: Entry) => baseName(e.file.path).replace(/_/g, ' ').match(EPISODE)?.[1];
  const numbers = groupBy(audio, (e) => (episode(e) ? String(+episode(e)!) : ''));
  if (numbers.size > 1 && !numbers.has('')) {
    return [...numbers].map(([n, entries]) => ({
      suffix: entries.length > 1 ? `episode:${n}` : `file:${baseName(entries[0].file.path)}`,
      stem: stemOf(entries[0].file.path),
      entries,
    }));
  }

  // Pictures named after files. Bare numbers only count with three digits, like 012.jpg:
  // booklet pages are often called 1.jpg, 2.jpg.
  const pictures = images.filter((i) => !isExtra(i)).map((i) => withoutExtension(i.path)).filter((n) => /^\d{3}$/.test(n) || parseName(n).words.length).map(parseName);
  const matches = pair(stems.map((s) => parseName(s.stem)), pictures);
  if (matches.size >= 2 && matches.size >= Math.min(stems.length, pictures.length) * 0.5) return stems;
  return whole;
}

// ---- What is it called? -------------------------------------------------------

interface Found {
  album: Album;
  folder: string;
  /** For finding the cover. */
  name: Name;
  /** The only release in its folder. */
  alone: boolean;
  /** Name of the recording if its files are named after it. Otherwise they are named after tracks and the folder counts. */
  own: string;
  tags: { title?: string; album?: string; artist?: string; track?: number; duration: number };
  /** Set when the release has a number in a series. */
  episode?: Episode;
}

/**
 * Names are what the user has chosen, so they count more than tags. Tags fill
 * in what the names do not say.
 */
function makeAlbum(key: string, { suffix, stem, entries }: Release, shared: boolean, tags: Map<string, Tags>): Found {
  const fromTags = entries.map(({ file }) => tags.get(file.path));
  const names = entries.map(({ file }) => parseFileName(file.path));
  const folderInfo = parseFolderName(baseName(key));

  const tracks: Track[] = entries.map(({ file, disc }, i) => ({
    file,
    title: telling(names[i].title) || telling(fromTags[i]?.title) || names[i].title,
    disc: disc || names[i].disc || fromTags[i]?.disc || 1,
    number: names[i].number || fromTags[i]?.track || 0,
    chapters: fromTags[i]?.chapters,
  }));
  tracks.sort((a, b) => a.disc - b.disc || a.number - b.number || naturalCompare(a.file.path, b.file.path));

  const tagAlbum = mostCommon(fromTags.map((t) => t?.album));
  const tagArtist = mostCommon(fromTags.map((t) => t?.albumArtist)) ?? mostCommon(fromTags.map((t) => t?.artist));
  const album = tagAlbum && (parseDisc(tagAlbum)?.rest || tagAlbum);
  const single = entries.length === 1;
  const tagTitle = single ? telling(fromTags[0]?.title) : undefined;

  const fileName = single ? withoutExtension(entries[0].file.path) : '';
  const whole = single ? parseEpisode(fileName) : {};
  const byFile = !!stem || (single && (key === '' || suffix.startsWith('album:') || !!(whole.series && whole.title && whole.number !== undefined && !whole.weak)));
  const own = byFile && (single ? telling(fileName) : stem) || '';
  const info = own ? parseFileName(`${stem || fileName}.x`) : null;

  const title = info
    ? telling(info.title) || tagTitle || info.title
    : suffix.startsWith('album:') ? album!
      : asSeries(folderInfo.title) || mostCommon(names.map((n) => n.album)) || album || tagTitle || folderInfo.title || names[0].title;
  const artist = info?.artist || (!info && !suffix && folderInfo.artist) || tagArtist || folderInfo.artist
    || (info && shared && asSeries(folderInfo.title)) || mostCommon(names.map((n) => n.artist)) || '';

  // File names of a whole album count tracks, so only single recordings use them.
  const text = own ? `${stem || fileName} ${tagTitle ?? ''}` : shared ? title : `${baseName(key)} ${title}`;
  return {
    album: { id: suffix ? `${key}#${suffix}` : key || '#', title, artist, lines: [], tracks, series: '', cover: null, coverIsGuess: false, alternates: [] },
    folder: key,
    name: parseName(text),
    alone: !shared,
    own,
    tags: { title: tagTitle, album, artist: tagArtist, track: fromTags[0]?.track, duration: single ? fromTags[0]?.duration ?? 0 : 0 },
  };
}

/** Pictures often say of what kind they are. */
const PICTURE_WORD = /[\s_\-–(\[]*\b(?:front ?cover|covers?|front|mc|kassette|cassette|tape|scan|hq|hd)\b[)\]]*/gi;

/** What stands on the cassette itself. */
function linesFor({ album, episode: e }: Found): string[] {
  if (!e) return [album.artist, album.title].filter(Boolean);
  // Without a title the number tells the episodes apart, without a series the whole name does.
  return e.series ? [e.series, e.title ?? displayName({ ...e, series: undefined })] : [album.title];
}

/**
 * Gathers series, number and title of every episode from file name, folder,
 * picture and tags, in this order, and names it `Series - 01 - Title`.
 */
function nameEpisodes(found: Found[]) {
  const sources = found.map((f) => {
    const cover = f.album.cover && !f.album.coverIsGuess ? parseEpisode(withoutExtension(f.album.cover.path).replace(PICTURE_WORD, ' ')) : {};
    return {
      f,
      name: f.own ? parseEpisode(f.own) : f.album.id.includes('#album:') || !f.folder ? {} : parseEpisode(baseName(f.folder)),
      // "Der Turm 2.jpg" is a second picture, "Erdsee 02 - Der Turm.jpg" names an episode.
      cover: cover.title && cover.number !== undefined ? cover : {},
      tags: [f.tags.album, f.tags.title].map((t) => parseEpisode(t ?? '')),
    };
  });

  // A name such as "Blink 182 - Title" is a series only if there are other numbers, or a folder of that name.
  const numbers = new Map<string, Set<number>>();
  for (const { name, cover, tags } of sources) for (const e of [name, cover, ...tags]) {
    if (!e.series || e.number === undefined) continue;
    const k = fold(e.series);
    numbers.set(k, (numbers.get(k) ?? new Set()).add(e.number));
  }
  const above = (f: Found) => (f.own ? f.folder : dirName(f.folder)).split('/').map((d) => asSeries(parseFolderName(d).title));
  const sure = (e: Episode, f: Found) => e.number !== undefined
    && (!e.weak || (!!e.series && ((numbers.get(fold(e.series))?.size ?? 0) > 1 || above(f).some((d) => same(d, e.series)))));

  // Tags of long recordings that share one album count its episodes.
  const together = new Map<string, Found[]>();
  for (const f of found) {
    if (!f.own || f.alone || !f.folder || !f.tags.album || !f.tags.track || f.tags.duration < 15 * 60) continue;
    const k = `${f.folder}\n${fold(f.tags.album)}`;
    together.set(k, [...(together.get(k) ?? []), f]);
  }
  const counted = new Set([...together.values()].filter((l) => l.length > 1 && new Set(l.map((f) => f.tags.track)).size === l.length).flat());

  const leads = new Map<string, number>(); // "01 - Erdsee - Title"
  const leadOf = (e: Episode) => e.title?.match(/^(.+?)\s+[-–—]\s+\S/)?.[1];
  for (const { name } of sources) { const l = leadOf(name); if (l) leads.set(fold(l), (leads.get(fold(l)) ?? 0) + 1); }

  for (const { f, name, cover, tags } of sources) {
    const numbered = [name, cover, ...tags].find((e) => sure(e, f));
    const number = numbered?.number ?? (counted.has(f) ? f.tags.track : undefined);
    if (number === undefined) continue;
    const mine = sure(name, f) ? name : { title: telling(f.own ? f.album.title : parseFolderName(baseName(f.folder)).title) };
    const parent = f.alone && f.own ? undefined : above(f).at(-1);
    const lead = leadOf(mine);
    const series = ('series' in mine ? mine.series : undefined)
      ?? (lead && (same(lead, parent) || (leads.get(fold(lead)) ?? 0) > 1) ? lead : undefined)
      ?? (sure(name, f) || !f.album.artist || !f.own || !parseFileName(`${f.own}.x`).artist ? undefined : f.album.artist)
      ?? cover.series ?? parent
      ?? tags.find((e) => sure(e, f))?.series
      ?? (counted.has(f) ? asSeries(f.tags.album) : undefined)
      ?? lead ?? asSeries(f.tags.artist?.replace(/[\s\d]+$/, ''));
    const title = [mine.title, cover.title, ...tags.map((e) => e.title).reverse()]
      .map((t) => withoutSeries(t, series)).find((t) => t && !same(t, series));
    f.episode = { series, title, number, season: numbered?.season, digits: numbered?.digits };
  }

  const digits = new Map<string, number>();
  const keyOf = (e: Episode) => fold(e.series ?? '');
  for (const { episode: e } of found) if (e) digits.set(keyOf(e), Math.max(2, digits.get(keyOf(e)) ?? 0, e.digits ?? 0, String(e.number).length));
  for (const f of found) {
    const e = f.episode;
    if (!e) continue;
    f.album.title = displayName(e, digits.get(keyOf(e)));
    // The name of the series is not repeated as artist.
    const artist = asSeries(f.tags.artist) ?? '';
    f.album.artist = !artist || fold(f.album.title).includes(fold(artist)) || fold(artist).includes(fold(e.series ?? '-')) ? '' : artist;
  }
}

/** Episodes from one folder follow their file names, because tags often lack the number. */
function compareInside(a: Album, b: Album): number {
  const [x, y] = [a.tracks[0].file.path, b.tracks[0].file.path];
  const episodes = a.id.includes('#') && b.id.includes('#') && dirName(x) === dirName(y);
  return episodes ? naturalCompare(x, y) : naturalCompare(a.title, b.title);
}

// ---- Which picture belongs to it? ----------------------------------------------

const GENERIC = /^(?:cover|folder|front|frontcover|front cover|albumart.*|album|artwork|image|bild)[\s\-_]*\d{0,2}$/i;
const EXTRA = /(?:^|[^a-z])(?:back|rueckseite|rückseite|inlay|booklet|inside|innen|label|tray|cd\s*\d*|disc\s*\d*)(?:[^a-z]|$)/i;
const isGeneric = (f: FileEntry) => GENERIC.test(withoutExtension(f.path));
const isExtra = (f: FileEntry) => EXTRA.test(withoutExtension(f.path));

function assignCovers(folders: Map<string, Folder>, found: Found[]) {
  const inFolder = new Map<string, Found[]>();
  for (const f of found) inFolder.set(f.folder, [...(inFolder.get(f.folder) ?? []), f]);
  const left = new Map<string, FileEntry[]>();

  for (const [key, folder] of folders) {
    const albums = inFolder.get(key) ?? [];
    let { images } = folder;
    if (!images.length) continue;
    if (albums.length === 1) {
      const [a] = albums;
      const ranked = rankForOne(images, a.name);
      a.album.cover = ranked[0];
      a.album.alternates = ranked.slice(1).filter((i) => !isExtra(i)).slice(0, 5);
      left.set(key, []);
      continue;
    }
    const forAll = seriesPictures(albums, images, key);
    images = images.filter((i) => !forAll.has(i));
    const named = images.filter((i) => !isGeneric(i) && !isExtra(i));
    left.set(key, match(albums, named));
    for (const [picture, episodes] of forAll) {
      for (const a of episodes) if (!a.album.cover) Object.assign(a.album, { cover: picture, coverIsGuess: true });
    }
    // One cassette and one picture remain: they most likely belong together.
    const open = albums.filter((a) => !a.album.cover);
    const rest = left.get(key)!;
    if (albums.length > 1 && open.length === 1 && rest.length === 1) {
      open[0].album.cover = rest[0];
      open[0].album.coverIsGuess = true;
      left.set(key, []);
    }
    // A general picture of the folder is better than nothing, but worse than one inside the file.
    const general = images.filter(isGeneric).sort((a, b) => naturalCompare(a.path, b.path))[0];
    for (const a of albums) if (!a.album.cover && general) Object.assign(a.album, { cover: general, coverIsGuess: true });
  }

  // Pictures collected in a folder above, for example Series/covers/012.jpg.
  for (const [key, images] of [...left].sort((a, b) => b[0].length - a[0].length)) {
    if (!images.length) continue;
    const below = found.filter((f) => (!f.album.cover || f.album.coverIsGuess) && f.folder !== key && (key === '' || f.folder.startsWith(`${key}/`)));
    if (!below.length) continue;
    const forAll = seriesPictures(below, images, key);
    match(below, images.filter((i) => !forAll.has(i)));
    for (const [picture, episodes] of forAll) {
      for (const a of episodes) if (!a.album.cover) Object.assign(a.album, { cover: picture, coverIsGuess: true });
    }
  }

  // Series/cover.jpg above Series/01 - Title/: only directly above, and not in folders for everything.
  for (const f of found) {
    const above = dirName(f.folder);
    if (f.album.cover || !above || !asSeries(baseName(above))) continue;
    const general = folders.get(above)?.images.find(isGeneric);
    if (general && parseEpisode(baseName(f.folder)).number !== undefined) Object.assign(f.album, { cover: general, coverIsGuess: true });
  }
}

/**
 * `Erdsee.jpg` beside `Erdsee - 01 - …`, `Erdsee - 02 - …` belongs to all of
 * them: its name is found in several releases and says nothing about one alone.
 */
function seriesPictures(albums: Found[], images: FileEntry[], key: string): Map<FileEntry, Found[]> {
  const folderName = fold(parseFolderName(baseName(key)).title);
  const result = new Map<FileEntry, Found[]>();
  for (const i of images) {
    if (isGeneric(i) || isExtra(i)) continue;
    const { words, number } = parseName(withoutExtension(i.path));
    if (!words.length || number !== undefined) continue;
    if (albums.some((a) => a.name.number === undefined && a.name.words.join() === words.join())) continue; // a release of exactly this name
    const named = albums.filter((a) => words.every((w, n) => a.name.words[n] === w));
    // Episodes may leave out the name of the series when their folder has it.
    const episodes = named.length > 1 ? named : fold(parseName(folderName).words.join(' ')) === words.join(' ') ? albums : [];
    if (episodes.length > 1) result.set(i, episodes);
  }
  return result;
}

/** Gives every album its most likely picture and returns the pictures nobody took. */
function match(albums: Found[], images: FileEntry[]): FileEntry[] {
  const pairs = pair(albums.map((a) => a.name), images.map((i) => parseName(withoutExtension(i.path))));
  for (const [i, j] of pairs) Object.assign(albums[i].album, { cover: images[j], coverIsGuess: false });
  const taken = new Set(pairs.values());
  // A second picture of the same episode, for example "Folge 1 MC.jpg" beside "Folge 1.jpg".
  const names = images.map((i) => parseName(withoutExtension(i.path)));
  const weight = weigher([...albums.map((a) => a.name), ...names]);
  names.forEach((n, j) => {
    if (taken.has(j)) return;
    const scores = albums.map((a) => likeness(a.name, n, weight));
    const best = scores.indexOf(Math.max(...scores));
    if (scores[best] < LIKELY || !pairs.has(best)) return;
    albums[best].album.alternates.push(images[j]);
    taken.add(j);
  });
  return images.filter((_, j) => !taken.has(j));
}

function rankForOne(images: FileEntry[], name: Name): FileEntry[] {
  const weight = weigher([name]);
  const score = (f: FileEntry) =>
    (isGeneric(f) ? 2 : 0) + (/front|cover/i.test(baseName(f.path)) ? 1 : 0) - (isExtra(f) ? 4 : 0)
    + likeness(name, parseName(withoutExtension(f.path)), weight);
  return [...images].sort((a, b) => score(b) - score(a) || naturalCompare(a.path, b.path));
}
