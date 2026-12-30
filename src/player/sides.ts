/** How the tracks of an album are laid out on the two sides of the tape. */
export interface Side { first: number; count: number; length: number }

/**
 * Splits at the track boundary closest to the middle and keeps the order.
 * An album with a single track stays in one piece.
 */
export function splitSides(durations: number[], twoSides: boolean): Side[] {
  const sum = (from: number, to: number) => durations.slice(from, to).reduce((a, b) => a + b, 0);
  const total = sum(0, durations.length);
  if (!twoSides || durations.length < 2) return [{ first: 0, count: durations.length, length: total }];
  let best = 1, passed = 0, distance = Infinity;
  for (let i = 1; i < durations.length; i++) {
    passed += durations[i - 1];
    const d = Math.abs(passed - total / 2);
    if (d < distance) { distance = d; best = i; }
  }
  return [
    { first: 0, count: best, length: sum(0, best) },
    { first: best, count: durations.length - best, length: sum(best, durations.length) },
  ];
}

/** Turning the cassette over: the tape stays where it is, so the far end becomes the near one. */
export function flipPosition(pos: number, from: Side, to: Side): number {
  return from.length ? to.length * (1 - pos / from.length) : 0;
}

/** Share of the tape on the right-hand reel, seen from side A. */
export function tapeProgress(sideIndex: number, pos: number, side: Side): number {
  const p = side.length ? pos / side.length : 0;
  return sideIndex === 0 ? p : 1 - p;
}
