import { HAND_FONT, LOGO_FONT, handwritten } from '../fonts';
import type { Album } from '../library/types';

/** Everything printed or written on cassettes and their cases. Sizes in centimetres. */
export const CARD = { w: 6.5, h: 10.2 };
export const LABEL = { w: 9, h: 4.3 };
export const SPINE = { w: 10.2, h: 1.15 };

export type Rgb = [number, number, number];
export interface Palette { base: Rgb; accent: Rgb }

const css = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;
const light = ([r, g, b]: Rgb) => (r * 0.3 + g * 0.59 + b * 0.11) / 255;

/** The same album always gets the same look. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Shell colours of cassettes without a cover. */
export const SHELLS: { shell: number; paper: string; stripe: string }[] = [
  { shell: 0xd9432f, paper: '#f0e4cc', stripe: '#8f2418' },
  { shell: 0x6fb6c4, paper: '#ead9bd', stripe: '#d8662f' },
  { shell: 0x2f78a8, paper: '#e9eee4', stripe: '#6fb59a' },
  { shell: 0x1d1e21, paper: '#d99a4e', stripe: '#a5301d' },
  { shell: 0xe6dfcf, paper: '#f6f1e4', stripe: '#2f5f8f' },
  { shell: 0x3d4043, paper: '#efe7d2', stripe: '#c8402f' },
];
export const shellOf = (album: Album) => SHELLS[hash(album.id) % SHELLS.length];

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

/** Average colour for the card and the most vivid one for stripes. */
export function paletteOf(image: ImageBitmap): Palette {
  const { ctx } = canvas(1, 1, 20);
  ctx.drawImage(image, 0, 0, 20, 20);
  const d = ctx.getImageData(0, 0, 20, 20).data;
  const sum = [0, 0, 0];
  let accent: Rgb = [200, 64, 47], vivid = 0.18;
  for (let i = 0; i < d.length; i += 4) {
    const p: Rgb = [d[i], d[i + 1], d[i + 2]];
    p.forEach((v, k) => { sum[k] += v; });
    const max = Math.max(...p), min = Math.min(...p);
    const strength = ((max - min) / 255) * (max / 255);
    if (strength > vivid) { vivid = strength; accent = p; }
  }
  const average = sum.map((v) => v / (d.length / 4)) as Rgb;
  return { base: mix(average, [18, 16, 18], 0.55), accent: light(accent) < 0.35 ? mix(accent, [255, 255, 255], 0.3) : accent };
}

function cover(ctx: CanvasRenderingContext2D, image: ImageBitmap, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / image.width, h / image.height);
  const sw = w / k, sh = h / k;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
}

/**
 * Front of the paper card. Covers are square today, so a band with the logo
 * fills the rest. Scans of real cassette covers already have the right shape.
 */
export function cardFront(album: Album, image: ImageBitmap, colors: Palette, px: number): HTMLCanvasElement {
  const { c, ctx, w, h } = canvas(CARD.w, CARD.h, px);
  const paper = css([244, 236, 216]);
  ctx.fillStyle = css(colors.base);
  ctx.fillRect(0, 0, w, h);

  if (image.width / image.height < 0.8) {
    cover(ctx, image, 0, 0, w, h);
    return c;
  }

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
    ctx.globalAlpha = 0.75;
    fit(ctx, album.artist, '"Helvetica Neue", Arial, sans-serif', w * 0.046, w * 0.88, w / 2, y + gap);
    ctx.globalAlpha = 1;
  };

  if (variant === 0) { // picture on top, logo below
    cover(ctx, image, 0, 0, w, w);
    stripes(w + band * 0.07, band * 0.035);
    names(w + band * 0.36, band * 0.15);
    logo(w + band * 0.78, w * 0.12);
  } else if (variant === 1) { // logo on top
    logo(band * 0.36, w * 0.12);
    stripes(band * 0.62, band * 0.035);
    cover(ctx, image, 0, band * 0.85, w, w);
    ctx.fillStyle = css(colors.base);
    ctx.fillRect(0, band * 0.85 + w, w, h);
  } else { // framed picture
    const m = w * 0.08;
    logo(band * 0.24, w * 0.1);
    cover(ctx, image, m, band * 0.45, w - 2 * m, w - 2 * m);
    names(band * 0.45 + w - 2 * m + band * 0.24, band * 0.15);
    stripes(h - band * 0.17, band * 0.03);
  }
  return c;
}

