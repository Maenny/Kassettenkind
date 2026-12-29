/** Everything that can be learned from file and folder names alone. */

export interface NameInfo { number?: number; disc?: number; artist?: string; album?: string; title: string }

const clean = (s: string) => s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

export const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
export const dirName = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/** `Folge 12`, `Episode 3`, `Kapitel 1`: names a part, never an artist. */
const PART = /^(?:folge|episode|ep|podcast|sendung|teil|part|kapitel|chapter|track|nr|no|vol|volume|staffel|season)\b\.?\s*#?\d+|^#\d+/i;

/**
 * Understands `01 - Title`, `01 Artist - Title`, `1-03 Title`, `Artist - Album - 01 - Title`
 * and `Artist - Title`.
 */
export function parseFileName(path: string): NameInfo {
  const name = clean(baseName(path).replace(/\.[^.]+$/, ''));

  const full = name.match(/^(.+?) - (.+?) - (\d{1,3}) - (.+)$/);
  if (full) return { artist: full[1], album: full[2], number: +full[3], title: full[4] };

  const part = name.match(PART);
  if (part) return { number: +part[0].match(/\d+$/)![0], title: name };

  const series = name.match(/^(.+?) - (\d{1,3}) - (.+)$/);
  if (series) return { artist: series[1], number: +series[2], title: series[3] };

  const disc = name.match(/^(\d)-(\d{2})[ .)-]+(.+)$/);
  if (disc) return { disc: +disc[1], number: +disc[2], title: disc[3] };

  // "012 - Title" and "03 Title", but not "1984" or "10 Little Piggies": without a
  // separator a number only counts when it starts with a zero or is followed by an artist.
  const numbered = name.match(/^(\d{1,3})(\s*[-.)]+\s*|\s+)(.+)$/);
  if (numbered) {
    const [, digits, separator, rest] = numbered;
    const split = rest.match(/^(.+?) - (.+)$/);
    if (separator.trim() || digits.startsWith('0') || split) {
      return split
        ? { number: +digits, artist: split[1], title: split[2] }
        : { number: +digits, title: rest };
    }
  }

  const pair = name.match(/^(.+?) - (.+)$/);
  if (pair) return { artist: pair[1], title: pair[2] };
  return { title: name };
}

/** `CD1`, `Disc 2`, `Album (CD 1)`: returns the disc number and what is left of the name. */
export function parseDisc(folder: string): { rest: string; disc: number } | null {
  const m = clean(folder).match(/^(.*?)[\s\-(\[,]*\b(?:cd|disc|disk)\s*[-.]?\s*(\d{1,2})\b[)\]]?$/i);
  return m ? { rest: m[1].trim(), disc: +m[2] } : null;
}

/** `Artist - Album (1985)` or `1985 - Album`. */
export function parseFolderName(folder: string): { artist?: string; title: string } {
  const name = clean(folder).replace(/^\(?(?:19|20)\d\d\)?\s*-\s*/, '').replace(/\s*[([](?:19|20)\d\d[)\]]$/, '');
  const m = name.match(/^(.+?) - (.+)$/);
  // "012 - Title" is an episode number, not an artist.
  return m && !/^\d+$/.test(m[1]) && !PART.test(m[1]) ? { artist: m[1], title: m[2] } : { title: name };
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** Sorts "Folge 2" before "Folge 10". */
export const naturalCompare = collator.compare;
