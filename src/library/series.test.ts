import { describe, expect, it } from 'vitest';
import { buildAlbums } from './albums';
import type { FileEntry, Tags } from './types';

const file = (path: string): FileEntry => ({ path, size: 1, read: async () => new Uint8Array() });
function series(paths: string[], tags: Record<string, Tags> = {}) {
  const albums = buildAlbums(paths.map(file), new Map(Object.entries(tags)));
  return (part: string) => albums.find((a) => a.tracks.some((t) => t.file.path.includes(part)))!.series;
}

describe('series', () => {
  it('recognises a common artist', () => {
    const of = series(['Kaltfront - Neonregen/01.mp3', 'Kaltfront - Frost/01.mp3', 'Salzburg - Meer/01.mp3']);
    expect(of('Neonregen')).toBe(of('Frost'));
    expect(of('Neonregen')).not.toBe(of('Meer'));
  });
  it('recognises the name before the episode number', () => {
    const of = series(['H/Der Leuchtturm 01 - Nebel.mp3', 'H/Der Leuchtturm 02 - Sturm.mp3', 'X/Gleis 9 - Folge 3.mp3']);
    expect(of('Nebel')).toBe(of('Sturm'));
    expect(of('Nebel')).not.toBe(of('Gleis'));
  });
  it('sees through a number inside the artist', () => {
    const of = series(['a/a.mp3', 'b/b.mp3'], {
      'a/a.mp3': { album: 'Fahrt in den Tod', artist: 'VDI01' }, 'b/b.mp3': { album: 'Mord und Torfschlag', artist: 'VDI02' },
    });
    expect(of('a.mp3')).toBe(of('b.mp3'));
  });
  it('does not lump samplers together', () => {
    const of = series(['a/a.mp3', 'b/b.mp3'], {
      'a/a.mp3': { album: 'Sommerhits', albumArtist: 'Various Artists' }, 'b/b.mp3': { album: 'Krimis', albumArtist: 'Various Artists' },
    });
    expect(of('a.mp3')).not.toBe(of('b.mp3'));
  });
});
