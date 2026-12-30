import { ALL_FORMATS, AudioBufferSink, CustomSource, Input, type InputAudioTrack } from 'mediabunny';
import type { FileEntry, Tags } from '../library/types';
import { readChapters } from './chapters';

function open(file: FileEntry): Input {
  return new Input({
    formats: ALL_FORMATS,
    source: new CustomSource({
      getSize: () => file.size,
      read: (start, end) => file.read(start, end),
      prefetchProfile: 'fileSystem',
    }),
  });
}

export interface OpenTrack { sink: AudioBufferSink; duration: number; close(): void }

/** Opens a file for playback. Audio is decoded piece by piece, so length does not matter. */
export async function openTrack(file: FileEntry): Promise<OpenTrack> {
  const input = open(file);
  try {
    const track: InputAudioTrack | null = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) throw new Error(`Cannot play ${file.path}`);
    const duration = (await input.getDurationFromMetadata([track])) ?? (await input.computeDuration([track]));
    if (!(duration > 0)) throw new Error(`No audio in ${file.path}`);
    return { sink: new AudioBufferSink(track), duration, close: () => input.dispose() };
  } catch (e) {
    input.dispose();
    throw e;
  }
}

export async function readTags(file: FileEntry): Promise<Tags> {
  const input = open(file);
  try {
    const t = await input.getMetadataTags();
    const duration = await input.getDurationFromMetadata().catch(() => null);
    const chapters = await readChapters(file, t.raw).catch(() => []);
    return {
      title: t.title?.trim(), artist: t.artist?.trim(), album: t.album?.trim(), albumArtist: t.albumArtist?.trim(),
      track: t.trackNumber, disc: t.discNumber, duration: duration ?? undefined, chapters: chapters.length ? chapters : undefined,
    };
  } finally {
    input.dispose();
  }
}

export async function embeddedCover(file: FileEntry): Promise<Blob | null> {
  const input = open(file);
  try {
    const images = (await input.getMetadataTags()).images ?? [];
    const image = images.find((i) => i.kind === 'coverFront') ?? images[0];
    return image ? new Blob([image.data as BlobPart], { type: image.mimeType }) : null;
  } finally {
    input.dispose();
  }
}
