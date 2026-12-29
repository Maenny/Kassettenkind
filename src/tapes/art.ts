import { HAND_FONT, LOGO_FONT, handwritten } from '../fonts';
import type { Cover } from '../library/cover';
import type { Rect } from '../library/shape';
import type { Album } from '../library/types';
import { CARD, LABEL, type ShellStyle } from '../scene/cassette';

/** Everything printed or written on cassettes and their cases. Sizes in centimetres. */
const FRONT = { w: CARD.w - CARD.front, h: CARD.h };
const SPINE = { w: CARD.h, h: CARD.front - CARD.spine };

export type Rgb = [number, number, number];
export interface Palette {
  base: Rgb;
  accent: Rgb;
  /** Runs from the edge of the picture outwards. */
  above: Gradient;
  below: Gradient;
}
interface Gradient { near: Rgb; far: Rgb }

const css = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;
const light = ([r, g, b]: Rgb) => (r * 0.3 + g * 0.59 + b * 0.11) / 255;

/** The same album always gets the same look. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

/** What a cassette looks like. Some shells are see-through. */
export interface TapeStyle extends ShellStyle { paper: string; stripe: string }
export const SHELLS: TapeStyle[] = [
  { shell: 0xc93a28, paper: '#f0e4cc', stripe: '#8f2418' },
  { shell: 0xb9c4c8, clear: true, paper: '#f3ecdc', stripe: '#2f5f8f' },
  { shell: 0x5fa9b8, paper: '#ead9bd', stripe: '#d8662f' },
  { shell: 0x1b1c1f, paper: '#d99a4e', stripe: '#a5301d' },
  { shell: 0x5b6066, clear: true, paper: '#efe7d2', stripe: '#c8402f' },
  { shell: 0x2b6d9c, paper: '#e9eee4', stripe: '#6fb59a' },
  { shell: 0xd8d0bd, paper: '#f6f1e4', stripe: '#2f5f8f' },
  { shell: 0x3a3d40, paper: '#efe7d2', stripe: '#d8902f' },
];
export const styleOf = (album: { id: string }) => SHELLS[hash(album.id) % SHELLS.length];

function canvas(w: number, h: number, px: number) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * px);
  c.height = Math.round(h * px);
  const ctx = c.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  return { c, ctx, w: c.width, h: c.height };
}