/** Back of the card with the tracks of both sides. */
export function cardBack(album: Album, colors: Palette, sides: { first: number; count: number }[], px: number): HTMLCanvasElement {
  const { c, ctx, w, h } = canvas(CARD.w, CARD.h, px);
  ctx.fillStyle = '#efe7d2';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(colors.base);
  ctx.fillRect(0, 0, w, h * 0.075);
  ctx.fillStyle = '#efe7d2';
  fit(ctx, 'KASSETTENKIND', LOGO_FONT, h * 0.04, w * 0.8, w / 2, h * 0.04);
  const rows = album.tracks.length + (sides.length > 1 ? 2 : 0);
  const row = Math.min(h * 0.045, (h * 0.87) / (rows + 1));
  let y = h * 0.075 + row;
  ctx.textAlign = 'left';
  sides.forEach((s, i) => {
    if (sides.length > 1) {
      ctx.fillStyle = '#c8402f';
      ctx.font = `${row * 0.8}px ${LOGO_FONT}`;
      ctx.fillText(`SIDE ${'AB'[i]}`, w * 0.06, y);
      y += row;
    }
    for (const t of album.tracks.slice(s.first, s.first + s.count)) {
      ctx.fillStyle = '#22233a';
      fit(ctx, handwritten(t.title), HAND_FONT, row * 0.92, w * 0.88, w * 0.06, y);
      ctx.fillStyle = 'rgb(80 110 140 / .35)';
      ctx.fillRect(w * 0.06, y + row * 0.45, w * 0.88, Math.max(1, px / 60));
      y += row;
    }
  });
  return c;
}

export function spine(album: Album, colors: Palette, px: number): HTMLCanvasElement {
  const { c, ctx, w, h } = canvas(SPINE.w, SPINE.h, px);
  ctx.fillStyle = css(colors.base);
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(colors.accent);
  ctx.fillRect(0, h * 0.84, w, h * 0.08);
  ctx.fillStyle = '#f4ecd8';
  fit(ctx, [album.artist, album.title].filter(Boolean).join(' – '), '"Helvetica Neue", Arial, sans-serif', h * 0.42, w * 0.94, w / 2, h * 0.45);
  return c;
}

/** Paper label of a bare cassette, titled with a marker. */
export function label(album: Album, px: number): HTMLCanvasElement {
  const { paper, stripe } = shellOf(album);
  const { c, ctx, w, h } = canvas(LABEL.w, LABEL.h, px);
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, h * 0.06);
  ctx.clip();
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = stripe;
  ctx.fillRect(0, h * 0.8, w, h * 0.05);
  ctx.fillRect(0, h * 0.88, w, h * 0.12);
  ctx.fillStyle = paper;
  fit(ctx, 'KASSETTENKIND', LOGO_FONT, h * 0.095, w, w / 2, h * 0.945);
  ctx.fillStyle = 'rgb(60 80 110 / .35)';
  for (const y of [0.17, 0.33]) ctx.fillRect(w * 0.04, h * y, w * 0.92, Math.max(1, px / 50));
  ctx.fillStyle = '#22233a';
  const title = handwritten(album.title);
  ctx.font = `${h * 0.19}px ${HAND_FONT}`;
  const lines = wrap(ctx, title, w * 0.92, 2);
  if (lines.length === 1) fit(ctx, lines[0], HAND_FONT, h * 0.27, w * 0.92, w / 2, h * 0.19);
  else lines.forEach((l, i) => fit(ctx, l, HAND_FONT, h * 0.175, w * 0.92, w / 2, h * (0.1 + i * 0.16)));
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
