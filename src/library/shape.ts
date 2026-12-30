/** Where the parts of a printed cassette card are inside a picture. */
export interface Rect { x: number; y: number; w: number; h: number }
export interface CardScan { front: Rect; spine: Rect | null; flap: Rect | null }

// A real card is 102 mm high: front 65 mm, spine 12.7 mm, back flap about 16 to 25 mm.
const FRONT = 65 / 102, SPINE = 12.7 / 102;
const HINT = /(?:^|[^a-z])(?:mc|kassette|kassetten|cassette|tape|j-?card|kassettenhuelle|kassettenhülle)(?:[^a-z]|$)/i;

export const hintsAtCassette = (name: string) => HINT.test(name.replace(/_/g, ' '));

/**
 * Recognises scans of real cassette covers by their proportions: the front
 * alone, front with spine, or the whole unfolded card. `null` means it is an
 * ordinary, more or less square cover.
 */
export function cardScan(width: number, height: number, name = ''): CardScan | null {
  const ratio = width / height;
  const whole = { x: 0, y: 0, w: width, h: height };
  if (ratio < 0.5) return null;
  if (ratio < 0.725) return { front: whole, spine: null, flap: null };
  // Unfolded cards show the front on the right, the spine beside it and the flap on the left.
  const unfolded = ratio < 0.8 || (ratio < 0.965 && ratio > 0.85) || (hintsAtCassette(name) && ratio < 1.1);
  if (!unfolded) return null;
  const front = Math.min(width, height * FRONT), spine = Math.min(width - front, height * SPINE);
  const flap = width - front - spine;
  return {
    flap: flap > height * 0.05 ? { x: 0, y: 0, w: flap, h: height } : null,
    front: { x: width - front, y: 0, w: front, h: height },
    spine: { x: width - front - spine, y: 0, w: spine, h: height },
  };
}