function fit(ctx: CanvasRenderingContext2D, text: string, font: string, size: number, max: number, x: number, y: number) {
  ctx.font = `${size}px ${font}`;
  const k = Math.min(1, max / Math.max(1, ctx.measureText(text).width));
  ctx.font = `${size * k}px ${font}`;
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

/**
 * Colours that belong to a picture. The bands start with the colour at the
 * picture's edge, so the artwork seems to run on, and end in another main colour.
 */
export function paletteOf(image: ImageBitmap): Palette {
  const n = 24;
  const { ctx } = canvas(1, 1, n);
  ctx.drawImage(image, 0, 0, n, n);
  const d = ctx.getImageData(0, 0, n, n).data;
  const at = (x: number, y: number): Rgb => [d[(y * n + x) * 4], d[(y * n + x) * 4 + 1], d[(y * n + x) * 4 + 2]];
  const average = (list: Rgb[]) => [0, 1, 2].map((k) => list.reduce((s, p) => s + p[k], 0) / list.length) as Rgb;
  const row = (y: number) => average(Array.from({ length: n }, (_, x) => at(x, y)));

  // Group similar colours and rate the groups by size and strength.
  const groups = new Map<number, Rgb[]>();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = at(x, y);
    const key = (p[0] >> 6) * 16 + (p[1] >> 6) * 4 + (p[2] >> 6);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const strength = (p: Rgb) => (Math.max(...p) - Math.min(...p)) / 255;
  const main = [...groups.values()].map((g) => ({ color: average(g), share: g.length / (n * n) }));
  const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 441;
  const partner = (near: Rgb) => main.reduce((best, m) => {
    const score = Math.sqrt(m.share) * (0.35 + strength(m.color)) * Math.min(1, 0.25 + distance(m.color, near) * 2);
    return score > best.score ? { score, color: m.color } : best;
  }, { score: -1, color: near }).color;

  // Cream lettering has to stay readable on both ends.
  const dim = (p: Rgb, max: number): Rgb => { const l = light(p); return l > max ? mix(p, [14, 12, 16], 1 - max / l) : p; };
  const band = (edge: Rgb): Gradient => ({ near: dim(edge, 0.36), far: mix(dim(partner(edge), 0.3), [14, 12, 16], 0.25) });

  const vivid = main.reduce((best, m) => (strength(m.color) * Math.sqrt(m.share) > best.v ? { v: strength(m.color) * Math.sqrt(m.share), c: m.color } : best), { v: 0.035, c: [214, 84, 52] as Rgb }).c;
  const accent = light(vivid) < 0.5 ? mix(vivid, [255, 255, 255], 0.5 - light(vivid) * 0.8) : vivid;
  const below = band(average([row(n - 1), row(n - 2)])), above = band(average([row(0), row(1)]));
  return { base: below.far, accent, above, below };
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

/**
 * Front of the paper card. Scans of real cassette covers fill it completely.
 * Square covers leave room for a band with the logo, coloured to match.
 */
function cardFront(album: Album, { image, scan }: Cover, colors: Palette, px: number): HTMLCanvasElement {
  const { c, ctx, w, h } = canvas(FRONT.w, FRONT.h, px);
  if (scan) {
    place(ctx, image, scan.front, w, h);
    return c;
  }

  const paper = css([244, 236, 216]);
  const fade = (g: Gradient, y0: number, y1: number, x = 0, y = Math.min(y0, y1), fw = w, fh = Math.abs(y1 - y0)) => {
    const fill = ctx.createLinearGradient(0, y0, w * 0.25, y1);
    fill.addColorStop(0, css(g.near));
    fill.addColorStop(1, css(g.far));
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, fw, fh);
  };
  const variant = hash(album.id) % 3;
  const band = h - w;
  const stripes = (y: number, height: number) => [css(colors.accent), paper, css(colors.accent)].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(0, y + i * height * 1.5, w, height);
  });
  const logo = (y: number, size: number) => { ctx.fillStyle = paper; fit(ctx, 'KASSETTENKIND', LOGO_FONT, size, w * 0.86, w / 2, y); };
  const names = (y: number, gap: number) => {
    ctx.fillStyle = paper;
    fit(ctx, album.title, '"Helvetica Neue", Arial, sans-serif', w * 0.058, w * 0.88, w / 2, y);
    ctx.globalAlpha = 0.8;
    fit(ctx, album.artist, '"Helvetica Neue", Arial, sans-serif', w * 0.046, w * 0.88, w / 2, y + gap);
    ctx.globalAlpha = 1;
  };

  if (variant === 0) { // picture on top, logo below
    cover(ctx, image, 0, 0, w, w);
    fade(colors.below, w, h);
    stripes(w + band * 0.07, band * 0.035);
    names(w + band * 0.36, band * 0.15);
    logo(w + band * 0.78, w * 0.12);
  } else if (variant === 1) { // logo on top
    const y = band * 0.85;
    fade(colors.above, y, 0);
    cover(ctx, image, 0, y, w, w);
    fade(colors.below, y + w, h);
    logo(band * 0.36, w * 0.12);
    stripes(band * 0.62, band * 0.035);
  } else { // framed picture
    const m = w * 0.08;
    fade({ near: colors.above.near, far: colors.below.far }, 0, h);
    logo(band * 0.24, w * 0.1);
    cover(ctx, image, m, band * 0.45, w - 2 * m, w - 2 * m);
    names(band * 0.45 + w - 2 * m + band * 0.24, band * 0.15);
    stripes(h - band * 0.17, band * 0.03);
  }
  return c;
}

