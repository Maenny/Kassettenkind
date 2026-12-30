import { expect, it } from 'vitest';
import { flipPosition, splitSides, tapeProgress } from './sides';

it('splits at the boundary nearest to the middle', () => {
  expect(splitSides([100, 100, 100, 100], true).map((s) => s.count)).toEqual([2, 2]);
  expect(splitSides([300, 100, 100], true).map((s) => s.count)).toEqual([1, 2]);
  expect(splitSides([10, 10, 500], true).map((s) => s.count)).toEqual([2, 1]);
});
it('keeps every second of the album', () => {
  const d = [213, 187, 344, 251, 199];
  expect(splitSides(d, true).reduce((a, s) => a + s.length, 0)).toBe(d.reduce((a, b) => a + b));
});
it('does not split single tracks or when switched off', () => {
  expect(splitSides([7200], true)).toHaveLength(1);
  expect(splitSides([100, 100], false)).toEqual([{ first: 0, count: 2, length: 200 }]);
});
it('turns the cassette over in place', () => {
  const [a, b] = splitSides([100, 200], true);
  expect(flipPosition(25, a, b)).toBe(150);
  expect(tapeProgress(0, 25, a)).toBe(tapeProgress(1, 150, b));
});
