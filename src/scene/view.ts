import * as THREE from 'three';
import { room } from './light';
import type { ButtonId, Device, Facing } from './device';
import { Meter } from './meter';
import { dots, Pace, QUALITY } from './quality';
import type { Graphics } from '../settings';

export interface ViewOptions {
  /** Set on the desktop: left-dragging the body moves the window. Turning is always on the right button. */
  onMoveWindow?: () => void;
  onButton: (id: ButtonId, phase: ButtonPhase) => void;
  /** Volume knob: positive is louder. */
  onVolume: (change: number) => void;
  onHover: (id: ButtonId | null) => void;
  /** False where the mouse wheel scrolls the page. Then it only counts over the volume wheel. */
  wheelAnywhere?: () => boolean;
  /** Right click on the player without turning it. */
  onMenu?: (x: number, y: number) => void;
  /** Fires with a new silhouette whenever the outline changed. */
  onMask?: (width: number, height: number, solid: Uint8Array) => void;
  /** The side the player shows in its resting position, if one was chosen. */
  facing?: Facing;
  onFacing?: (facing: Facing) => void;
  /** After every picture. */
  onDrawn?: () => void;
  /** True while a drag needs every mouse event. */
  onCapture?: (active: boolean) => void;
}

/** `cancel` means the mouse was released somewhere else. */
export type ButtonPhase = 'down' | 'up' | 'cancel';

export interface Spot { x: number; y: number; side: 'top' | 'left' | 'right' }

const MASK = 96;
const DRAG_THRESHOLD = 4;
/** A tape that only plays is drawn 30 times a second. A little less, the next picture of the screen comes on top. */
const PAUSE = 28;

/** The raycaster also finds hidden parts. */
function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