/** The narrow flap on the back: bar code and tracks, readable with the spine at the bottom. */
function flap(album: Album, colors: Palette, px: number): HTMLCanvasElement {
  const { c, ctx, w, h } = canvas(CARD.h, CARD.spine, px);
  const fill = ctx.createLinearGradient(0, 0, w, 0);
  fill.addColorStop(0, css(colors.below.far));
  fill.addColorStop(1, css(colors.above.near));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);

  const box = { x: w * 0.025, y: h * 0.12, w: w * 0.24, h: h * 0.76 };
  ctx.fillStyle = '#f4efe2';
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, h * 0.05);
  ctx.fill();
  ctx.fillStyle = '#17181c';
  const code = String(hash(album.id)).padStart(10, '0').slice(0, 10);
  let x = box.x + box.w * 0.09, seed = hash(`${album.id}|`);
  while (x < box.x + box.w * 0.9) {
    const bar = box.w * (0.008 + (seed % 3) * 0.008);
    ctx.fillRect(x, box.y + box.h * 0.1, bar, box.h * 0.62);
    x += bar + box.w * (0.01 + ((seed >> 3) % 3) * 0.008);
    seed = hash(String(seed));
  }
  fit(ctx, `${code[0]} ${code.slice(1, 6)} ${code.slice(6)}`, 'Arial, sans-serif', box.h * 0.17, box.w * 0.84, box.x + box.w / 2, box.y + box.h * 0.86);

  // As many tracks as fit, the type gets smaller for long lists.
  const left = w * 0.29, room = w * 0.685;
  const text = album.tracks.length > 1 ? album.tracks.map((t, i) => `${i + 1} ${t.title}`).join('  ·  ') : album.title;
  ctx.fillStyle = '#f4ecd8';
  ctx.textAlign = 'left';
  fit(ctx, [album.artist, album.title].filter(Boolean).join(' – '), 'Arial, sans-serif', h * 0.18, room, left, h * 0.2);
  for (const lines of [2, 3, 4, 5, 6]) {
    const size = (h * 0.6) / lines;
    ctx.font = `${size * 0.82}px Arial, sans-serif`;
    const out = wrap(ctx, text, room, 99);
    if (out.length > lines && lines < 6) continue;
    if (out.length > lines) { out.length = lines; out[lines - 1] += ' …'; }
    out.forEach((l, i) => ctx.fillText(l, left, h * 0.36 + (i + 0.5) * size));
    break;
  }
  return c;
}

function spine(album: Album, { image, scan }: Cover, colors: Palette, px: number): HTMLCanvasElement {
  const { c, ctx, w, h } = canvas(SPINE.w, SPINE.h, px);
  if (scan?.spine) { // the scan stands upright, this print lies on its side
    ctx.translate(w, 0);
    ctx.rotate(Math.PI / 2);
    place(ctx, image, scan.spine, h, w);
    return c;
  }
  const fill = ctx.createLinearGradient(0, 0, w, 0);
  fill.addColorStop(0, css(colors.below.far));
  fill.addColorStop(1, css(colors.above.near));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(colors.accent);
  ctx.fillRect(0, h * 0.84, w, h * 0.08);
  ctx.fillStyle = '#f4ecd8';
  fit(ctx, [album.artist, album.title].filter(Boolean).join(' – '), '"Helvetica Neue", Arial, sans-serif', h * 0.42, w * 0.94, w / 2, h * 0.45);
  return c;
}

/** The whole inlay in one piece: flap, spine and front. */
export function card(album: Album, cover: Cover, colors: Palette, px: number): HTMLCanvasElement {
  const { c, ctx, w, h } = canvas(CARD.w, CARD.h, px);
  const at = (x: number) => (x / CARD.w) * w;
  const { flap: scanned } = cover.scan ?? {};
  if (scanned) ctx.drawImage(cover.image, scanned.x, scanned.y, scanned.w, scanned.h, 0, 0, at(CARD.spine), h);
  else {
    ctx.save();
    ctx.translate(0, h);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(flap(album, colors, px), 0, 0, h, at(CARD.spine));
    ctx.restore();
  }
  ctx.save();
  ctx.translate(at(CARD.spine), h);
  ctx.rotate(-Math.PI / 2);
  ctx.drawImage(spine(album, cover, colors, px), 0, 0, h, at(CARD.front) - at(CARD.spine));
  ctx.restore();
  ctx.drawImage(cardFront(album, cover, colors, px), at(CARD.front), 0, w - at(CARD.front), h);
  return c;
}

