import type { Chapter, FileEntry } from '../library/types';

type Raw = Record<string, unknown> | undefined;

/**
 * Chapter marks inside an audio file. There are four habits: CHAP frames in MP3
 * files, a list (`chpl`) or a hidden text track in M4A and M4B files, and
 * CHAPTER001 comments in Ogg, Opus and FLAC files. Fewer than two are none.
 */
export async function readChapters(file: FileEntry, raw: Raw): Promise<Chapter[]> {
  let found: Chapter[] = [];
  if (/\.(mp3|aac)$/i.test(file.path)) found = fromFrames(raw?.CHAP);
  else if (/\.(m4a|m4b)$/i.test(file.path)) {
    // The text track is Apple's own way and has full titles, the list cuts them at 255 bytes.
    found = await fromTextTrack(file).catch(() => []);
    if (found.length < 2) found = fromList(raw?.chpl);
  } else found = fromComments(raw);
  return tidy(found);
}

function tidy(list: Chapter[]): Chapter[] {
  const sorted = list.filter((c) => Number.isFinite(c.start) && c.start >= 0).sort((a, b) => a.start - b.start);
  const own = sorted.filter((c, i) => !i || c.start - sorted[i - 1].start > 0.5);
  if (own.length < 2) return [];
  return own.map((c, i) => ({ start: i ? c.start : 0, title: c.title.replace(/\0/g, '').trim() || `Chapter ${i + 1}` }));
}

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const latin = new TextDecoder('latin1'), utf8 = new TextDecoder();

// ---- MP3 ----------------------------------------------------------------------

/** Text of an ID3 frame: the first byte names the encoding. */
function frameText(b: Uint8Array): string {
  const [kind, text] = [b[0], b.subarray(1)];
  if (kind === 1) return new TextDecoder(text[0] === 0xfe ? 'utf-16be' : 'utf-16le').decode(text);
  if (kind === 2) return new TextDecoder('utf-16be').decode(text);
  return (kind === 3 ? utf8 : latin).decode(text);
}

function fromFrames(frames: unknown): Chapter[] {
  const list = frames instanceof Uint8Array ? [frames] : Array.isArray(frames) ? (frames as Uint8Array[]) : [];
  return list.flatMap((b) => {
    const end = b.indexOf(0); // name of the chapter, not meant for people
    if (end < 0 || b.length < end + 17) return [];
    const v = view(b);
    let at = end + 17, title = '';
    while (at + 10 <= b.length && !title) {
      const id = latin.decode(b.subarray(at, at + 4));
      // ID3 2.4 stores sizes with 7 bits per byte. For titles below 128 bytes both are the same.
      const plain = v.getUint32(at + 4), packed = b.subarray(at + 4, at + 8).reduce((n, x) => n * 128 + (x & 127), 0);
      const size = at + 10 + plain <= b.length ? plain : packed;
      if (!size) break;
      if (id === 'TIT2') title = frameText(b.subarray(at + 10, at + 10 + size));
      at += 10 + size;
    }
    return [{ start: v.getUint32(end + 1) / 1000, title }];
  });
}

// ---- Ogg, Opus, FLAC --------------------------------------------------------------

function fromComments(raw: Raw): Chapter[] {
  const text = new Map(Object.entries(raw ?? {}).map(([k, v]) => [k.toUpperCase(), Array.isArray(v) ? v[0] : v]));
  return [...text].flatMap(([key, value]) => {
    const n = key.match(/^CHAPTER(\d+)$/)?.[1], t = typeof value === 'string' && value.match(/^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/);
    return n && t ? [{ start: +(t[1] ?? 0) * 3600 + +t[2] * 60 + +t[3], title: String(text.get(`CHAPTER${n}NAME`) ?? '') }] : [];
  });
}

// ---- M4A, M4B ---------------------------------------------------------------------

/** Nero's list: times in units of 100 nanoseconds. */
function fromList(data: unknown): Chapter[] {
  if (!(data instanceof Uint8Array) || data.length < 9) return [];
  const v = view(data), list: Chapter[] = [];
  let at = data[0] ? 9 : 5; // version 1 has four more bytes before the number
  const count = data[at - 1];
  for (let i = 0; i < count && at + 9 <= data.length; i++) {
    const size = data[at + 8];
    list.push({ start: Number(v.getBigUint64(at)) / 1e7, title: utf8.decode(data.subarray(at + 9, at + 9 + size)) });
    at += 9 + size;
  }
  return list;
}

interface Box { type: string; body: Uint8Array }

