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

describe('several radio plays in one folder', () => {
  /** Shows which picture each cassette got. */
  const covers = (paths: string[], tags: Record<string, Tags> = {}) =>
    Object.fromEntries(build(paths, tags).map((a) => [a.title, a.cover?.path.split('/').pop() ?? null]));

  it('matches pictures by title', () => {
    expect(covers([
      'H/Der grüne Reiter.mp3', 'H/Das Geisterschiff.mp3', 'H/Die Schlucht der Wölfe.mp3',
      'H/geisterschiff_cover.jpg', 'H/Schlucht der Woelfe.png', 'H/der-gruene-reiter-front.jpg',
    ])).toEqual({
      'Der grüne Reiter': 'der-gruene-reiter-front.jpg', 'Das Geisterschiff': 'geisterschiff_cover.jpg',
      'Die Schlucht der Wölfe': 'Schlucht der Woelfe.png',
    });
  });

  it('matches pictures by episode number', () => {
    expect(covers([
      'S/Die Bande - Folge 1 - Der Turm.mp3', 'S/Die Bande - Folge 2 - Der See.mp3', 'S/Die Bande - Folge 11 - Das Moor.mp3',
      'S/001.jpg', 'S/002.jpg', 'S/011.jpg',
    ])).toEqual({ 'Folge 1 - Der Turm': '001.jpg', 'Folge 2 - Der See': '002.jpg', 'Folge 11 - Das Moor': '011.jpg' });
  });

  it('trusts the words when only they differ, not the series name', () => {
    expect(covers([
      'S/Die Bande - Der Turm.mp3', 'S/Die Bande - Der See.mp3', 'S/Die Bande - Das Moor.mp3',
      'S/Die Bande - Das Moor (Cover).jpg', 'S/Die Bande - Der Turm (Cover).jpg',
    ])).toEqual({ 'Der Turm': 'Die Bande - Der Turm (Cover).jpg', 'Das Moor': 'Die Bande - Das Moor (Cover).jpg', 'Der See': null });
  });

  it('forgives small typos', () => {
    expect(covers(['H/Das Geisterschif.mp3', 'H/Der Leuchtturm.mp3', 'H/Geisterschiff.jpg', 'H/Leuchturm.jpg']))
      .toEqual({ 'Das Geisterschif': 'Geisterschiff.jpg', 'Der Leuchtturm': 'Leuchturm.jpg' });
  });

  it('keeps the parts of one play together', () => {
    const list = build([
      'S/Folge 1 - Der Turm Teil 1.mp3', 'S/Folge 1 - Der Turm Teil 2.mp3', 'S/Folge 2 - Der See Teil 1.mp3',
      'S/Folge 2 - Der See Teil 2.mp3', 'S/Folge 2.jpg', 'S/Folge 1.jpg',
    ]);
    expect(list.map((a) => [a.title, a.tracks.length, a.cover?.path])).toEqual([
      ['Folge 1 - Der Turm', 2, 'S/Folge 1.jpg'], ['Folge 2 - Der See', 2, 'S/Folge 2.jpg'],
    ]);
  });

  it('keeps long parts of one play together', () => {
    const p = ['S/Der Turm - Teil 1.mp3', 'S/Der Turm - Teil 2.mp3', 'S/Der See.mp3'];
    const list = build(p, Object.fromEntries(p.map((x) => [x, { duration: 2400 }])));
    expect(list.map((a) => [a.title, a.tracks.length])).toEqual([['Der See', 1], ['Der Turm', 2]]);
  });

  it('uses the folder as the name of the series', () => {
    expect(build(['Die Bande/Folge 1 - Der Turm.mp3', 'Die Bande/Folge 2 - Der See.mp3'])[0].artist).toBe('Die Bande');
  });

  it('finds pictures in a folder above', () => {
    expect(covers([
      'S/001 - Der Turm/01.mp3', 'S/001 - Der Turm/02.mp3', 'S/002 - Der See/01.mp3', 'S/002 - Der See/02.mp3',
      'S/Covers/002.jpg', 'S/Covers/Der Turm.jpg',
    ])).toEqual({ '001 - Der Turm': 'Der Turm.jpg', '002 - Der See': '002.jpg' });
  });

  it('gives the last picture to the last cassette, but only as a guess', () => {
    const list = build(['H/Der Turm.mp3', 'H/Der See.mp3', 'H/Das Moor.mp3', 'H/Turm.jpg', 'H/Moor.jpg', 'H/scan0815.jpg']);
    expect(list.find((a) => a.title === 'Der See')).toMatchObject({ cover: { path: 'H/scan0815.jpg' }, coverIsGuess: true });
    expect(list.find((a) => a.title === 'Der Turm')?.coverIsGuess).toBe(false);
  });

  it('keeps a second picture of the same episode as an alternative', () => {
    const list = build(['H/Folge 1 - Der Turm.mp3', 'H/Folge 2 - Der See.mp3', 'H/Folge 1.jpg', 'H/Folge 1 MC.jpg', 'H/Folge 2.jpg']);
    expect([list[0].cover, ...list[0].alternates].map((f) => f?.path).sort()).toEqual(['H/Folge 1 MC.jpg', 'H/Folge 1.jpg']);
    expect(list[1].cover?.path).toBe('H/Folge 2.jpg');
  });

  it('uses a general folder picture only as a guess', () => {
    const list = build(['H/Folge 1 - A.mp3', 'H/Folge 2 - B.mp3', 'H/folder.jpg']);
    expect(list.every((a) => a.cover?.path === 'H/folder.jpg' && a.coverIsGuess)).toBe(true);
  });

  it('does not split a music album because of booklet scans', () => {
    const list = build(['LP/01 - A Song.mp3', 'LP/02 - Another.mp3', 'LP/1.jpg', 'LP/2.jpg', 'LP/front.jpg', 'LP/back.jpg']);
    expect(list).toHaveLength(1);
    expect(list[0].cover?.path).toBe('LP/front.jpg');
  });

  it('adds untagged files to the album they resemble', () => {
    const p = ['D/a.mp3', 'D/b.mp3', 'D/Das Geisterschiff 2.mp3'];
    const list = build(p, { [p[0]]: { album: 'Das Geisterschiff' }, [p[1]]: { album: 'Der Turm' } });
    expect(list.map((a) => [a.title, a.tracks.length])).toEqual([['Das Geisterschiff', 2], ['Der Turm', 1]]);
  });

  it('ignores empty tag titles', () => {
    expect(build(['H/Der Turm.mp3', 'H/Der See.mp3', 'H/Turm.jpg', 'H/See.jpg'], { 'H/Der Turm.mp3': { title: 'Track 01' } })
      .map((a) => a.title)).toContain('Der Turm');
  });
});

