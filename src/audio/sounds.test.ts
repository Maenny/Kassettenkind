import { expect, it } from 'vitest';
import { FILES, measure, plan, TAKES } from './sounds';

it('finds the start and the loudest moment', () => {
  const samples = new Float32Array(1000);
  samples[300] = 0.2;
  samples[700] = -0.9;
  expect(measure(samples, 1000)).toEqual({ begin: 0.296, hit: 0.7 });
});

it('is heard at once, or exactly when something hits', () => {
  const take = { begin: 0.1, hit: 0.4 };
  expect(plan(take, {})).toEqual({ wait: 0, from: 0.1 });
  expect(plan(take, { hitIn: 0.5 }).wait).toBeCloseTo(0.2);
  const late = plan(take, { hitIn: 0.1 }); // begins later in the recording
  expect(late.wait).toBe(0);
  expect(late.from).toBeCloseTo(0.3);
});

it('has a file for every take, and uses every file', () => {
  const files = Object.keys(FILES).map((f) => f.slice('./sfx/'.length, -'.flac'.length));
  expect(files.sort()).toEqual(Object.values(TAKES).flat().sort());
});
