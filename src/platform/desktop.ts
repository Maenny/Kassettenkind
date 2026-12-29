import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

export const isDesktop = '__TAURI_INTERNALS__' in window;

export const desktop = {
  moveWindow: () => void getCurrentWindow().startDragging(),
  setMask: (width: number, height: number, solid: Uint8Array) =>
    void invoke('set_hit_mask', { width, height, solid: Array.from(solid) }),
  quit: () => void invoke('quit'),
  setCapture: (active: boolean) => void invoke('set_capture', { active }),
};
