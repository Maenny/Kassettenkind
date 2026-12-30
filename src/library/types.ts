/** A file that can be read in pieces, no matter where it lies. */
export interface FileEntry {
  /** Path below the library folder, always with forward slashes. */
  path: string;
  size: number;
  read(start: number, end: number): Promise<Uint8Array>;
}

export interface Tags {
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  track?: number;
  disc?: number;
  /** Seconds, may be an estimate. */
  duration?: number;
}

export interface Track {
  file: FileEntry;
  title: string;
  disc: number;
  number: number;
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
