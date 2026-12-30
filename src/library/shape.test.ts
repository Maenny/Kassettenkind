import { expect, it } from 'vitest';
import { cardScan, hintsAtCassette } from './shape';

it('leaves square covers alone', () => {
  expect(cardScan(1000, 1000)).toBeNull();
  expect(cardScan(1000, 1010)).toBeNull();
  expect(cardScan(1280, 720)).toBeNull();
});
it('recognises the front of a cassette cover', () => {
  expect(cardScan(650, 1020)).toMatchObject({ front: { x: 0, w: 650 }, spine: null });
});
it('finds front and spine', () => {
  const s = cardScan(777, 1020)!;
  expect(Math.round(s.front.x)).toBe(127);
  expect(Math.round(s.spine!.w)).toBe(127);
  expect(s.flap).toBeNull();
});
it('finds the front of a whole unfolded card', () => {
  const s = cardScan(937, 1020)!;
  expect(Math.round(s.front.x)).toBe(287);
  expect(Math.round(s.spine!.x)).toBe(160);
  expect(Math.round(s.flap!.w)).toBe(160);
});
it('trusts the file name for nearly square cards', () => {
  expect(cardScan(1027, 1020, 'Folge 1 MC.jpg')?.front.w).toBeCloseTo(650);
  expect(hintsAtCassette('folge_1_mc')).toBe(true);
  expect(hintsAtCassette('mcfly')).toBe(false);
});
