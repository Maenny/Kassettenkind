import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Device } from './device';

export interface ViewOptions {
  /** Set on the desktop: left-dragging the body moves the window. Otherwise it rotates. */
  onMoveWindow?: () => void;
  onPlay: () => void;
  onOff: () => void;
  /** Fires with a new silhouette whenever the outline changed. */
  onMask?: (width: number, height: number, solid: Uint8Array) => void;
  /** True while a drag needs every mouse event. */
  onCapture?: (active: boolean) => void;
}

const MASK = 96;
const DRAG_THRESHOLD = 4;
const HOME = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, -0.38, 0.03));

export class DeviceView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  private ray = new THREE.Raycaster();
  private maskTarget = new THREE.WebGLRenderTarget(MASK, MASK);
  private maskMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private maskDirty = true;
  private frame: { host: Window; id: number } | null = null;
  private last = 0;
  private goingHome = false;
  private drag: { id: number; x: number; y: number; mode: 'pending' | 'rotate' | 'play' | 'off' } | null = null;
  private observer: ResizeObserver | null = null;

  constructor(private canvas: HTMLCanvasElement, private device: Device, private opts: ViewOptions) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight(0xfff0dc, 1.5);
    key.position.set(-6, 10, 12);
    this.scene.add(key, device.root);
    device.root.quaternion.copy(HOME);

    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    canvas.addEventListener('dblclick', this.home);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.attach();
  }

  /** Call after the canvas moved to another window (mini player). */
  attach() {
    // Frames must come from the window that shows the canvas: a hidden tab stops ticking.
    if (this.frame) this.frame.host.cancelAnimationFrame(this.frame.id);
    this.frame = null;
    this.drag = null;
    this.observer?.disconnect();
    const Observer = (this.host as Window & typeof globalThis).ResizeObserver;
    this.observer = new Observer(() => this.resize());
    this.observer.observe(this.canvas);
    this.resize();
  }

  /** Draws only while something moves, so an idle player costs nothing. */
  invalidate() {
    if (this.frame) return;
    const host = this.host;
    this.frame = { host, id: host.requestAnimationFrame(this.tick) };
  }

  private get host(): Window { return this.canvas.ownerDocument.defaultView ?? window; }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(this.host.devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Fit the bounding sphere so that no rotation is ever cut off at the window edge.
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const limiting = Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect));
    this.camera.position.z = 8.4 / Math.sin(limiting);
    this.camera.updateProjectionMatrix();
    this.maskDirty = true;
    this.invalidate();
  }

  private tick = (now: number) => {
    this.frame = null;
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016);
    this.last = now;
    let busy = this.device.update(dt);
    if (this.goingHome) {
      const q = this.device.root.quaternion;
      q.slerp(HOME, Math.min(1, dt * 9));
      this.maskDirty = true;
      if (q.angleTo(HOME) < 0.002) { q.copy(HOME); this.goingHome = false; }
      busy = true;
    }
    this.renderer.render(this.scene, this.camera);
    if (this.maskDirty && !this.drag && !this.goingHome) this.sendMask();
    if (busy) this.invalidate(); else this.last = 0;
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
      for (let x = 0; x < MASK; x++) solid[y * MASK + x] = data[((MASK - 1 - y) * MASK + x) * 4 + 3] ? 1 : 0;
    }
    this.opts.onMask(MASK, MASK, solid);
  }

  private hit(e: PointerEvent): 'play' | 'off' | 'body' | null {
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    this.ray.setFromCamera(p, this.camera);
    const first = this.ray.intersectObject(this.device.root, true)[0];
    if (!first) return null;
    if (first.object === this.device.playButton) return 'play';
    return first.object === this.device.offButton ? 'off' : 'body';
  }

  private down = (e: PointerEvent) => {
    if (this.drag || (e.button !== 0 && e.button !== 2)) return;
    const target = this.hit(e);
    if (!target) return;
    this.goingHome = false;
    const mode = e.button === 2 || e.ctrlKey ? 'rotate' : target === 'body' ? 'pending' : target;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, mode };
    this.canvas.setPointerCapture(e.pointerId);
    this.opts.onCapture?.(true);
    if (mode === 'play') this.opts.onPlay();
    if (mode === 'off') this.pressOff(true);
  };

  private move = (e: PointerEvent) => {
    const d = this.drag;
    if (!d) {
      const t = this.hit(e);
      this.canvas.style.cursor = t === 'body' ? 'grab' : t ? 'pointer' : 'default';
      return;
    }
    if (e.pointerId !== d.id || d.mode === 'play' || d.mode === 'off') return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.mode === 'pending') {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      if (this.opts.onMoveWindow) {
        // The system takes over the mouse from here, so no pointerup will arrive.
        this.end();
        this.opts.onMoveWindow();
        return;
      }
      d.mode = 'rotate';
    }
    d.x = e.clientX;
    d.y = e.clientY;
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(dy * 0.009, dx * 0.009, 0));
    this.device.root.quaternion.premultiply(turn).normalize();
    this.maskDirty = true;
    this.invalidate();
  };

  private up = (e: PointerEvent) => {
    if (this.drag?.id !== e.pointerId) return;
    const { mode } = this.drag;
    this.end();
    if (mode !== 'off') return;
    this.pressOff(false);
    // Acts on release, so an accidental press can be undone by sliding off the button.
    if (e.type === 'pointerup' && this.hit(e) === 'off') this.opts.onOff();
  };

  private pressOff(down: boolean) {
    this.device.setOffPressed(down);
    this.invalidate();
  }

  private end() {
    const d = this.drag;
    this.drag = null;
    if (d && this.canvas.hasPointerCapture(d.id)) this.canvas.releasePointerCapture(d.id);
    this.opts.onCapture?.(false);
    this.invalidate();
  }

  private home = (e: MouseEvent) => {
    if (this.hit(e as PointerEvent) !== 'body') return;
    this.goingHome = true;
    this.invalidate();
  };
}