/**
 * Paper label with a cut-out for reels and window, titled with a marker. The
 * title keeps to the part that is visible through the windows of the players.
 */
export function label(album: { id: string; title: string }, px: number, side = ''): HTMLCanvasElement {
  const { paper, stripe } = styleOf(album);
  const { c, ctx, w, h } = canvas(LABEL.w, LABEL.h, px);
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, h * 0.045);
  ctx.fillStyle = paper;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = stripe;
  ctx.fillRect(0, h * 0.86, w, h * 0.035);
  ctx.fillRect(0, h * 0.915, w, h * 0.1);
  ctx.fillRect(0, 0, w, h * 0.025);
  ctx.restore();
  ctx.fillStyle = paper;
  fit(ctx, 'KASSETTENKIND', LOGO_FONT, h * 0.07, w, w / 2, h * 0.962);
  ctx.fillStyle = stripe;
  ctx.textAlign = 'left';
  fit(ctx, 'STEREO', '"Helvetica Neue", Arial, sans-serif', h * 0.06, w * 0.3, w * 0.03, h * 0.085);
  ctx.textAlign = 'right';
  fit(ctx, 'TYPE I · NORMAL POSITION', '"Helvetica Neue", Arial, sans-serif', h * 0.06, w * 0.4, w * 0.97, h * 0.085);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgb(60 80 110 / .35)';
  for (const y of [0.145, 0.29, 0.43]) ctx.fillRect(w * 0.03, h * y, w * 0.94, Math.max(1, px / 60));

  const top = h * 0.182, high = h * 0.24, right = w * 0.91;
  let left = w * 0.09;
  if (side) {
    ctx.fillStyle = stripe;
    ctx.fillRect(left, top + high * 0.03, high * 0.94, high * 0.94);
    ctx.fillStyle = paper;
    fit(ctx, side, LOGO_FONT, high * 0.72, high, left + high * 0.47, top + high * 0.55);
    left += high * 1.05;
  }
  ctx.fillStyle = '#1d1f33';
  const title = handwritten(album.title), mid = (left + right) / 2, max = right - left;
  ctx.font = `${high * 0.86}px ${HAND_FONT}`;
  if (ctx.measureText(title).width < max * 1.12) fit(ctx, title, HAND_FONT, high * 0.86, max, mid, top + high * 0.5);
  else {
    ctx.font = `${high * 0.56}px ${HAND_FONT}`;
    const lines = wrap(ctx, title, max, 2);
    lines.forEach((l, i) => fit(ctx, l, HAND_FONT, high * (lines.length > 1 ? 0.56 : 0.8), max, mid, top + high * (lines.length > 1 ? 0.25 + i * 0.5 : 0.5)));
  }

  ctx.globalCompositeOperation = 'destination-out'; // reels and window
  ctx.beginPath();
  ctx.roundRect(w / 2 - w * 0.335, h * 0.45, w * 0.67, h * 0.37, h * 0.185);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

/** Dark, slightly worn table top. */
export function table(): HTMLCanvasElement {
  const { c, ctx, w, h } = canvas(1, 1, 1024);
  ctx.fillStyle = '#183029';
  ctx.fillRect(0, 0, w, h);
  const noise = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < noise.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 11;
    for (let k = 0; k < 3; k++) noise.data[i + k] += n;
  }
  ctx.putImageData(noise, 0, 0);
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgb(150 180 165 / ${0.04 + Math.random() * 0.07})`;
    ctx.lineWidth = 0.6 + Math.random();
    const [x, y, a, l] = [Math.random() * w, Math.random() * h, Math.random() * 6.3, 20 + Math.random() * 110];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.2) * l * 1.8, y + Math.sin(a + 0.2) * l * 1.8);
    ctx.stroke();
  }
  return c;
}
