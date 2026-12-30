// @ts-expect-error Only the tests run in Node.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readTags } from './media';

const file = (name: string) => {
  const data = new Uint8Array(readFileSync(new URL(`./testfiles/${name}`, import.meta.url)));
  return { path: name, size: data.length, read: async (a: number, b: number) => data.slice(a, b) };
};

describe('chapter marks', () => {
  it.each(['chapters.mp3', 'chapters-v23.mp3', 'track-only.m4b', 'list-only.m4b', 'chapters.opus', 'chapters.flac'])('are read from %s', async (name) => {
    const { chapters } = await readTags(file(name));
    expect(chapters?.map((c) => c.title)).toEqual(['Ankunft im Nebel', 'Die Tür – ein Geräusch', 'Rückkehr']);
    chapters!.forEach((c, i) => expect(c.start).toBeCloseTo([0, 1.25, 3.25][i], 1));
  });
});
