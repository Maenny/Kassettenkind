import type { WebGLRenderer } from 'three';
import { settings, store, type Graphics } from '../settings';
import { VERSION } from '../version';

export type Level = Exclude<Graphics, 'auto'>;

export interface Quality {
  /** Most picture dots per pixel of the page. */
  ratio: number;
  /** Smoothing of edges in the collection. */
  samples: number;
  /** Side of the shadow picture. 0: a soft spot is painted under each cassette instead. */
  shadow: number;
  /** Second, glossy layer on clear plastic. */
  polish: boolean;
  /** Size of the pictures that are out of focus anyway. */
  soft: number;
}

export const QUALITY: Record<Level, Quality> = {
  high: { ratio: 2, samples: 4, shadow: 2048, polish: true, soft: 1 },
  medium: { ratio: 1.5, samples: 4, shadow: 1024, polish: true, soft: 0.5 },
  low: { ratio: 1, samples: 2, shadow: 0, polish: false, soft: 0.5 },
};
const LEVELS: Level[] = ['high', 'medium', 'low'];

/** What can be known about a computer before anything was drawn. */
export interface Machine { software: boolean; touch: boolean; cores: number; memory: number }

function machine(renderer: WebGLRenderer): Machine {
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return {
    software: /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name),
    touch: matchMedia('(pointer: coarse)').matches,
    cores: navigator.hardwareConcurrency || 8,
    memory: (navigator as { deviceMemory?: number }).deviceMemory ?? 8, // only some browsers tell
  };
}

export function guess({ software, touch, cores, memory }: Machine): Level {
  if (software || memory <= 2 || cores <= 2) return 'low';
  return touch || memory <= 4 || cores <= 4 ? 'medium' : 'high';
}

const FRAMES = 40; // pictures until there is a judgement
const SLOW = 25; // milliseconds from one picture to the next, that is less than 40 per second

/**
 * Finds the level for one of the two views. On Auto it watches how fast the
 * pictures really follow each other while something moves, and goes down when it
 * is too slow. If even the lowest level is no faster, the pictures are not what
 * holds it up (some screens and energy savers only show 30 a second), and the
 * better ones come back.
 */
export class Pace {
  level: Level = 'high';
  private times: number[] = [];
  private results = new Map<Level, number>();
  private goal: Level | null = null;
  private done = true;
  private machine: Machine;

  constructor(private view: 'player' | 'table', of: WebGLRenderer | Machine, private onLevel: (level: Level) => void) {
    this.machine = 'software' in of ? of : machine(of);
    this.choose(settings.graphics, true);
  }

  choose(graphics: Graphics, quietly = false) {
    this.times = [];
    this.results.clear();
    this.goal = null;
    const before = this.level;
    if (graphics === 'auto') {
      const kept = store.get<{ version: string; level: Level; done: boolean } | null>(`pace:${this.view}`, null);
      // A new version may be faster, so it finds out again.
      const known = kept?.version === VERSION && kept.level in QUALITY ? kept : null;
      this.level = known?.level ?? guess(this.machine);
      this.done = known?.done ?? false;
    } else {
      this.level = graphics;
      this.done = true;
    }
    if (!quietly && this.level !== before) this.onLevel(this.level);
  }

  /** Time between two pictures of the same movement. */
  measure(ms: number) {
    if (this.done || this.goal || ms > 500) return; // the window was hidden
    this.times.push(ms);
    if (this.times.length < FRAMES) return;
    const median = this.times.sort((a, b) => a - b)[FRAMES / 2];
    this.times = [];
    this.results.set(this.level, median);
    const lower = LEVELS[LEVELS.indexOf(this.level) + 1];
    const [first, atFirst] = [...this.results][0];
    if (median > SLOW && lower) this.goal = lower;
    else if (median > SLOW && first !== this.level && median > atFirst * 0.85) { this.goal = first; this.done = true; }
    this.keep();
  }

  /** Nothing moves, so a change is not noticed. */
  rest() {
    if (!this.goal) return;
    this.level = this.goal;
    this.goal = null;
    this.keep();
    this.onLevel(this.level);
  }

  private keep() { store.set(`pace:${this.view}`, { version: VERSION, level: this.level, done: this.done && !this.goal }); }
}

/** Whether the surfaces are made smaller, to save memory on the graphics card. */
export function fewPictures(): boolean {
  if (settings.graphics !== 'auto') return settings.graphics === 'low';
  return store.get<{ level?: Level } | null>('pace:player', null)?.level === 'low';
}

/** Dots per pixel of the page. The lowest level also saves some on screens that have no more than one. */
export const dots = (level: Level) => Math.min(devicePixelRatio * (level === 'low' ? 0.8 : 1), QUALITY[level].ratio);
