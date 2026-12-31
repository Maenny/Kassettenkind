import inlay1 from './inlays/1.webp';
import inlay2 from './inlays/2.webp';
import inlay3 from './inlays/3.webp';
import inlay4 from './inlays/4.webp';
import inlay5 from './inlays/5.webp';
import { HAND_FONT, LOGO_FONT, handwritten } from '../fonts';
import type { Cover } from '../library/cover';
import type { Rect } from '../library/shape';
import { contents, type Album } from '../library/types';
import { CARD, LABEL, type ShellStyle } from '../scene/cassette';

export type Rgb = [number, number, number];

/** Everything printed or written on cassettes and their cases. Sizes in centimetres. */

const css = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;
const light = ([r, g, b]: Rgb) => (r * 0.3 + g * 0.59 + b * 0.11) / 255;

/** The same album always gets the same look. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Most cassettes are black, one in five is see-through. */
const BLACK: ShellStyle[] = [
  { shell: 0x1c1d20, relief: 'grid', pill: true }, { shell: 0x232326, relief: 'grain', pill: true },
  { shell: 0x25272b, relief: 'grid', pill: true }, { shell: 0x18191b, relief: 'grain', pill: true },
];
const CLEAR: ShellStyle[] = [
  { shell: 0x7f888c, relief: 'frost', clear: true, pill: true }, { shell: 0xa9b1b3, relief: 'frost', clear: true, pill: false },
  { shell: 0x54595d, relief: 'frost', clear: true, pill: false },
];
export function styleOf(album: { id: string }): ShellStyle {
  const h = hash(`${album.id}/shell`);
  const list = h % 5 ? BLACK : CLEAR;
  return list[(h >>> 8) % list.length];
}

/** Printing inks of a paper label. */
export interface LabelColors { main: Rgb; second: Rgb; accent: Rgb }
const PAPER: Rgb = [240, 228, 200], INK: Rgb = [30, 28, 34];
/** For cassettes without a cover. */
const INKS: LabelColors[] = [
  { main: [206, 62, 42], second: [140, 42, 32], accent: [232, 146, 44] },
  { main: [44, 84, 98], second: [92, 146, 158], accent: [214, 104, 52] },
  { main: [236, 154, 34], second: [82, 142, 160], accent: [196, 62, 40] },
  { main: [200, 50, 40], second: [222, 122, 38], accent: [58, 40, 44] },
  { main: [84, 156, 130], second: [204, 72, 44], accent: [234, 168, 52] },
];

function canvas(w: number, h: number, px: number) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * px);
  c.height = Math.round(h * px);
  const ctx = c.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.imageSmoothingQuality = 'high';
  return { c, ctx, w: c.width, h: c.height };
}

function fit(ctx: CanvasRenderingContext2D, text: string, font: string, size: number, max: number, x: number, y: number) {
  const bold = font.startsWith('bold '), family = bold ? font.slice(5) : font;
  const at = (px: number) => `${bold ? 'bold ' : ''}${px}px ${family}`;
  ctx.font = at(size);
  const k = Math.min(1, max / Math.max(1, ctx.measureText(text).width));
  ctx.font = at(size * k);
  ctx.fillText(text, x, y);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) { out.push(line); line = word; } else line = next;
  }
  out.push(line);
  if (out.length > lines) { out.length = lines; out[lines - 1] += ' …'; }
  return out;
}

const strength = (p: Rgb) => (Math.max(...p) - Math.min(...p)) / 255;
const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 441;
const average = (list: Rgb[]) => [0, 1, 2].map((k) => list.reduce((s, p) => s + p[k], 0) / list.length) as Rgb;

/** A small copy of the picture, and its colours grouped by likeness. */
function sample(image: ImageBitmap, n = 24) {
  const { ctx } = canvas(1, 1, n);
  ctx.drawImage(image, 0, 0, n, n);
  const d = ctx.getImageData(0, 0, n, n).data;
  const at = (x: number, y: number): Rgb => [d[(y * n + x) * 4], d[(y * n + x) * 4 + 1], d[(y * n + x) * 4 + 2]];
  const groups = new Map<number, Rgb[]>();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = at(x, y);
    const key = (p[0] >> 6) * 16 + (p[1] >> 6) * 4 + (p[2] >> 6);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return { n, at, main: [...groups.values()].map((g) => ({ color: average(g), share: g.length / (n * n) })) };
}