/** Everything the instructions recommend must work. */
describe('names as described in the help', () => {
  const covers = (paths: string[]) => Object.fromEntries(build(paths).map((a) => [a.title, a.cover?.path]));

  it('one picture with the name of its recording', () => {
    expect(covers(['Die Nacht am Moor.m4b', 'Die Nacht am Moor.jpg', 'Ohne Bild.mp3'])).toEqual({ 'Die Nacht am Moor': 'Die Nacht am Moor.jpg', 'Ohne Bild': undefined });
  });
  it('a folder for each release', () => {
    expect(covers(['Künstler - Titel/01 - Erster Titel.mp3', 'Künstler - Titel/02 - Zweiter.mp3', 'Künstler - Titel/cover.jpg'])).toEqual({ Titel: 'Künstler - Titel/cover.jpg' });
  });
  it('several episodes in one folder', () => {
    const names = ['Serie 012 - Der Turm', 'Serie 013 - Das Schiff', 'Serie 014 - Die Uhr'];
    const albums = build(names.flatMap((n) => [`Serie/${n}.mp3`, `Serie/${n}.jpg`]));
    expect(albums.map((a) => a.cover?.path)).toEqual(names.map((n) => `Serie/${n}.jpg`));
    expect(new Set(albums.map((a) => a.series)).size).toBe(1);
  });
  it('pictures in a folder called covers, found by number', () => {
    const albums = build(['Serie/Serie 012 - Der Turm.mp3', 'Serie/Serie 013 - Das Schiff.mp3', 'Serie/covers/012.jpg', 'Serie/covers/013.jpg']);
    expect(albums.map((a) => a.cover?.path)).toEqual(['Serie/covers/012.jpg', 'Serie/covers/013.jpg']);
  });
  it('discs in folders', () => {
    const albums = build(['A - B/CD1/01 - Eins.mp3', 'A - B/CD2/01 - Zwei.mp3', 'A - B/cover.jpg']);
    expect(albums).toHaveLength(1);
    expect(albums[0].cover?.path).toBe('A - B/cover.jpg');
  });
});
