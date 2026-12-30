/** A file that can be read in pieces, no matter where it lies. */
export interface FileEntry {
  /** Path below the library folder, always with forward slashes. */
  path: string;
  size: number;
  read(start: number, end: number): Promise<Uint8Array>;
}

/** A mark inside a long recording. `start` in seconds. */
export interface Chapter { start: number; title: string }

export interface Tags {
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  track?: number;
  disc?: number;
  /** Seconds, may be an estimate. */
  duration?: number;
  chapters?: Chapter[];
}

export interface Track {
  file: FileEntry;
  title: string;
  disc: number;
  number: number;
  /** At least two, or none at all. */
  chapters?: Chapter[];
}

export interface Album {
  /** Stable between starts, so positions can be remembered. */
  id: string;
  title: string;
  artist: string;
  tracks: Track[];
  /** The same for all releases of a series. */
  series: string;
  cover: FileEntry | null;
  /** The picture may be wrong, so one inside the audio file is preferred. */
  coverIsGuess: boolean;
  /** Other pictures of the same release. One of them may be the real cassette cover. */
  alternates: FileEntry[];
}

/** What can be chosen on a cassette: its tracks, and the chapters inside long ones. */
export const contents = (album: Album): string[] => album.tracks.flatMap((t) => t.chapters?.map((c) => c.title) ?? [t.title]);
