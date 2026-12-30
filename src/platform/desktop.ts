import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';

export const isDesktop = '__TAURI_INTERNALS__' in window;

export const desktop = {
  moveWindow: () => void getCurrentWindow().startDragging(),
  setMask: (width: number, height: number, solid: Uint8Array) =>
    void invoke('set_hit_mask', { width, height, solid: Array.from(solid) }),
  setOnTop: (active: boolean) => void invoke('set_on_top', { active }),
  /** The tray menu has the same switch. */
  onTopChanged: (then: (active: boolean) => void) => void listen<boolean>('on-top', (e) => then(e.payload)),
  quit: () => void invoke('quit'),
  setCapture: (active: boolean) => void invoke('set_capture', { active }),
};
