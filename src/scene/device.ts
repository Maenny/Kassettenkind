import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HAND_FONT, LOGO_FONT, handwritten } from '../fonts';
import { VERSION } from '../version';
import blueSilver from './models/blue-silver.glb?url';

export type ButtonId = 'rew' | 'play' | 'ff' | 'stop' | 'eject' | 'flip' | 'volume' | 'off' | 'settings' | 'tone';

/** What the tape is doing, so that reels and arrow can show it. */
export interface TapeLook { rate: number; progress: number; sideB: boolean }

export interface CassetteLook { id: string; title: string; side: string }

/** A player model from Blender, brought to life. 1 unit = 1 cm. See models/ for how it is made. */
export interface Device {
  root: THREE.Group;
  buttonOf(o: THREE.Object3D): ButtonId | null;
  setPressed(id: ButtonId, on: boolean): void;
  /**
   * Shows a cassette. A different one is changed through the open door.
   * Returns the milliseconds until the door is closed again.
   */
  setCassette(look: CassetteLook | null): number;
  setTape(look: TapeLook): void;
  setVolume(v: number): void;
  setHover(id: ButtonId | null): void;
  /** Advances animations. Returns true while something is still moving. */
  update(dt: number): boolean;
}

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

class Print {
  readonly mesh: THREE.Mesh;
  private canvas = document.createElement('canvas');
  private map: THREE.CanvasTexture;

  constructor(w: number, h: number, draw?: Draw) {
    const px = 128; // texture pixels per cm
    this.canvas.width = Math.round(w * px);
    this.canvas.height = Math.round(h * px);
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 8;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: this.map, transparent: true, roughness: 0.6 }),
    );
    if (draw) this.draw(draw);
  }

  draw(draw: Draw) {
    const c = this.canvas.getContext('2d')!;
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    draw(c, this.canvas.width, this.canvas.height);
    this.map.needsUpdate = true;
  }
}

/** Writes text as large as fits, so long titles shrink instead of overflowing. */
function fitText(c: CanvasRenderingContext2D, text: string, font: string, size: number, maxW: number, x: number, y: number) {
  c.font = `${size}px ${font}`;
  const scale = Math.min(1, maxW / Math.max(1, c.measureText(text).width));
  c.font = `${size * scale}px ${font}`;
  c.fillText(text, x, y);
}

