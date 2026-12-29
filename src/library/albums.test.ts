import { describe, expect, it } from 'vitest';
import { buildAlbums } from './albums';
import { naturalCompare, parseDisc, parseFileName, parseFolderName } from './names';
import type { FileEntry, Tags } from './types';

const file = (path: string): FileEntry => ({ path, size: 1, read: async () => new Uint8Array() });
const build = (paths: string[], tags: Record<string, Tags> = {}) =>
  buildAlbums(paths.map(file), new Map(Object.entries(tags)));

describe('file names', () => {
  it.each([
    ['01 - Der Anfang.mp3', { number: 1, title: 'Der Anfang' }],
    ['03 Intro.mp3', { number: 3, title: 'Intro' }],
    ['07 The Band - A Song.flac', { number: 7, artist: 'The Band', title: 'A Song' }],
    ['The Band - The Album - 04 - A Song.mp3', { artist: 'The Band', album: 'The Album', number: 4, title: 'A Song' }],
    ['2-05 Finale.ogg', { disc: 2, number: 5, title: 'Finale' }],
    ['The Band - A Song.wav', { artist: 'The Band', title: 'A Song' }],
    ['01_kapitel_eins.mp3', { number: 1, title: 'kapitel eins' }],
    ['10 Little Piggies.mp3', { title: '10 Little Piggies' }],
    ['Folge 12 - Der Fall.mp3', { number: 12, title: 'Folge 12 - Der Fall' }],
    ['Die Bande - Folge 7 - Der Fall.mp3', { artist: 'Die Bande', title: 'Folge 7 - Der Fall' }],
    ['Die Bande - 012 - Der Fall.mp3', { artist: 'Die Bande', number: 12, title: 'Der Fall' }],
    ['1984.mp3', { title: '1984' }],
    ['a/b/Plain.mp3', { title: 'Plain' }],
  ])('%s', (name, expected) => expect(parseFileName(name)).toEqual(expected));

  it('reads disc folders', () => {
    expect(parseDisc('CD1')).toEqual({ rest: '', disc: 1 });
    expect(parseDisc('Disc 02')).toEqual({ rest: '', disc: 2 });
    expect(parseDisc('Great Album (CD 2)')).toEqual({ rest: 'Great Album', disc: 2 });
    expect(parseDisc('ABCD 1')).toBeNull();
    expect(parseDisc('Great Album')).toBeNull();
  });

  it('reads album folders', () => {
    expect(parseFolderName('The Band - Great Album (1985)')).toEqual({ artist: 'The Band', title: 'Great Album' });
    expect(parseFolderName('1985 - Great Album')).toEqual({ title: 'Great Album' });
    expect(parseFolderName('012 - Der Fall')).toEqual({ title: '012 - Der Fall' });
    expect(parseFolderName('Folge 3 - Der Fall')).toEqual({ title: 'Folge 3 - Der Fall' });
  });

  it('sorts episodes by number', () => {
    expect(['Folge 10', 'Folge 2', 'Folge 1'].sort(naturalCompare)).toEqual(['Folge 1', 'Folge 2', 'Folge 10']);
  });
});

describe('albums', () => {
  it('makes one album per folder, in track order', () => {
    const [a] = build(['M/The Band - LP/02 - B.mp3', 'M/The Band - LP/01 - A.mp3', 'M/The Band - LP/folder.jpg']);
    expect(a).toMatchObject({ artist: 'The Band', title: 'LP' });
    expect(a.tracks.map((t) => t.title)).toEqual(['A', 'B']);
    expect(a.cover?.path).toBe('M/The Band - LP/folder.jpg');
  });

  it('merges disc folders and finds a cover beside them', () => {
    const list = build(['X/CD2/01 - C.mp3', 'X/CD1/01 - A.mp3', 'X/CD1/02 - B.mp3', 'X/cover.png']);
    expect(list).toHaveLength(1);
    expect(list[0].tracks.map((t) => t.title)).toEqual(['A', 'B', 'C']);
    expect(list[0].cover?.path).toBe('X/cover.png');
  });

  it('merges sibling folders named after their disc', () => {
    expect(build(['X CD1/01 - A.mp3', 'X CD2/01 - B.mp3'])).toHaveLength(1);
  });

  it('prefers tags over names', () => {
    const [a] = build(['x/01 - a.mp3'], { 'x/01 - a.mp3': { title: 'Real', album: 'Real Album', artist: 'Real Band' } });
    expect(a).toMatchObject({ title: 'Real Album', artist: 'Real Band' });
    expect(a.tracks[0].title).toBe('Real');
  });

  it('makes a cassette of every long episode', () => {
    const p = ['Pod/Folge 2.mp3', 'Pod/Folge 10.mp3'];
    const list = build(p, { [p[0]]: { duration: 3000, album: 'Pod' }, [p[1]]: { duration: 3600, album: 'Pod' } });
    expect(list.map((a) => a.title)).toEqual(['Folge 2', 'Folge 10']);
  });

  it('keeps an album together when only some tracks are long', () => {
    const p = ['LP/1 - a.mp3', 'LP/2 - b.mp3'];
    expect(build(p, { [p[0]]: { duration: 3000 }, [p[1]]: { duration: 200 } })).toHaveLength(1);
  });

  it('sorts a mixed folder by album tag', () => {
    const p = ['dl/a.mp3', 'dl/b.mp3', 'dl/c.mp3'];
    const list = build(p, { [p[0]]: { album: 'One' }, [p[1]]: { album: 'Two' }, [p[2]]: { album: 'one' } });
    expect(list.map((a) => a.tracks.length).sort()).toEqual([1, 2]);
  });

  it('treats loose files in the library folder as single cassettes', () => {
    expect(build(['a.mp3', 'b.mp3'])).toHaveLength(2);
  });

  it('ignores other files and hidden ones', () => {
    expect(build(['x/readme.txt', 'x/._01 - a.mp3', 'x/cover.jpg'])).toHaveLength(0);
  });

  it('has unique ids', () => {
    const list = build(['a.mp3', 'x/a.mp3', 'y/a.mp3']);
    expect(new Set(list.map((a) => a.id)).size).toBe(3);
  });
});
