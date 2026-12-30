/** Decides by likelihood which names belong together, for example a picture and a radio play. */

export interface Name { words: string[]; number?: number }

/** Words that say what kind of file it is, not what it is about. */
const NOISE = new Set(('cover covers front frontcover folder artwork art scan scans image img bild mc kassette kassettencover cassette tape jcard hq hd small large thumb kopie copy ' +
  'hoerspiel hoerspiele hoerbuch audio mp3 flac m4a kbps remastered back rueckseite inlay booklet').split(' '));
const FILLER = new Set('der die das den dem des ein eine einen und von vom zu zum zur im in am an auf mit the a of and to on is'.split(' '));
const EPISODE = /^(?:folge|folgen|episode|ep|podcast|sendung|fall|nr|no|vol|volume|band|staffel)$/;

/** Lower case without accents. Umlauts are written out, as many file names do. */
export const fold = (s: string) =>
  s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/a\u0308/g, 'ae').replace(/o\u0308/g, 'oe').replace(/u\u0308/g, 'ue').replace(/[\u0300-\u036f]/g, '');

export function parseName(text: string): Name {
  const tokens = fold(text).match(/[a-z]+|\d+/g) ?? [];
  const words: string[] = [];
  let number: number | undefined;
  let sure = false;
  tokens.forEach((t, i) => {
    if (/^\d+$/.test(t)) {
      const afterWord = i > 0 && EPISODE.test(tokens[i - 1]);
      if (afterWord && !sure) { number = +t; sure = true; }
      else if (t.length <= 3 && number === undefined) number = +t;
      else if (/^(19|20)\d\d$/.test(t) || t.length > 3) return;
    } else if (!NOISE.has(t) && !EPISODE.test(t)) words.push(t);
  });
  return { words: [...new Set(words)], number };
}

/** Same word, or a typo away from it. */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * Words found in nearly every name, such as the name of the series, say little
 * about which episode is meant. Rare words decide. Twice is not nearly every:
 * that is how often the words of one release and its own picture appear.
 */
export function weigher(names: Name[]): (word: string) => number {
  const count = new Map<string, number>();
  for (const n of names) for (const w of n.words) count.set(w, (count.get(w) ?? 0) + 1);
  return (w) => (FILLER.has(w) ? 0.15 : 1) * ((count.get(w) ?? 0) > Math.max(2, names.length * 0.5) ? 0.12 : 1);
}

/** 0 means nothing in common, 1 and more a certain match. The more words agree, the higher. */
export function likeness(a: Name, b: Name, weight: (word: string) => number): number {
  const sum = (words: string[]) => words.reduce((s, w) => s + weight(w), 0);
  const shared = sum(a.words.filter((w) => b.words.some((v) => alike(w, v))));
  const [wa, wb] = [sum(a.words), sum(b.words)];
  const smaller = Math.min(wa, wb), all = wa + wb - shared;
  // Mostly: how much of the shorter name is found in the longer one. A little: how much both agree in total.
  const text = smaller > 0.1 ? 0.65 * Math.min(1, shared / smaller) + 0.35 * Math.min(1, shared / all) : 0;
  // One shared filler word must not count as full agreement.
  const solid = Math.min(1, shared / 0.8);
  const numbers = a.number === undefined || b.number === undefined ? 0 : a.number === b.number ? 0.5 : -0.6;
  return text * solid + numbers;
}

export const LIKELY = 0.45;

/** Finds the best pairs overall: the most certain ones are taken first, each partner is used once. */
export function pair(left: Name[], right: Name[]): Map<number, number> {
  const weight = weigher([...left, ...right]);
  const scores = left.flatMap((a, i) => right.map((b, j) => ({ i, j, s: likeness(a, b, weight) })));
  scores.sort((x, y) => y.s - x.s);
  const result = new Map<number, number>();
  const used = new Set<number>();
  for (const { i, j, s } of scores) {
    if (s < LIKELY) break;
    if (result.has(i) || used.has(j)) continue;
    result.set(i, j);
    used.add(j);
  }
  return result;
}