/** Splits long titles into two balanced lines. */
function twoLines(text: string): string[] {
  if (text.length < 24 || !text.includes(' ')) return [text];
  const words = text.split(' ');
  let best = 1, diff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
    if (d < diff) { diff = d; best = i; }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

function haloTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

const KEYS: Partial<Record<string, ButtonId>> = {
  btn_rew: 'rew', btn_play: 'play', btn_ff: 'ff', btn_stop: 'stop', btn_eject: 'eject', btn_off: 'off',
  btn_flip: 'flip', volume: 'volume', slider: 'tone', lamp: 'settings',
};
/** How far each control travels when pressed. */
const TRAVEL: Partial<Record<ButtonId, [axis: 'x' | 'y' | 'z', distance: number]>> = {
  flip: ['z', -0.14], tone: ['y', 1.0], settings: ['x', -0.05],
};

// Places every model has to provide, in centimetres.
const DOOR_X = 1.11, HUB_Y = -0.6;
const HUB = 0.78, FULL = 2.3; // radius of an empty and of a full reel
const OPEN = 0.52; // angle of the open door

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

export async function createDevice(): Promise<Device> {
  const { scene } = await new GLTFLoader().loadAsync(blueSilver);
  const root = new THREE.Group();
  root.add(scene);
  root.updateMatrixWorld(true);
  const part = (name: string) => {
    const o = scene.getObjectByName(name);
    if (!o) throw new Error(`The model has no part "${name}"`);
    return o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  };
  scene.traverse((o) => {
    const m = (o as typeof o & { material?: THREE.MeshStandardMaterial }).material;
    for (const map of [m?.map, m?.normalMap, m?.roughnessMap]) if (map) map.anisotropy = 8;
  });

  // Everything that swings with the door hangs on it.
  const door = new THREE.Group();
  door.position.copy(part('door').position);
  scene.add(door);
  door.updateMatrixWorld(true);
  const tape = new THREE.Group();
  door.add(tape);
  door.attach(part('door'));
  door.attach(part('glass'));
  for (const name of ['cassette', 'pack_l', 'pack_r', 'hub_l', 'hub_r']) tape.attach(part(name));
  const print = (w: number, h: number, x: number, y: number, z: number, parent: THREE.Object3D, draw?: Draw) => {
    const p = new Print(w, h, draw);
    p.mesh.position.set(x, y, z);
    root.add(p.mesh);
    p.mesh.updateMatrixWorld(true);
    parent.attach(p.mesh);
    return p;
  };

  part('glass').material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.09, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false,
  });

  // The paper label is wider than the window, so the writing keeps to the visible part.
  const label = print(8.8, 1.75, DOOR_X, 1.2, 0.95, tape);
  print(2.2, 0.5, DOOR_X, HUB_Y, 0.95, tape, (c, w, h) => { // scale between the reels
    c.fillStyle = 'rgb(240 236 224 / .75)';
    for (let i = 0; i < 9; i++) c.fillRect(w * (0.04 + i * 0.115), i % 4 ? h * 0.25 : 0, w * 0.012, i % 4 ? h * 0.5 : h);
  });
  const arrow = print(0.95, 0.52, DOOR_X, 2.02, 1.6, door, (c, w, h) => {
    c.strokeStyle = '#f1ead8';
    c.lineWidth = h * 0.085;
    c.lineJoin = 'round';
    c.beginPath();
    const p: [number, number][] = [[0.08, 0.34], [0.58, 0.34], [0.58, 0.1], [0.93, 0.5], [0.58, 0.9], [0.58, 0.66], [0.08, 0.66]];
    p.forEach(([x, y], i) => (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h)));
    c.closePath();
    c.stroke();
  }).mesh;

  // Type plate on the back. The serial number is the version of the program.
  const plate = new Print(6.1, 2.3, (c, w, h) => {
    c.fillStyle = 'rgb(24 25 29 / .88)';
    fitText(c, 'KASSETTENKIND', LOGO_FONT, h * 0.3, w * 0.86, w / 2, h * 0.24);
    fitText(c, 'PORTABLE CASSETTE PLAYER', 'sans-serif', h * 0.11, w * 0.86, w / 2, h * 0.49);
    fitText(c, `SERIAL NO. ${VERSION}`, 'sans-serif', h * 0.19, w * 0.86, w / 2, h * 0.76);
  }).mesh;
  plate.position.set(0, 0.55, -1.642);
  plate.rotation.y = Math.PI;
  root.add(plate);

  // ---- Controls
  interface Control { mesh: THREE.Object3D; axis: 'x' | 'y' | 'z'; up: number; down: number; on: boolean }
  const controls = new Map<ButtonId, Control>();
  const owner = new Map<THREE.Object3D, ButtonId>();
  for (const [name, id] of Object.entries(KEYS) as [string, ButtonId][]) {
    const mesh = part(name);
    owner.set(mesh, id);
    if (id === 'volume') continue;
    const [axis, distance] = TRAVEL[id] ?? ['y', -0.3];
    controls.set(id, { mesh, axis, up: mesh.position[axis], down: mesh.position[axis] + distance, on: false });
  }
  const wheel = part('volume');

  const lamp = part('lamp');
  const glow = new THREE.MeshStandardMaterial({ color: 0x8f100c, emissive: 0xff2414, emissiveIntensity: 0.22, roughness: 0.2 });
  lamp.material = glow;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture(), color: 0xff3a20, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(3.4);
  halo.position.copy(lamp.position).add(new THREE.Vector3(0.45, 0, 0));
  halo.visible = false;
  halo.raycast = () => {};
  root.add(halo);
  // The lamp is small, so its surroundings count as well.
  const around = new THREE.Mesh(
    new THREE.CylinderGeometry(0.66, 0.66, 0.2, 20).rotateZ(Math.PI / 2),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  );
  around.position.copy(lamp.position);
  root.add(around);
  owner.set(around, 'settings');
  let hover = 0, hoverGoal = 0;

  // ---- Reels
  const reels = (['l', 'r'] as const).map((side) => {
    const pack = part(`pack_${side}`);
    const position = pack.geometry.getAttribute('position') as THREE.BufferAttribute;
    return { hub: part(`hub_${side}`), position, original: position.array.slice(), radius: 0 };
  });
  let look: TapeLook = { rate: 0, progress: 0, sideB: false };
  const wind = () => {
    // The wound area moves from one reel to the other, not the radius.
    const area = (p: number) => Math.sqrt(HUB ** 2 + (FULL ** 2 - HUB ** 2) * p);
    [area(1 - look.progress), area(look.progress)].forEach((r, i) => {
      const reel = reels[i];
      if (Math.abs(reel.radius - r) < 0.004) return;
      reel.radius = r;
      for (let v = 0; v < reel.position.count; v++) { // only the outer edge grows, the hole stays
        const x = reel.original[v * 3], y = reel.original[v * 3 + 1];
        const k = Math.hypot(x, y) > 0.7 ? r : 1;
        reel.position.setXY(v, x * k, y * k);
      }
      reel.position.needsUpdate = true;
    });
  };
  wind();

  // ---- Changing cassettes
  const tapeMaterials = new Set<THREE.MeshStandardMaterial>();
  tape.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) tapeMaterials.add(m as THREE.MeshStandardMaterial); });
  let shown: CassetteLook | null = null;
  let change: { start: number; next: CassetteLook | null; out: number; into: number; end: number; swapped: boolean } | null = null;
  const place = (away: number) => { // 0 lies in the player, 1 is gone
    tape.position.y = away * 5.2;
    tape.visible = away < 1;
    for (const m of tapeMaterials) {
      const opacity = 1 - smooth(clamp01((away - 0.35) / 0.65));
      const solid = opacity >= 1 && !m.map;
      if (m.transparent === solid) { m.transparent = !solid; m.needsUpdate = true; }
      m.opacity = opacity;
    }
  };
  place(1);

  const write = (info: CassetteLook) => label.draw((c, w, h) => {
    c.fillStyle = '#e9e0c8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgb(70 100 130 / .4)';
    for (const y of [0.62, 0.93]) c.fillRect(0, h * y, w, 2);
    const x0 = w * 0.08, x1 = w * 0.92, top = h * 0.37, high = h * 0.58; // visible through the window
    let left = x0;
    if (info.side) {
      const box = high * 0.95;
      c.fillStyle = '#c33a2b';
      c.fillRect(x0, top, box, high);
      c.fillStyle = '#f1ead8';
      fitText(c, info.side, LOGO_FONT, high * 0.72, box, x0 + box / 2, top + high * 0.54);
      left += box;
    }
    c.fillStyle = '#1d1f33';
    const lines = twoLines(handwritten(info.title));
    lines.forEach((line, i) => fitText(
      c, line, HAND_FONT, high * (lines.length > 1 ? 0.56 : 0.86), (x1 - left) * 0.94,
      left + (x1 - left) / 2, top + high * (lines.length > 1 ? 0.27 + i * 0.47 : 0.52),
    ));
  });

  return {
    root,
    buttonOf: (o) => owner.get(o) ?? null,
    setPressed(id, on) { const c = controls.get(id); if (c) c.on = on; },
    setCassette(info) {
      const target = change ? change.next : shown;
      if (info?.id === target?.id) {
        if (info && change && !change.swapped) change.next = info;
        else if (info) { shown = info; write(info); }
        return 0;
      }
      if (change && !change.swapped) { // chosen anew while the door is still opening
        change.next = info;
        change.into = info ? 0.45 : 0.01;
        change.end = 0.6 + change.out + change.into;
        return change.end * 1000 - (performance.now() - change.start);
      }
      const out = shown ? 0.42 : 0.01, into = info ? 0.45 : 0.01;
      change = { start: performance.now(), next: info, out, into, end: 0.3 + out + into + 0.3, swapped: false };
      return change.end * 1000;
    },
    setTape(next) {
      look = next;
      arrow.rotation.z = look.sideB ? Math.PI : 0;
      if (!change) wind();
    },
    setHover(id) { hoverGoal = id === 'settings' ? 1 : 0; },
    setVolume(v) { wheel.rotation.z = 1.2 - v * 2.4; },
    update(dt) {
      let moving = false;
      for (const c of controls.values()) {
        const goal = c.on ? c.down : c.up;
        const p = c.mesh.position;
        p[c.axis] += (goal - p[c.axis]) * Math.min(1, dt * 28);
        if (Math.abs(goal - p[c.axis]) < 0.002) p[c.axis] = goal;
        else moving = true;
      }
      if (hover !== hoverGoal) {
        hover += (hoverGoal - hover) * Math.min(1, dt * 14);
        if (Math.abs(hoverGoal - hover) < 0.01) hover = hoverGoal;
        glow.emissiveIntensity = 0.22 + hover * 2.6;
        halo.material.opacity = hover * 0.75;
        halo.visible = hover > 0;
        moving = true;
      }
      if (change) {
        // Follows the clock, so sound and picture stay together on slow computers as well.
        const t = (performance.now() - change.start) / 1000;
        const { out, into, end } = change;
        door.rotation.x = OPEN * (smooth(clamp01(t / 0.3)) - smooth(clamp01((t - (end - 0.3)) / 0.3)));
        const swap = 0.25 + out;
        if (t >= swap && !change.swapped) {
          change.swapped = true;
          shown = change.next;
          if (shown) write(shown);
          wind();
        }
        if (!change.swapped) place(shown ? smooth(clamp01((t - 0.25) / out)) : 1);
        else place(shown ? 1 - smooth(clamp01((t - swap) / into)) : 1);
        if (t >= end) change = null;
        moving = true;
      }
      // Tape speed is the same everywhere, so the fuller reel turns slower.
      const way = (look.sideB ? 1 : -1) * look.rate * dt * 2.6;
      for (const r of reels) r.hub.rotation.z += Math.max(-0.45, Math.min(0.45, way / r.radius));
      return moving || look.rate !== 0;
    },
  };
}
