export interface Settings {
  /** Speed ramps, flutter and other tape behaviour. */
  tapeEffects: boolean;
  hiss: boolean;
  buttonSounds: boolean;
  /** Two sides with automatic direction change. Off: albums play straight through. */
  autoReverse: boolean;
  volume: number;
}

const DEFAULTS: Settings = { tapeEffects: true, hiss: true, buttonSounds: true, autoReverse: true, volume: 0.8 };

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
