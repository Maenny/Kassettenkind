import { beforeEach, describe, expect, it, vi } from 'vitest';

const kept = new Map<string, string>();
vi.stubGlobal('window', {});
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
vi.stubGlobal('__VERSION__', 'test');
vi.stubGlobal('__DOWNLOAD_SIZE__', '');
vi.mock('../platform/desktop', () => ({ isDesktop: true }));
const { guess, Pace } = await import('./quality');

const good = { software: false, touch: false, cores: 12, memory: 8 };
/** Plays movements on a computer that needs the given time for a picture. */
function play(pace: InstanceType<typeof Pace>, time: Record<string, number>, movements = 6) {
  for (let i = 0; i < movements; i++) { for (let n = 0; n < 40; n++) pace.measure(time[pace.level]); pace.rest(); }
}

describe('quality', () => {
  beforeEach(() => kept.clear());

  it('guesses from what is known', () => {
    expect(guess(good)).toBe('high');
    expect(guess({ ...good, touch: true })).toBe('medium');
    expect(guess({ ...good, software: true })).toBe('low');
  });
  it('stays high when pictures come fast', () => {
    const pace = new Pace('player', good, () => {});
    play(pace, { high: 16.7 });
    expect(pace.level).toBe('high');
  });
  it('goes down only as far as needed, and only at rest', () => {
    const seen: string[] = [], pace = new Pace('player', good, (l) => seen.push(l));
    for (let n = 0; n < 60; n++) pace.measure(50);
    expect(pace.level).toBe('high');
    play(pace, { high: 50, medium: 20 });
    expect(seen).toEqual(['medium']);
  });
  it('comes back when less work does not help', () => {
    const pace = new Pace('player', good, () => {});
    play(pace, { high: 33.3, medium: 33.3, low: 33.3 });
    expect(pace.level).toBe('high');
  });
  it('stays low on a computer that is slow everywhere', () => {
    const pace = new Pace('player', good, () => {});
    play(pace, { high: 200, medium: 120, low: 60 });
    expect(pace.level).toBe('low');
  });
  it('remembers the result, and leaves a chosen level alone', () => {
    play(new Pace('player', good, () => {}), { high: 50, medium: 20 });
    const next = new Pace('player', good, () => {});
    expect(next.level).toBe('medium');
    next.choose('high');
    play(next, { high: 200 });
    expect(next.level).toBe('high');
  });
});