/** Three colours of the cover, toned down a little as if printed on paper long ago. */
export function labelColors(image: ImageBitmap): LabelColors {
  const { main } = sample(image);
  const taken: Rgb[] = [];
  for (const [vivid, apart] of [[0.3, 0], [0.45, 0.2], [0.7, 0.16]]) {
    let best = { score: 0.02, color: null as Rgb | null };
    for (const m of main) {
      if (taken.some((t) => distance(t, m.color) < apart)) continue;
      const score = Math.sqrt(m.share) * (0.3 + strength(m.color) * (1 + vivid));
      if (score > best.score) best = { score, color: m.color };
    }
    // A picture with few colours gets lighter and darker tones of its own.
    const first = taken[0] ?? ([90, 88, 92] as Rgb);
    taken.push(best.color ?? (light(taken[taken.length - 1] ?? first) > 0.4 ? mix(first, INK, 0.45) : mix(first, PAPER, 0.5)));
  }
  const print = (p: Rgb): Rgb => {
    const l = light(p);
    const lifted = l < 0.17 ? mix(p, PAPER, 0.17 - l) : l > 0.78 ? mix(p, INK, l - 0.72) : p;
    const grey = light(lifted) * 255;
    return mix(mix(lifted, [grey, grey, grey], 0.16 + strength(p) * 0.1), PAPER, 0.1);
  };
  return { main: print(taken[0]), second: print(taken[1]), accent: print(taken[2]) };
}

function cover(ctx: CanvasRenderingContext2D, image: ImageBitmap, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / image.width, h / image.height);
  const sw = w / k, sh = h / k;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
}

/** Fills the area with a piece of the picture. Small differences in shape are stretched, larger ones cropped. */
function place(ctx: CanvasRenderingContext2D, image: ImageBitmap, from: Rect, w: number, h: number) {
  const k = (from.w / from.h) / (w / h);
  let { x, y, w: sw, h: sh } = from;
  if (k > 1.08) { sw = from.w * (1.08 / k); x += (from.w - sw) / 2; }
  if (k < 0.92) { sh = from.h * (k / 0.92); y += (from.h - sh) / 2; }
  ctx.drawImage(image, x, y, sw, sh, 0, 0, w, h);
}

/** Drawn by hand, about 195 pixels per centimetre. See models/cassette/inlay for the drawing sheet. */
const INLAY = {
  w: 1903, h: 2040, spine: 317, front: 568,
  /** The front of the pictures starts here, so that the cover has the same margin on both sides. */
  from: 530,
  window: { x: 639, y: 780, w: 1211, h: 1212 }, // see-through place for the cover, a hair larger
};
/** `end` keeps the text away from stripes at the bottom. */
const INLAYS = [{ url: inlay1, end: 1990 }, { url: inlay2, end: 1990 }, { url: inlay3, end: 1680 }, { url: inlay4, end: 1990 }, { url: inlay5, end: 1990 }];

export interface Inlay { image: ImageBitmap; end: number; ink: string; halo: string }
const inlays = new Map<number, Promise<Inlay>>();

/** Which of the designs a release gets. Looks random, but is the same for a whole series and at every start. */
export const inlayNumber = (album: { series: string }) => hash(`${album.series}/inlay`) % INLAYS.length;

export function inlayOf(album: { series: string }): Promise<Inlay> {
  const n = inlayNumber(album);
  let made = inlays.get(n);
  if (!made) {
    inlays.set(n, (made = load()));
    made.catch(() => inlays.delete(n)); // the next cassette tries again
  }
  return made;

  async function load(): Promise<Inlay> {
    const { url, end } = INLAYS[n];
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`Inlay ${n + 1} could not be loaded`);
    const image = await createImageBitmap(await answer.blob());
    // Light or dark writing, depending on the paper where it stands.
    const { ctx } = canvas(1, 1, 16);
    ctx.drawImage(image, 40, 560, INLAY.front - 80, 1000, 0, 0, 16, 16);
    const d = ctx.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += light([d[i], d[i + 1], d[i + 2]]);
    const dark = sum / 256 < 0.5;
    return { image, end, ink: dark ? '#f6f2e8' : '#1d1b20', halo: dark ? 'rgb(12 14 20 / .8)' : 'rgb(255 255 255 / .8)' };
  }
}

const SANS = '"Helvetica Neue", Arial, sans-serif';