export class DeviceView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  private ray = new THREE.Raycaster();
  private maskTarget = new THREE.WebGLRenderTarget(MASK, MASK);
  private maskMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private maskDirty = true;
  private frame = 0;
  private last = 0;
  private pause = 0;
  private moved = false;
  private pace: Pace;
  private meter: Meter;
  /** Something lies in front of the player. The reels need not turn then. */
  private covered = false;
  /** The resting position it is turning to. */
  private goal: THREE.Quaternion | null = null;
  private facing: Facing | undefined;
  private drag: { id: number; x: number; y: number; mode: 'pending' | 'rotate' | ButtonId; menu: boolean } | null = null;
  private hovered: ButtonId | null = null;
  /** Nothing is drawn before the light is there, otherwise the player would be black at first. */
  private lit = false;
  /** Shines when the mouse is over the settings lamp. */
  private glow = new THREE.PointLight(0xff3a1c, 0, 6, 1.8);
  private zoom = 1;

  constructor(private canvas: HTMLCanvasElement, private device: Device, private opts: ViewOptions) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.pace = new Pace('player', this.renderer, () => { this.polish(this.device); this.resize(); });
    this.meter = new Meter('player', this.renderer, this.scene, this.pace);
    this.scene.add(device.root);
    device.carry(this.glow);
    this.facing = opts.facing;
    device.root.quaternion.copy(device.homes[this.facing ?? device.facing]);
    device.host = { warm: (o) => this.warm(o), wake: () => this.invalidate() };
    void room(this.renderer, this.scene, 'player').then(() => this.prepare(device)).catch(console.error).then(() => { this.lit = true; this.invalidate(); });

    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    canvas.addEventListener('pointerleave', () => this.hover(null));
    canvas.addEventListener('dblclick', this.home);
    canvas.addEventListener('wheel', (e) => {
      if (this.hovered !== 'volume' && this.opts.wheelAnywhere?.() === false) return;
      e.preventDefault();
      this.opts.onVolume(-Math.sign(e.deltaY) * 0.05);
    }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  /** Gets everything onto the graphics card, so that the first picture is complete and smooth. */
  async prepare(device: Device) {
    device.host = { warm: (o) => this.warm(o), wake: () => this.invalidate() };
    this.polish(device);
    await this.warm(device.root);
  }

  private async warm(root: THREE.Object3D) {
    await this.renderer.compileAsync(root, this.camera, this.scene);
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      for (const map of [m?.map, m?.normalMap, m?.roughnessMap, m?.metalnessMap, m?.aoMap]) if (map?.image) this.renderer.initTexture(map);
    });
  }

  setGraphics(graphics: Graphics) { this.pace.choose(graphics); }

  cover(covered: boolean) { this.covered = covered; this.invalidate(); }

  /** Clear plastic has a second glossy layer, which costs a lot of work. */
  private polish(device: Device) {
    const { polish } = QUALITY[this.pace.level];
    device.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
      if (!m?.isMeshPhysicalMaterial) return;
      m.userData.polish ??= m.clearcoat;
      m.clearcoat = polish ? m.userData.polish : 0;
    });
  }

  /** Puts another player in the same place, turned the same way. */
  setDevice(next: Device) {
    next.root.quaternion.copy(this.device.root.quaternion);
    // Players that stand upright are built lying on their side.
    const quarter = Number(next.upright) - Number(this.device.upright);
    if (quarter) next.root.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (quarter * Math.PI) / 2));
    this.scene.remove(this.device.root);
    this.device.dispose();
    this.device = next;
    this.scene.add(next.root);
    next.carry(this.glow);
    this.goal = null;
    this.maskDirty = true;
    this.invalidate();
  }

  /**
   * Where a button is seen, in pixels of the canvas: the middle of its edge on
   * the side where it is closest to the outline of the player. `null` if it is turned away.
   */
  locate(id: ButtonId): Spot | null {
    const { clientWidth: w, clientHeight: h } = this.canvas, { device, camera } = this;
    if (!w || !h) return null;
    const button = new THREE.Box2(), whole = new THREE.Box2(), p = new THREE.Vector3(), q = new THREE.Vector2();
    device.root.updateWorldMatrix(true, true);
    device.root.traverse((o) => {
      const { geometry } = o as THREE.Mesh;
      if (!geometry || !shown(o)) return;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!, mine = device.buttonOf(o) === id;
      for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(o.matrixWorld).project(camera);
        whole.expandByPoint(q.set(p.x, p.y));
        if (mine) button.expandByPoint(q);
      }
    });
    if (button.isEmpty()) return null;
    const { min, max } = button, middle = button.getCenter(new THREE.Vector2());
    // Other buttons may stand in front of a part of it.
    const seen = [0.5, 0.75, 0.25].some((v) => [0.5, 0.25, 0.75].some((u) => {
      this.ray.setFromCamera(q.set(min.x + (max.x - min.x) * u, min.y + (max.y - min.y) * v), camera);
      const first = this.ray.intersectObject(device.root, true).find((hit) => shown(hit.object));
      return !!first && device.buttonOf(first.object) === id;
    }));
    if (!seen) return null;
    const gaps: [Spot['side'], number][] = [['top', (whole.max.y - max.y) * h], ['left', (min.x - whole.min.x) * w], ['right', (whole.max.x - max.x) * w]];
    const side = gaps.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
    const x = side === 'top' ? middle.x : side === 'left' ? min.x : max.x, y = side === 'top' ? max.y : middle.y;
    return { x: ((x + 1) / 2) * w, y: ((1 - y) / 2) * h, side };
  }

  /** 1 fits in every position. */
  setZoom(zoom: number) { this.zoom = zoom; this.resize(); }

  /** Draws only while something moves, so an idle player costs nothing. */
  invalidate() {
    clearTimeout(this.pause);
    this.pause = 0;
    this.frame ||= requestAnimationFrame(this.tick);
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setPixelRatio(dots(this.pace.level));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Fit the bounding sphere so that no rotation is ever cut off at the window edge.
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const limiting = Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect));
    this.camera.position.z = 8.4 / Math.sin(limiting) / this.zoom;
    this.camera.updateProjectionMatrix();
    this.maskDirty = true;
    this.invalidate();
  }

  private tick = (now: number) => {
    this.frame = 0;
    if (!this.lit) return;
    this.meter.begin(this.last > 0);
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016);
    if (this.moved && this.last) this.pace.measure(now - this.last);
    this.last = now;
    const doing = this.device.update(dt);
    let busy = doing === 'moves';
    if (this.goal) {
      const q = this.device.root.quaternion;
      const home = this.goal;
      q.slerp(home, Math.min(1, dt * 9));
      this.maskDirty = true;
      if (q.angleTo(home) < 0.002) { q.copy(home); this.goal = null; }
      busy = true;
    }
    this.renderer.render(this.scene, this.camera);
    this.opts.onDrawn?.();
    if (this.maskDirty && !this.drag && !this.goal) this.sendMask();
    this.meter.end();
    this.moved = busy;
    if (busy) { this.invalidate(); return; }
    if (!this.drag) this.pace.rest();
    if (doing === 'rests' || this.covered) this.last = 0;
    else if (!this.frame) this.pause = window.setTimeout(() => this.invalidate(), PAUSE - (performance.now() - now));
  };

  private sendMask() {
    this.maskDirty = false;
    if (!this.opts.onMask) return;
    const data = new Uint8Array(MASK * MASK * 4);
    this.scene.overrideMaterial = this.maskMaterial;
    this.renderer.setRenderTarget(this.maskTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.readRenderTargetPixels(this.maskTarget, 0, 0, MASK, MASK, data);
    this.renderer.setRenderTarget(null);
    this.scene.overrideMaterial = null;
    const solid = new Uint8Array(MASK * MASK);
    for (let y = 0; y < MASK; y++) { // WebGL rows start at the bottom
      for (let x = 0; x < MASK; x++) {
        if (!data[((MASK - 1 - y) * MASK + x) * 4 + 3]) continue;
        // One cell wider all around, so that the edges of the keys belong to it as well.
        for (let v = Math.max(0, y - 1); v <= Math.min(MASK - 1, y + 1); v++) solid.fill(1, v * MASK + Math.max(0, x - 1), v * MASK + Math.min(MASK, x + 2));
      }
    }
    this.opts.onMask(MASK, MASK, solid);
  }

  private hit(e: PointerEvent): ButtonId | 'body' | null {
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    this.ray.setFromCamera(p, this.camera);
    const first = this.ray.intersectObject(this.device.root, true).find((h) => shown(h.object));
    return first ? this.device.buttonOf(first.object) ?? 'body' : null;
  }

  private down = (e: PointerEvent) => {
    if (this.drag || (e.button !== 0 && e.button !== 2)) return;
    const target = this.hit(e);
    if (!target) return;
    this.goal = null;
    const mode = e.button === 2 || e.ctrlKey || (e.pointerType === 'touch' && target === 'body') ? 'rotate' : target === 'body' ? 'pending' : target;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, mode, menu: e.button === 2 };
    this.canvas.setPointerCapture(e.pointerId);
    this.opts.onCapture?.(true);
    if (mode !== 'rotate' && mode !== 'pending') this.opts.onButton(mode, 'down');
  };

  private move = (e: PointerEvent) => {
    const d = this.drag;
    if (!d) {
      const t = this.hit(e);
      this.hover(t === 'body' ? null : t);
      this.canvas.style.cursor = t === 'body' ? 'grab' : t ? 'pointer' : 'default';
      return;
    }
    if (e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.mode === 'volume') {
      d.x = e.clientX;
      d.y = e.clientY;
      this.opts.onVolume((dx - dy) * 0.006);
      return;
    }
    if (d.mode !== 'pending' && d.mode !== 'rotate') return;
    if (d.mode === 'pending') {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      if (!this.opts.onMoveWindow) return;
      // The system takes over the mouse from here, so no pointerup will arrive.
      this.end();
      this.opts.onMoveWindow();
      return;
    }
    if (d.menu && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    d.menu = false;
    d.x = e.clientX;
    d.y = e.clientY;
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(dy * 0.009, dx * 0.009, 0));
    this.device.root.quaternion.premultiply(turn).normalize();
    this.maskDirty = true;
    this.invalidate();
  };

  private hover(id: ButtonId | null) {
    if (id === this.hovered) return;
    this.hovered = id;
    this.device.setHover(id);
    this.opts.onHover(id);
    this.invalidate();
  }

  private up = (e: PointerEvent) => {
    if (this.drag?.id !== e.pointerId) return;
    const { mode, menu, x, y } = this.drag;
    this.end();
    if (menu && e.type === 'pointerup') {
      const r = this.canvas.getBoundingClientRect();
      this.opts.onMenu?.(e.clientX - r.left, e.clientY - r.top);
    }
    if (mode === 'rotate' || mode === 'pending') return;
    // A pressed key sinks away from under the mouse, so what lies there now does not
    // matter. Only moving clearly away takes the press back.
    const near = Math.hypot(e.clientX - x, e.clientY - y) < 28;
    this.opts.onButton(mode, e.type === 'pointerup' && (near || this.hit(e) === mode) ? 'up' : 'cancel');
  };

  private end() {
    const d = this.drag;
    this.drag = null;
    if (d && this.canvas.hasPointerCapture(d.id)) this.canvas.releasePointerCapture(d.id);
    this.opts.onCapture?.(false);
    this.invalidate();
  }

  /** Double click: back to the resting position, and from there to the one on the other side. */
  private home = (e: MouseEvent) => {
    if (this.hit(e as PointerEvent) !== 'body') return;
    const { homes, facing } = this.device, now = this.goal ?? this.device.root.quaternion;
    // Standing in one of the two resting positions already, it turns to the other side.
    const at = (['left', 'right'] as const).find((side) => now.angleTo(homes[side]) < 0.05);
    const next = at ? (at === 'left' ? 'right' : 'left') : this.facing ?? facing;
    this.goal = homes[next];
    if (at) { this.facing = next; this.opts.onFacing?.(next); }
    this.invalidate();
  };
}
