import { Mesh, type Scene, type Texture, type WebGLRenderer } from 'three';
import type { Pace } from './quality';

export interface Reading {
  name: string;
  level: string;
  /** Pictures drawn per second. 0 while nothing moves. */
  fps: number;
  /** Longest time between two pictures of a movement, in milliseconds. */
  worst: number;
  /** Time the processor and the graphics card need for a picture, in milliseconds. */
  cpu: number;
  gpu: number | null;
  size: string;
  calls: number;
  triangles: number;
  textures: number;
  /** Estimated from the pictures in the scene, in bytes. */
  textureBytes: number;
  geometries: number;
}

export const meters: Meter[] = [];

/** Watches one of the two views, but only while somebody wants to see the numbers. */
export class Meter {
  private static on = false;
  private frames = 0;
  private spent = 0;
  private worst = 0;
  private began = 0;
  private before = 0;
  private since = performance.now();
  private gpu: number[] = [];
  private gpuLast: number | null = null;
  private waiting: WebGLQuery | null = null;
  private running = false;

  constructor(private name: string, private renderer: WebGLRenderer, private scene: Scene, private pace: Pace) { meters.push(this); }

  static watch(on: boolean) {
    Meter.on = on;
    for (const m of meters) { m.renderer.info.autoReset = !on; m.before = 0; m.read(); }
  }

  private get gl() { return this.renderer.getContext() as WebGL2RenderingContext; }

  /** `follows`: the picture before belongs to the same movement. */
  begin(follows: boolean) {
    if (!Meter.on) return;
    this.began = performance.now();
    if (follows && this.before) this.worst = Math.max(this.worst, this.began - this.before);
    this.before = this.began;
    this.renderer.info.reset(); // a picture may be drawn in several steps
    const { gl } = this, timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!timer) return;
    if (this.waiting && gl.getQueryParameter(this.waiting, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) this.gpu.push(gl.getQueryParameter(this.waiting, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(this.waiting);
      this.waiting = null;
    }
    if (this.waiting) return;
    this.waiting = gl.createQuery();
    if (this.waiting) { gl.beginQuery(timer.TIME_ELAPSED_EXT, this.waiting); this.running = true; }
  }

  end() {
    if (this.running) { this.gl.endQuery(this.gl.getExtension('EXT_disjoint_timer_query_webgl2')!.TIME_ELAPSED_EXT); this.running = false; }
    if (!Meter.on || !this.began) return;
    this.frames++;
    this.spent += performance.now() - this.began;
  }

  /** Everything since the last reading. */
  read(): Reading {
    const now = performance.now(), { info, domElement } = this.renderer, { frames } = this;
    const average = this.gpu.length ? this.gpu.reduce((a, b) => a + b) / this.gpu.length : null;
    if (average !== null) this.gpuLast = average;
    const reading: Reading = {
      name: this.name, level: this.pace.level, fps: (frames * 1000) / Math.max(1, now - this.since), worst: this.worst,
      cpu: frames ? this.spent / frames : 0, gpu: this.gpuLast,
      size: `${domElement.width} × ${domElement.height}`, calls: info.render.calls, triangles: info.render.triangles,
      textures: info.memory.textures, geometries: info.memory.geometries, textureBytes: this.weigh(),
    };
    this.frames = this.spent = this.worst = 0;
    this.gpu = [];
    this.since = now;
    return reading;
  }

  private weigh(): number {
    const images = new Map<unknown, number>();
    this.scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      for (const m of [o.material].flat()) {
        for (const map of Object.values(m) as (Texture | null)[]) {
          const image = map?.isTexture && (map.image as { width: number; height: number } | null);
          if (image) images.set(map.source, image.width * image.height * 4 * (map.generateMipmaps ? 4 / 3 : 1));
        }
      }
    });
    return [...images.values()].reduce((a, b) => a + b, 0);
  }
}
