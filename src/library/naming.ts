/** Brings what files, folders, pictures and tags say into one form: `Series - Number - Title`. */
import { fold } from './match';

export interface Episode {
  series?: string;
  number?: number;
  season?: number;
  title?: string;
  /** How many digits the number was written with. */
  digits?: number;
  /** `Name 12 - Title` may be an episode or a band called Blink 182. Others have to confirm it. */
  weak?: boolean;
}

/** Says nothing about what is being heard. */
const EMPTY = /^(?:audio ?)?(?:track|titel|title|spur|audio|teil|part|kapitel|chapter|cd|disc|disk|seite|side|unbekannt\w*|unknown\w*|untitled|unbenannt|file|datei|aufnahme|recording)?[\s\-_.]*\d*$/i;
/** Folders that collect all sorts of things. */
const ANYTHING = /^(?:h(?:ö|oe)r(?:spiele?|b(?:ü|ue)cher|buch)|radio ?plays?|podcasts?|audio ?books?|music|musik|audio|mp3s?|downloads?|(?:neuer? |new )(?:ordner|folder)|media|medien|library|bibliothek|sammlung|collection|kassetten|cassettes?|tapes?|serien?|series|diverse[s]?|various(?: artists?)?|verschiedenes?|misc|sonstiges)$/i;

export const telling = (s?: string): string | undefined =>
  (s && (s.match(/\p{L}/gu)?.length ?? 0) >= 2 && !EMPTY.test(s.trim()) ? s.trim() : undefined);
/** A folder name that can stand for a series. */
export const asSeries = (s?: string) => (telling(s) && !ANYTHING.test(s!.trim()) ? s!.trim() : undefined);

const WORD = '(?:folge|episode|ep|fall|nr|no|vol|volume|band|teil|part|#)';
const EDGE = '\\s\\-–—:.,_#';
const trim = (s = '') => s.replace(new RegExp(`^[${EDGE})\\]]+|[${EDGE}([]+$`, 'g'), '').trim();
const isYear = (n: string) => /^(?:19|20)\d\d$/.test(n);

export const clean = (s: string) => s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

/** Reads series, number and title out of one name. Without a number only the title is returned. */
export function parseEpisode(text: string): Episode {
  const name = clean(text);
  const made = (series: string, digits: string, title: string, weak = false): Episode => ({
    series: telling(trim(series)), number: +digits, digits: digits.length, 
    // After series and number everything is a title, even "1984".
    title: telling(trim(title)) ?? (telling(trim(series)) && !weak ? trim(title) || undefined : undefined), weak,
  });

  const season = name.match(/^(.*?)\bS(\d{1,2})[\s.]?E(\d{1,3})\b(.*)$/i);
  if (season) return { ...made(season[1], season[3], season[4]), season: +season[2] };

  const exact = name.match(/^(.+?)\s+[-–—]\s+(\d{1,4})\s+[-–—]\s+(.+)$/);
  if (exact && !isYear(exact[2])) return made(exact[1], exact[2], exact[3]);

  // "Folge 12", "Episode 3", "#7"
  const word = name.match(new RegExp(`^(|.*?[${EDGE}([])${WORD}\\.?[\\s\\-#]*(\\d{1,4})(?![\\d])(.*)$`, 'i'));
  if (word && !/^\s*(?:von|of|\/)\s*\d/.test(word[3])) {
    // "Symphonie Nr. 5" and "Greatest Hits Vol. 2" are no episodes, "Folge 5" always is one.
    return made(word[1], word[2], word[3], !/(?:folge|episode|#)\.?[\s\-#]*$/i.test(name.slice(0, name.length - word[3].length - word[2].length)));
  }

  // "Series - 01 - Title", "01 - Title", "01. Title"
  const between = name.match(/^(.+?)\s*[-–—]\s+(\d{1,4})(?:\s*[-–—:.]\s*|$)(.*)$/);
  if (between && !isYear(between[2])) return made(between[1], between[2], between[3]);
  const first = name.match(/^(\d{1,4})(?:\s*[-–—:.)]+\s*|\s+)(\D.*)$/);
  if (first && !isYear(first[1]) && (first[1].startsWith('0') || !/^\d+\s+[^\s\-–—:.)]/.test(name))) return made('', first[1], first[2]);

  // "Series 012 - Title", "Series 012 Title", "Series (12) Title"
  const inside = name.match(/^(\D*?\p{L}\D*?)[\s([]+(\d{1,4})(?!\d)[)\]]?(?=$|[\s\-–—:.,])(.*)$/u);
  if (inside && !isYear(inside[2]) && telling(trim(inside[1]))) return made(inside[1], inside[2], inside[3], !inside[2].startsWith('0'));

  return { title: telling(name) };
}

/** Same name, whatever the spelling: capitals, umlauts, spaces and signs do not count. */
export const same = (a = '', b = '') => plain(a) === plain(b);
const plain = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, '');

/** `Series - 01 - Title`. What is missing is left out. */
export function displayName(e: Episode, digits = 2): string {
  const n = e.number === undefined ? '' : e.season !== undefined
    ? `S${String(e.season).padStart(2, '0')}E${String(e.number).padStart(2, '0')}` : String(e.number).padStart(digits, '0');
  return [e.series, n, e.title].filter(Boolean).join(' - ');
}

/** Takes the series off the front of a title: `Erdsee - Der wahre Name`. */
export function withoutSeries(title: string | undefined, series: string | undefined): string | undefined {
  if (!title || !series) return title;
  const m = title.match(/^(.+?)\s*[-–—:]\s+(.+)$/);
  return m && same(m[1], series) ? m[2] : title;
}
