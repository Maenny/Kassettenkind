import { describe, expect, it } from 'vitest';
import { cellAt, inRows, spot, withPlaces, within, type Cell } from './places';

describe('places on the table', () => {
  it('finds the cell of every place', () => {
    for (let c = -3; c <= 3; c++) for (let r = -3; r <= 3; r++) {
      const [x, y] = spot([c, r]);
      expect(cellAt(x + 3, y - 4)).toEqual([c, r]);
    }
  });
  it('puts no two cassettes in one place', () => {
    expect(new Set(inRows(100).map(String)).size).toBe(100);
  });
  it('arranges by itself until something was moved', () => {
    expect(withPlaces(['a', 'b'], null)).toBeNull();
    expect(withPlaces(['a', 'b'], { origin: [0, 0], at: { other: [0, 0] } })).toBeNull();
  });
  it('keeps places, leaves gaps and adds new ones at the end', () => {
    const at: Record<string, Cell> = { a: [0, 0], b: [2, 0], c: [1, 1] };
    expect(withPlaces(['a', 'new', 'b', 'c', 'newer'], { origin: [0, 0], at })).toEqual([[0, 0], [2, 1], [2, 0], [1, 1], [0, 2]]);
  });
  it('stays near the others', () => {
    expect(within([50, -50], [[0, 0], [3, 2]])).toEqual([5, -2]);
  });
});