function boxes(b: Uint8Array): Box[] {
  const v = view(b), list: Box[] = [];
  for (let at = 0; at + 8 <= b.length;) {
    let size = v.getUint32(at), head = 8;
    if (size === 1 && at + 16 <= b.length) { size = Number(v.getBigUint64(at + 8)); head = 16; }
    if (size === 0) size = b.length - at;
    if (size < head) break;
    list.push({ type: latin.decode(b.subarray(at + 4, at + 8)), body: b.subarray(at + head, at + size) });
    at += size;
  }
  return list;
}

const inside = (b: Uint8Array | undefined, ...path: string[]) =>
  path.reduce<Uint8Array | undefined>((x, type) => x && boxes(x).find((y) => y.type === type)?.body, b);

const LARGEST = 64 * 1024 * 1024;

/** The index of the file stands at its beginning or its end. */
async function movie(file: FileEntry): Promise<Uint8Array | null> {
  for (let at = 0; at + 8 < file.size;) {
    const head = await file.read(at, Math.min(at + 16, file.size));
    const v = view(head);
    let size = v.getUint32(0), start = 8;
    if (size === 1) { size = Number(v.getBigUint64(8)); start = 16; }
    if (size === 0) size = file.size - at;
    if (size < start) return null;
    if (latin.decode(head.subarray(4, 8)) === 'moov') return size > LARGEST ? null : file.read(at + start, at + size);
    at += size;
  }
  return null;
}

/** Numbers of a table box: version and flags, count, then rows. */
function table(b: Uint8Array | undefined, columns: number, before = 4): number[][] {
  if (!b || b.length < before + 4) return [];
  const v = view(b), n = Math.min(v.getUint32(before), Math.floor((b.length - before - 4) / (columns * 4)));
  return Array.from({ length: n }, (_, i) => Array.from({ length: columns }, (_, k) => v.getUint32(before + 4 + (i * columns + k) * 4)));
}

/** Apple's way: the sound track points to a text track that has one text per chapter. */
async function fromTextTrack(file: FileEntry): Promise<Chapter[]> {
  const moov = await movie(file);
  if (!moov) return [];
  const tracks = boxes(moov).filter((b) => b.type === 'trak').map((b) => b.body);
  const idOf = (t: Uint8Array) => { const h = inside(t, 'tkhd'); return h ? view(h).getUint32(h[0] ? 20 : 12) : -1; };
  const wanted = tracks.map((t) => inside(t, 'tref', 'chap')).find((c) => c && c.length >= 4);
  if (!wanted) return [];
  const ids = Array.from({ length: wanted.length >> 2 }, (_, i) => view(wanted).getUint32(i * 4));
  // There may be a second one with a picture for every chapter.
  const track = tracks.find((t) => {
    const kind = inside(t, 'mdia', 'hdlr');
    return ids.includes(idOf(t)) && kind && ['text', 'sbtl'].includes(latin.decode(kind.subarray(8, 12)));
  });
  const head = inside(track, 'mdia', 'mdhd'), stbl = inside(track, 'mdia', 'minf', 'stbl');
  if (!head || !stbl) return [];
  const scale = view(head).getUint32(head[0] ? 20 : 12);

  const lengths = table(inside(stbl, 'stts'), 2).flatMap(([n, d]) => Array<number>(Math.min(n, 5000)).fill(d));
  const stsz = inside(stbl, 'stsz');
  if (!stsz || !scale) return [];
  const same = view(stsz).getUint32(4);
  const sizes = same ? Array<number>(Math.min(view(stsz).getUint32(8), 5000)).fill(same) : table(stsz, 1, 8).map(([n]) => n);
  const wide = inside(stbl, 'co64');
  const chunks = wide ? table(wide, 2).map(([hi, lo]) => hi * 2 ** 32 + lo) : table(inside(stbl, 'stco'), 1).map(([n]) => n);
  const runs = table(inside(stbl, 'stsc'), 3);

  const places: number[] = [];
  chunks.forEach((start, c) => {
    const per = runs.findLast(([first]) => first <= c + 1)?.[1] ?? 1;
    for (let i = 0, at = start; i < per && places.length < sizes.length; i++) { places.push(at); at += sizes[places.length - 1]; }
  });

  const list: Chapter[] = [];
  let time = 0;
  for (let i = 0; i < places.length && i < 2000; i++) {
    const data = await file.read(places[i], places[i] + sizes[i]);
    const text = data.length < 2 ? new Uint8Array() : data.subarray(2, 2 + view(data).getUint16(0));
    const utf16 = (text[0] === 0xfe && text[1] === 0xff) || (text[0] === 0xff && text[1] === 0xfe);
    list.push({ start: time / scale, title: utf16 ? new TextDecoder(text[0] === 0xfe ? 'utf-16be' : 'utf-16le').decode(text) : utf8.decode(text) });
    time += lengths[i] ?? 0;
  }
  return list;
}
