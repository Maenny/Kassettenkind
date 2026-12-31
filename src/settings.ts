import type { Facing, ModelId } from './scene/device';

/** How much work the pictures may be. */
export type Graphics = 'auto' | 'high' | 'medium' | 'low';
export type Size = 'S' | 'M' | 'L' | 'XL';

export interface Settings {
  /** Motor speeding up and winding down. */
  tapeEffects: boolean;
  /** Hiss and flutter. Only in CrO2 position, NORMAL is untouched. */
  hiss: boolean;
  /** Position of the tape switch: false is NORMAL, true the retro sound. */
  retro: boolean;
  buttonSounds: boolean;
  /** Two sides with automatic direction change. Off: albums play straight through. */
  autoReverse: boolean;
  /** Desktop only: the player stays above all other windows. */
  onTop: boolean;
  volume: number;
  model: ModelId;
  size: Size;
  graphics: Graphics;
  /** Resting position. Without it every player has its own. */
  facing?: Facing;
}

const DEFAULTS: Settings = { tapeEffects: true, hiss: true, retro: false, buttonSounds: true, autoReverse: true, onTop: false, volume: 0.8, model: 'blue-silver', size: 'M', graphics: 'auto' };

/** Reading and writing can fail in private windows; the player must work anyway. */
export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(`kk:${key}`);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem(`kk:${key}`, JSON.stringify(value)); } catch { /* not remembered */ }
  },
};

export const settings: Settings = { ...DEFAULTS, ...store.get<Partial<Settings>>('settings', {}) };
export const saveSettings = () => store.set('settings', settings);
