import { expect, it } from 'vitest';
// @ts-expect-error plain JavaScript, also used by the build
import { version } from '../scripts/version.mjs';

it('counts builds behind the dot', () => {
  const zero = { major: 0, firstRun: 7 };
  expect([7, 8, 15, 16].map((run) => version(zero, run))).toEqual(['0.1', '0.2', '0.9', '0.10']);
  expect(version({ major: 1, firstRun: 40 }, 40)).toBe('1.0');
  expect(version({ major: 1, firstRun: 40 }, 41)).toBe('1.1');
  expect(() => version(zero, 6)).toThrow();
});