/** The whole inlay in one piece: flap, spine and front. A scanned cassette cover replaces the parts it shows. */
export function card(album: Album, { image, scan }: Cover, inlay: Inlay, px: number): HTMLCanvasElement {
  const { c, ctx, w } = canvas(CARD.w, CARD.h, px);
  ctx.scale(w / INLAY.w, c.height / INLAY.h);
  const { window: hole, spine, front, h } = INLAY;
  if (!scan) cover(ctx, image, hole.x, hole.y, hole.w, hole.h);
  const { image: paper } = inlay, { from } = INLAY;
  ctx.drawImage(paper, 0, 0, front, h, 0, 0, front, h);
  ctx.drawImage(paper, from, 0, paper.width - from, h, front, 0, INLAY.w - front, h);
  ctx.fillStyle = inlay.ink;
  ctx.shadowColor = inlay.halo;
  ctx.shadowBlur = 10 * (w / INLAY.w);
  if (!scan?.spine) writeSpine(ctx, album, inlay.end);
  if (!scan?.flap) writeFlap(ctx, album, inlay.end);
  ctx.shadowColor = 'transparent';
  const part = (piece: Rect, x: number, width: number) => {
    ctx.save();
    ctx.translate(x, 0);
    place(ctx, image, piece, width, h);
    ctx.restore();
  };
  if (scan?.flap) part(scan.flap, 0, spine);
  if (scan?.spine) part(scan.spine, spine, front - spine);
  if (scan) part(scan.front, front, INLAY.w - front);
  return c;
}

/** From top to bottom, below the little cassette: title, then artist. */
function writeSpine(ctx: CanvasRenderingContext2D, album: Album, end: number) {
  const from = 260, room = end - from, size = 92, small = 0.68;
  ctx.save();
  ctx.translate((INLAY.spine + INLAY.front) / 2, from);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'left';
  const width = (font: string, text: string) => { ctx.font = font; return ctx.measureText(text).width; };
  const title = width(`bold ${size}px ${SANS}`, album.title);
  const artist = album.artist ? width(`${size * small}px ${SANS}`, album.artist) + size * 0.6 : 0;
  const k = Math.min(1, room / (title + artist));
  if (k > 0.62) {
    ctx.font = `bold ${size * k}px ${SANS}`;
    ctx.fillText(album.title, 0, 0);
    ctx.font = `${size * small * k}px ${SANS}`;
    if (artist) ctx.fillText(album.artist, (title + size * 0.6) * k, size * 0.07 * k);
  } else { // long names stand in several lines
    ctx.font = `bold 66px ${SANS}`;
    const lines = wrap(ctx, album.title, room, 2), rows = lines.length + (artist ? 1 : 0);
    lines.forEach((l, i) => fit(ctx, l, `bold ${SANS}`, 66, room, 0, (i - (rows - 1) / 2) * 70));
    if (artist) fit(ctx, album.artist, SANS, 52, room, 0, ((rows - 1) / 2) * 70);
  }
  ctx.restore();
}

/** Tracks on the flap, below barcode and logo. As many as fit, the type gets smaller for long lists. */
function writeFlap(ctx: CanvasRenderingContext2D, album: Album, end: number) {
  const from = 530, room = end - from, across = 236;
  ctx.save();
  ctx.translate(INLAY.spine - 42, from);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'left';
  fit(ctx, album.title, `bold ${SANS}`, 44, room, 0, 20);
  const parts = contents(album);
  const text = parts.length > 1 ? parts.map((t, i) => `${i + 1} ${t}`).join('  ·  ') : album.artist;
  for (const lines of [3, 4, 5, 6, 7]) {
    const step = Math.min(46, (across - 56) / lines);
    ctx.font = `${step * 0.8}px ${SANS}`;
    const out = wrap(ctx, text, room, 99);
    if (out.length > lines && lines < 7) continue;
    if (out.length > lines) { out.length = lines; out[lines - 1] += ' …'; }
    out.forEach((l, i) => ctx.fillText(l, 0, 62 + (i + 0.5) * step));
    break;
  }
  ctx.restore();
}

/** Painted shadow of a cassette for weak computers. */
export function spot(): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 192 }), ctx = c.getContext('2d')!;
  // Only the soft edge is wanted: the shape itself is drawn outside the picture. `filter` is missing in Safari.
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetX = 400;
  ctx.fillRect(12 - 400, 12, 104, 168);
  return c;
}

