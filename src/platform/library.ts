import { invoke } from '@tauri-apps/api/core';
import type { FileEntry } from '../library/types';
import { isAudio, isImage } from '../library/albums';
import { isDesktop } from './desktop';

export interface Library {
  name: string;
  files: FileEntry[];
  /** Only the list from last time. The files can be read after `unlock`. */
  locked?: boolean;
}

/** Where music comes from: the program reads folders itself, browsers hand them out. */
export interface LibraryAccess {
  /** Lets the user choose a folder. `null` when cancelled. */
  choose(): Promise<Library | null>;
  /** The folder of last time. */
  restore(): Promise<Library | null>;
  /** Reads the same folder again, also after a locked one. Must be called from a click. */
  unlock(): Promise<Library | null>;
}

const wanted = (path: string) => isAudio(path) || isImage(path);

const fromFile = (path: string, file: File): FileEntry => ({
  path,
  size: file.size,
  read: async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer()),
});

// ---- Browsers -------------------------------------------------------------

interface DirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission(o: { mode: 'read' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'read' }): Promise<PermissionState>;
}

const pickDirectory = () =>
  (window as unknown as { showDirectoryPicker?: (o: object) => Promise<DirectoryHandle> }).showDirectoryPicker;

async function walk(dir: DirectoryHandle, prefix = ''): Promise<FileEntry[]> {
  const jobs: Promise<FileEntry[]>[] = [];
  for await (const h of dir.values()) {
    const path = prefix + h.name;
    if (h.kind === 'directory') jobs.push(walk(h as DirectoryHandle, `${path}/`));
    else if (wanted(path)) {
      // Unreadable files are left out instead of stopping the search.
      jobs.push((h as FileSystemFileHandle).getFile().then((f) => [fromFile(path, f)], () => []));
    }
  }
  return (await Promise.all(jobs)).flat();
}

/** Folder handles can only be kept in IndexedDB. */
function database<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const open = indexedDB.open('kassettenkind', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('handles');
    open.onerror = () => resolve(null);
    open.onsuccess = () => {
      const request = run(open.result.transaction('handles', mode).objectStore('handles'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    };
  });
}

/** Keeps the names and sizes of all files, so that the collection can be shown before the folder is open again. */
async function remember(library: Library): Promise<Library> {
  await database('readwrite', (s) => s.put({ name: library.name, files: library.files.map((f) => [f.path, f.size]) }, 'listing'));
  return library;
}

async function remembered(): Promise<Library | null> {
  const list = await database<{ name: string; files: [string, number][] }>('readonly', (s) => s.get('listing'));
  const read = () => Promise.reject(new Error('The folder is not open yet'));
  return list ? { name: list.name, locked: true, files: list.files.map(([path, size]) => ({ path, size, read })) } : null;
}

/** Firefox and Safari only hand out folders for one visit. */
function chooseWithInput(): Promise<Library | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const list = [...(input.files ?? [])];
      const name = list[0]?.webkitRelativePath.split('/')[0] ?? '';
      const files = list
        .map((f) => fromFile(f.webkitRelativePath.slice(name.length + 1), f))
        .filter((f) => wanted(f.path));
      resolve(list.length ? remember({ name, files }) : null);
    });
    input.click();
  });
}

const web: LibraryAccess = {
  async choose() {
    const pick = pickDirectory();
    if (!pick) return chooseWithInput();
    void navigator.storage?.persist?.(); // asks for nothing in the browsers that get here
    try {
      const dir = await pick.call(window, { id: 'library', mode: 'read' });
      await database('readwrite', (s) => s.put(dir, 'library'));
      return remember({ name: dir.name, files: await walk(dir) });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      throw e;
    }
  },
  async restore() {
    const dir = await database<DirectoryHandle>('readonly', (s) => s.get('library'));
    if (dir && (await dir.queryPermission({ mode: 'read' })) === 'granted') return remember({ name: dir.name, files: await walk(dir) });
    return remembered();
  },
  async unlock() {
    const dir = await database<DirectoryHandle>('readonly', (s) => s.get('library'));
    if (!dir) return chooseWithInput();
    return (await dir.requestPermission({ mode: 'read' })) === 'granted' ? remember({ name: dir.name, files: await walk(dir) }) : null;
  },
};

// ---- Desktop --------------------------------------------------------------

interface Listing { name: string; files: { path: string; size: number }[] }

/** A file in the chosen folder, read by the program. */
export const desktopFile = ({ path, size }: { path: string; size: number }): FileEntry => ({
  path,
  size,
  read: async (start, end) => new Uint8Array(await invoke<ArrayBuffer>('read_file', { path, start, end: Math.min(end, size) })),
});

async function desktopCall(command: string): Promise<Library | null> {
  const list = await invoke<Listing | null>(command);
  return list && { name: list.name, files: list.files.filter((f) => wanted(f.path)).map(desktopFile) };
}

const desktopAccess: LibraryAccess = {
  choose: () => desktopCall('choose_library'),
  restore: () => desktopCall('last_library'),
  unlock: () => desktopCall('last_library'),
};

export const libraryAccess = isDesktop ? desktopAccess : web;
