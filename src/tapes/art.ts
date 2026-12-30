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

/**
 * Colours that belong to a picture. The bands start with the colour at the
 * picture's edge, so the artwork seems to run on, and end in another main colour.
 */
export function paletteOf(image: ImageBitmap): Palette {
  const { n, at, main } = sample(image);
  const row = (y: number) => average(Array.from({ length: n }, (_, x) => at(x, y)));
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
export function label(album: { id: string; title: string }, px: number, side = '', colors?: LabelColors | null): HTMLCanvasElement {
  const seed = hash(`${album.id}/label`);
  const { main, second, accent } = colors ?? INKS[seed % INKS.length];
  const strip = !!styleOf(album).clear;
  const { c, ctx, w, h } = canvas(LABEL.w, LABEL.h, px);
  const bottom = strip ? 0.40 : 1;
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
    rect(main, 0.325, 0.40);
    rows([second, accent][seed % 2], 0.30, 0.1, 1, 0.014);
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
  const top = strip ? h * 0.05 : h * 0.15, high = strip ? h * 0.23 : h * 0.27, right = w * 0.94;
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
  const title = handwritten(album.title), mid = (left + right) / 2, max = right - left;
  ctx.font = `${high * 0.92}px ${HAND_FONT}`;
  if (ctx.measureText(title).width < max * 1.12) fit(ctx, title, HAND_FONT, high * 0.92, max, mid, top + high * 0.5);
  else {
    ctx.font = `${high * 0.56}px ${HAND_FONT}`;
    const lines = wrap(ctx, title, max, 2);
    lines.forEach((l, i) => fit(ctx, l, HAND_FONT, high * (lines.length > 1 ? 0.56 : 0.8), max, mid, top + high * (lines.length > 1 ? 0.25 + i * 0.5 : 0.5)));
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
export function table(): HTMLCanvasElement {
  const { c, ctx, w, h } = canvas(1, 1, 1024);
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(0, 0, w, h);
  const noise = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < noise.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 26;
    for (let k = 0; k < 3; k++) noise.data[i + k] += n;
  }
  ctx.putImageData(noise, 0, 0);
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgb(255 255 255 / ${0.15 + Math.random() * 0.3})`;
    ctx.lineWidth = 0.6 + Math.random();
    const [x, y, a, l] = [Math.random() * w, Math.random() * h, Math.random() * 6.3, 20 + Math.random() * 110];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.2) * l * 1.8, y + Math.sin(a + 0.2) * l * 1.8);
    ctx.stroke();
  }
  return c;
}