/** A soft outline on the table where a cassette would be put down. */
export function placeMark(): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 396 }), ctx = c.getContext('2d')!;
  ctx.beginPath();
  ctx.roundRect(12, 12, 232, 372, 14);
  ctx.fillStyle = 'rgb(255 255 255 / .1)';
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / .6)';
  ctx.lineWidth = 5;
  ctx.stroke();
  return c;
}

let fibres: HTMLCanvasElement | null = null;
/** Fine fibres and soft stains, laid over fresh print. */
function age(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  if (!fibres) {
    const made = canvas(1, 1, 256);
    const noise = made.ctx.createImageData(256, 256);
    for (let i = 0; i < noise.data.length; i += 4) {
      const bright = Math.random() < 0.5;
      noise.data.fill(bright ? 255 : 40, i, i + 3);
      noise.data[i + 3] = Math.random() ** 3 * 46;
    }
    made.ctx.putImageData(noise, 0, 0);
    fibres = made.c;
  }
  ctx.fillStyle = ctx.createPattern(fibres, 'repeat')!;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) {
    const x = ((seed >>> (i * 5)) % 32) / 32 * w, y = ((seed >>> (i * 4 + 3)) % 32) / 32 * h, r = h * (0.4 + i * 0.2);
    const stain = ctx.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, 'rgb(94 62 30 / .10)');
    stain.addColorStop(1, 'rgb(94 62 30 / 0)');
    ctx.fillStyle = stain;
    ctx.fillRect(0, 0, w, h);
  }
}

/**
 * Paper label in the style of the eighties, printed in the colours of the
 * cover and titled with a marker. Black shells carry a large label around the
 * dark panel, see-through shells only a strip above the reels.
 */
/** There is not more room than this on a cassette, whatever the size of the writing. */
const LONGEST = 50;
export const shorten = (text: string) => ([...text].length > LONGEST ? `${[...text].slice(0, LONGEST - 1).join('').trimEnd()}…` : text);

