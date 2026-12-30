/** Where the cassettes lie: a grid whose odd columns are moved down by half a cassette. */
export type Cell = [column: number, row: number];

export const CELL = { w: 9.4, h: 13.2 };
/** So far a cassette may be put beside the others. */
const MARGIN = 2;

/** The arrangement made by hand. `origin` is the place of cell 0/0, so that nothing moves when the edge changes. */
export interface Places { origin: [number, number]; at: Record<string, Cell> }

const odd = (c: number) => Math.abs(c % 2) === 1;
/** Before the table is turned. */
export const spot = ([c, r]: Cell): [number, number] => [c * CELL.w, -r * CELL.h - (odd(c) ? CELL.h / 2 : 0)];
export function cellAt(x: number, y: number): Cell {
  const c = Math.round(x / CELL.w) || 0;
  return [c, Math.round(-(y + (odd(c) ? CELL.h / 2 : 0)) / CELL.h) || 0];
}

/** Row by row, a little wider than high. */
export function inRows(count: number): Cell[] {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count * (CELL.h / CELL.w) * 1.35)));
  return Array.from({ length: count }, (_, i) => [i % columns, Math.floor(i / columns)]);
}

const edges = (cells: Cell[]) => {
  const c = cells.map((x) => x[0]), r = cells.map((x) => x[1]);
  const least = (l: number[]) => l.reduce((a, b) => Math.min(a, b), Infinity), most = (l: number[]) => l.reduce((a, b) => Math.max(a, b), -Infinity);
  return { left: least(c), right: most(c), top: least(r), bottom: most(r) };
};

/**
 * Cassettes with a place keep it. New ones are laid down after the last one,
 * so that gaps left on purpose stay. `null` if nothing here was arranged by hand.
 */
export function withPlaces(ids: string[], places: Places | null): Cell[] | null {
  const known = ids.map((id) => (places && Object.hasOwn(places.at, id) ? places.at[id] : null));
  const cells = known.filter((c) => c !== null);
  if (!cells.length) return null;
  const { left, right, bottom } = edges(cells);
  const width = Math.max(right - left + 1, 1);
  let next = Math.max(...cells.filter((c) => c[1] === bottom).map((c) => c[0])) - left + 1;
  return known.map((c) => {
    if (c) return c;
    const n = next++;
    return [left + (n % width), bottom + Math.floor(n / width)];
  });
}

/** The nearest cell that is still near the others. */
export function within(cell: Cell, cells: Cell[]): Cell {
  const e = edges(cells), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  return [clamp(cell[0], e.left - MARGIN, e.right + MARGIN), clamp(cell[1], e.top - MARGIN, e.bottom + MARGIN)];
}