export function label(album: { id: string; title: string; lines?: string[] }, px: number, side = '', colors?: LabelColors | null): HTMLCanvasElement {
  const seed = hash(`${album.id}/label`);
  const { main, second, accent } = colors ?? INKS[seed % INKS.length];
  const strip = !!styleOf(album).clear;
  const { c, ctx, w, h } = canvas(LABEL.w, LABEL.h, px);
  const bottom = strip ? 0.42 : 1;
  const chamfer = strip ? h * 0.02 : h * 0.075;
  const rect = (color: Rgb, y0: number, y1: number) => { ctx.fillStyle = css(color); ctx.fillRect(0, h * y0, w, h * (y1 - y0)); };
  const rows = (color: Rgb, from: number, step: number, count: number, thick = 0.011) => {
    for (let i = 0; i < count; i++) rect(color, from + i * step, from + i * step + thick);
  };
  ctx.save();
  ctx.beginPath(); // the upper corners are cut off
  ctx.moveTo(chamfer, 0);
  ctx.lineTo(w - chamfer, 0);
  ctx.lineTo(w, chamfer);
  ctx.lineTo(w, h * bottom);
  ctx.lineTo(0, h * bottom);
  ctx.lineTo(0, chamfer);
  ctx.closePath();
  ctx.clip();

  // Where the title is written, and what colour it is written on
  let ground = main, foot = second;
  if (strip) {
    ground = foot = PAPER;
    rect(PAPER, 0, 1);
    rect(main, 0.365, 0.42);
    rows([second, accent][seed % 2], 0.342, 0.1, 1, 0.012);
  } else switch ((seed >>> 6) % 6) {
    case 0: // one colour above, its darker shade below
      foot = mix(main, INK, 0.38);
      rect(main, 0, 0.62);
      rect(foot, 0.62, 1);
      rect(accent, 0.59, 0.635);
      rect(accent, 0.665, 0.68);
      break;
    case 1: // lined writing area above a plain colour
      ground = PAPER;
      foot = main;
      rect(PAPER, 0, 0.445);
      rect(main, 0.445, 1);
      rows(mix(main, PAPER, 0.35), 0.13, 0.115, 3, 0.008);
      break;
    case 2: // two colours, fine paper lines between them
      rect(main, 0, 0.56);
      rect(second, 0.56, 1);
      rows(PAPER, 0.54, 0.04, 4, 0.014);
      break;
    case 3: // paper, growing stripes, strong colour
      ground = PAPER;
      foot = main;
      rect(PAPER, 0, 1);
      rows(mix(second, INK, 0.5), 0.13, 0.1, 3, 0.007);
      rect(second, 0.47, 0.53);
      rect(accent, 0.555, 0.60);
      rect(second, 0.625, 0.65);
      rect(INK, 0.68, 0.72);
      rect(main, 0.74, 1);
      break;
    case 4: // dark lines that come closer, paper below
      foot = PAPER;
      rect(main, 0, 0.70);
      rect(PAPER, 0.70, 1);
      for (let i = 0; i < 6; i++) rect(mix(main, INK, 0.8), 0.45 + i * 0.045, 0.456 + i * 0.045 + i * 0.003);
      break;
    default: // colour with a bundle of stripes above the lower edge
      foot = PAPER;
      rect(main, 0, 1);
      rect(mix(main, INK, 0.75), 0.445, 0.458);
      rect(accent, 0.52, 0.535);
      rect(PAPER, 0.67, 0.70);
      rect(accent, 0.70, 0.73);
      rect(second, 0.73, 0.79);
      rect(accent, 0.79, 0.81);
      rect(PAPER, 0.81, 1);
  }
  age(ctx, w, h, seed);
  ctx.restore();

  const on = (back: Rgb) => css(light(back) > 0.42 ? INK : PAPER);
  if (!strip) {
    ctx.fillStyle = on(foot);
    ctx.globalAlpha = 0.8;
    fit(ctx, 'KASSETTENKIND', LOGO_FONT, h * 0.075, w, w / 2, h * 0.925);
    ctx.globalAlpha = 1;
  }
  const top = h * 0.15, high = strip ? h * 0.19 : h * 0.27, right = w * 0.94;
  let left = w * 0.06;
  if (side) {
    const box = high * 0.86, y = top + (high - box) / 2;
    ctx.fillStyle = ground === PAPER ? css(light(main) > 0.6 ? mix(main, INK, 0.4) : main) : css(PAPER);
    ctx.fillRect(left, y, box, box);
    ctx.fillStyle = ground === PAPER ? css(PAPER) : css(light(main) > 0.6 ? INK : main);
    fit(ctx, side, LOGO_FONT, box * 0.8, box, left + box / 2, y + box * 0.55);
    left += box * 1.12;
  }
  ctx.fillStyle = on(ground);
  const lines = (album.lines?.length ? album.lines : [album.title]).map((l) => handwritten(shorten(l)));
  const mid = (left + right) / 2, max = right - left;
  if (lines.length === 1) fit(ctx, lines[0], HAND_FONT, high * 0.86, max, mid, top + high * 0.5);
  else { // between the lines of lined paper, clear of the window
    fit(ctx, lines[0], HAND_FONT, high * 0.5, max, mid, h * (strip ? 0.12 : 0.187));
    fit(ctx, lines[1], HAND_FONT, high * 0.62, max, mid, h * (strip ? 0.245 : 0.31));
  }

  if (!strip) { // room for the panel with reels and window
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.roundRect(w / 2 - w * 0.345, h * 0.452, w * 0.69, h * 0.366, h * 0.18);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  return c;
}

/** Colours of the table top to choose from. */
export const TABLES = [
  { id: 'blue', name: 'Night blue', color: '#16264a' },
  { id: 'plum', name: 'Plum', color: '#4c1a43' },
  { id: 'green', name: 'Green felt', color: '#183029' },
  { id: 'graphite', name: 'Graphite', color: '#2b2b2d' },
  { id: 'ochre', name: 'Ochre', color: '#5f430f' },
];

/** Slightly worn table top in light grey. The material gives it its colour. */
/** How bright the picture of the table is on average, 0 to 1 and as light, not as a colour value. */
export const TABLE_MEAN = 0.29;

/**
 * The top of the table in grey, its colour comes from the light. Used for years:
 * faint stains, worn patches, fine scratches and specks. Repeats without a seam
 * and is always the same.
 */
export function table(): HTMLCanvasElement {
  const { c, ctx, w } = canvas(1, 1, 2048);
  let seed = 20001;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (a: number, b: number) => a + random() * (b - a);
  ctx.fillStyle = '#909090'; // leaves room above for light scratches
  ctx.fillRect(0, 0, w, w);

  /** Small random picture that is laid over the table enlarged and soft, or tiled. */
  const noise = (size: number, alpha: (v: number) => number) => {
    const n = canvas(1, 1, size), data = n.ctx.createImageData(size, size);
    for (let i = 0; i < data.data.length; i += 4) {
      const v = random() * 2 - 1;
      data.data.fill(v > 0 ? 255 : 0, i, i + 3);
      data.data[i + 3] = 255 * alpha(Math.abs(v));
    }
    n.ctx.putImageData(data, 0, 0);
    return n.c;
  };
  // Clouds from coarse to fine. Neighbours on every side keep the edges matching.
  for (const [size, strength] of [[5, 0.08], [11, 0.07], [26, 0.06], [70, 0.06]]) {
    const n = noise(size, (v) => v * strength), tiled = canvas(1, 1, size * 3);
    for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) tiled.ctx.drawImage(n, a * size, b * size);
    ctx.drawImage(tiled.c, -w, -w, w * 3, w * 3);
  }

  /** Draws something again on the other side where it crosses an edge. */
  const wrapped = (x: number, y: number, reach: number, draw: () => void) => {
    for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) {
      if (x + dx + reach < 0 || x + dx - reach > w || y + dy + reach < 0 || y + dy - reach > w) continue;
      ctx.save();
      ctx.translate(x + dx, y + dy);
      draw();
      ctx.restore();
    }
  };
  ctx.lineCap = 'round';
  const scratch = (x: number, y: number, angle: number, length: number, light: boolean, alpha: number, width: number) => {
    const bend = between(-0.12, 0.12), gaps = [between(20, 160), between(1, 14), between(8, 60), between(1, 22)];
    wrapped(x, y, length, () => {
      ctx.rotate(angle);
      // Fades out at both ends, and skips here and there.
      const fade = ctx.createLinearGradient(-length / 2, 0, length / 2, 0);
      const tone = light ? '255 255 255' : '0 0 0';
      fade.addColorStop(0, `rgb(${tone} / 0)`);
      fade.addColorStop(0.3, `rgb(${tone} / ${alpha})`);
      fade.addColorStop(1, `rgb(${tone} / 0)`);
      ctx.strokeStyle = fade;
      ctx.lineWidth = width;
      ctx.setLineDash(gaps);
      ctx.beginPath();
      ctx.moveTo(-length / 2, 0);
      ctx.quadraticCurveTo(0, bend * length, length / 2, 0);
      ctx.stroke();
    });
  };
  // Worn patches: many hairlines in nearly the same direction.
  for (let i = 0; i < 15; i++) {
    const [x, y, angle, size] = [random() * w, random() * w, random() * 6.3, between(60, 190)];
    for (let k = 0; k < 34; k++) {
      scratch(x + between(-size, size), y + between(-size, size) * 0.6, angle + between(-0.16, 0.16), between(30, 170), random() < 0.8, between(0.1, 0.3), between(0.9, 1.8));
    }
  }
  for (let i = 0; i < 110; i++) scratch(random() * w, random() * w, random() * 6.3, between(40, 330), random() < 0.7, between(0.14, 0.42), between(1, 2.1));
  for (let i = 0; i < 9; i++) scratch(random() * w, random() * w, random() * 6.3, between(420, 900), random() < 0.75, between(0.3, 0.55), between(1.4, 2.4));
  // Specks and small dents
  for (let i = 0; i < 520; i++) {
    const [x, y, r] = [random() * w, random() * w, between(0.5, random() < 0.06 ? 3.6 : 1.6)];
    ctx.fillStyle = random() < 0.5 ? `rgb(255 255 255 / ${between(0.12, 0.4)})` : `rgb(0 0 0 / ${between(0.15, 0.5)})`;
    wrapped(x, y, r, () => { ctx.beginPath(); ctx.ellipse(0, 0, r, r * between(0.5, 1), 1, 0, 7); ctx.fill(); });
  }
  // Fine grain
  ctx.setLineDash([]);
  ctx.fillStyle = ctx.createPattern(noise(512, (v) => v * 0.05), 'repeat')!;
  ctx.fillRect(0, 0, w, w);
  return c;
}

export function copy(image: ImageBitmap): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  c.getContext('2d')!.drawImage(image, 0, 0);
  return c;
}
