import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LOGO_FONT } from '../fonts';
import { label as paperLabel, styleOf, type LabelColors } from '../tapes/art';
import { VERSION } from '../version';
import { cassetteKit, clearPlastic, makeTape, reelRadii, texture, windReel, type Tape } from './cassette';
import blueSilver from './models/blue-silver.glb?url';
import clearGrey from './models/clear-grey.glb?url';
import neon from './models/neon.glb?url';
import silver from './models/silver.glb?url';
import yellow from './models/yellow.glb?url';

export type ButtonId = 'rew' | 'play' | 'ff' | 'stop' | 'eject' | 'flip' | 'volume' | 'off' | 'settings' | 'tone';

/** What the tape is doing, so that reels and arrow can show it. */
export interface TapeLook { rate: number; progress: number; sideB: boolean }

type Axis = 'x' | 'y' | 'z';
interface Model {
  name: string;
  /** Colour of its dot in the menu. */
  color: string;
  url: string;
  /** Tilt and turn in the resting position. */
  home: [number, number, number];
  /** Built lying on its side, stands upright in the program. */
  upright?: boolean;
  /** Axis of the volume wheel, and the side the battery light looks to. */
  wheel: Axis;
  lamp: Axis;
  /** How far each control travels when pressed. Keys go down unless stated otherwise. */
  travel: Partial<Record<ButtonId, [axis: Axis, distance: number]>>;
}
export type ModelId = 'blue-silver' | 'clear-grey' | 'neon' | 'silver' | 'yellow';

/**
 * All players to choose from. The controls may sit anywhere, only their names
 * count. Each model marks where cassette, arrow and type plate belong.
 */
export const MODELS: Record<ModelId, Model> = {
  'blue-silver': {
    name: 'Ocean Blue Deluxe', color: '#2f73b3', url: blueSilver, home: [0.3, -0.6, 0.05], wheel: 'z', lamp: 'x',
    travel: { flip: ['z', -0.14], tone: ['y', 1.0], settings: ['x', -0.05] },
  },
  'clear-grey': {
    name: 'See-through Elegance', color: '#8b989c', url: clearGrey, home: [0.6, -0.5, 0.1], wheel: 'x', lamp: 'y',
    travel: { off: ['x', -0.14], tone: ['y', 1.0], settings: ['y', -0.05] },
  },
  neon: {
    name: 'Neon Dreams', color: '#7a5cf0', url: neon, home: [0.36, 0.42, -0.05], wheel: 'y', lamp: 'z',
    travel: { flip: ['x', 0.14], off: ['x', 0.14], tone: ['x', 0.8], settings: ['z', -0.05] },
  },
  silver: {
    name: 'Silver Bullet Supra', color: '#d5d8dc', url: silver, home: [0.44, 0.42, -0.07], wheel: 'y', lamp: 'y',
    travel: { flip: ['x', 0.1], off: ['x', 0.14], tone: ['y', 1.0], settings: ['y', -0.05] },
  },
  yellow: {
    name: 'Beach Banana', color: '#f2b21c', url: yellow, home: [0.34, 0.5, Math.PI / 2 - 0.12], upright: true, wheel: 'z', lamp: 'z',
    travel: { off: ['x', -0.14], tone: ['y', 1.04], settings: ['z', -0.05] },
  },
};

export interface CassetteLook { id: string; title: string; side: string; colors: LabelColors | null }

/** A player model from Blender, brought to life. 1 unit = 1 cm. See models/ for how it is made. */
export interface Device {
  root: THREE.Group;
  home: THREE.Quaternion;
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
  /** Frees the graphics memory when another model takes over. */
  dispose(): void;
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

const OPEN = 0.52; // angle of the open door

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

export async function createDevice(model: ModelId): Promise<Device> {
  const { url, home, upright, wheel: wheelAxis, lamp: lampAxis, travel } = MODELS[model];
  void cassetteKit().catch(() => {}); // soon needed
  const { scene } = await new GLTFLoader().loadAsync(url);
  const root = new THREE.Group();
  root.add(scene);
  root.updateMatrixWorld(true);
  const part = (name: string) => {
    const o = scene.getObjectByName(name);
    if (!o) throw new Error(`The model has no part "${name}"`);
    return o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  };
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const m = mesh.material;
    if (m?.name.startsWith('clear_')) {
      mesh.material = m.name === 'clear_glass' ? clearPlastic(0xffffff, 0.07, 0.25) : clearPlastic(0x3b3a3d, 0.34, 0.5); // smoke grey
      mesh.renderOrder = 4;
    }
    for (const map of [m?.map, m?.normalMap, m?.roughnessMap]) if (map) map.anisotropy = 8;
  });

  // Light lines and lighted lettering. They grow brighter while the tape is running.
  const lights = new Set<THREE.MeshStandardMaterial>();
  scene.traverse((o) => {
    const m = (o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material;
    if (!m?.name.startsWith('light_')) return;
    m.emissive.copy(m.color);
    m.color.multiplyScalar(0.35);
    lights.add(m);
  });
  const sign = scene.getObjectByName('door_print') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
  if (lights.size && sign) {
    sign.material.emissive.set(0xffffff);
    sign.material.emissiveMap = sign.material.map;
    sign.material.color.setScalar(0.35);
    lights.add(sign.material);
  }
  for (const m of lights) m.toneMapped = false; // keeps the colours pure
  let shine = -1;

  // Everything that swings with the door hangs on it.
  const door = new THREE.Group();
  door.position.copy(part('door').position);
  scene.add(door);
  door.updateMatrixWorld(true);
  door.attach(part('door'));
  for (const name of ['clear_glass', 'glass', 'door_print']) {
    const o = scene.getObjectByName(name);
    if (o) door.attach(o);
    if (o && name === 'door_print') o.renderOrder = 5;
  }
  const spot = (name: string) => part(name).position;
  // The cassette hangs on the door as well. `bay` is its place, `tape` slides in and out of it.
  const bay = new THREE.Group(), tape = new THREE.Group();
  bay.position.copy(spot('at_cassette'));
  root.add(bay);
  bay.updateMatrixWorld(true);
  door.attach(bay);
  bay.add(tape);

  // Arrow that shows the running direction
  const arrow = new Print(0.95, 0.52, (c, w, h) => {
    c.strokeStyle = '#f1ead8';
    c.lineWidth = h * 0.085;
    c.lineJoin = 'round';
    c.beginPath();
    const p: [number, number][] = [[0.08, 0.34], [0.58, 0.34], [0.58, 0.1], [0.93, 0.5], [0.58, 0.9], [0.58, 0.66], [0.08, 0.66]];
    p.forEach(([x, y], i) => (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h)));
    c.closePath();
    c.stroke();
  }).mesh;
  arrow.position.copy(spot('at_arrow'));
  arrow.renderOrder = 6;
  root.add(arrow);
  arrow.updateMatrixWorld(true);
  door.attach(arrow);

  // Type plate on the back. The serial number is the version of the program.
  const plate = new Print(6.1, 2.3, (c, w, h) => {
    c.fillStyle = 'rgb(24 25 29 / .88)';
    fitText(c, 'KASSETTENKIND', LOGO_FONT, h * 0.3, w * 0.86, w / 2, h * 0.24);
    fitText(c, 'PORTABLE CASSETTE PLAYER', 'sans-serif', h * 0.11, w * 0.86, w / 2, h * 0.49);
    fitText(c, `SERIAL NO. ${VERSION}`, 'sans-serif', h * 0.19, w * 0.86, w / 2, h * 0.76);
  }).mesh;
  plate.position.copy(spot('at_plate'));
  plate.rotation.set(0, Math.PI, upright ? Math.PI / 2 : 0);
  root.add(plate);

  // ---- Controls
  interface Control { mesh: THREE.Object3D; axis: 'x' | 'y' | 'z'; up: number; down: number; on: boolean }
  const controls = new Map<ButtonId, Control>();
  const owner = new Map<THREE.Object3D, ButtonId>();
  for (const [name, id] of Object.entries(KEYS) as [string, ButtonId][]) {
    const mesh = part(name);
    owner.set(mesh, id);
    if (id === 'volume') continue;
    const [axis, distance] = travel[id] ?? ['y', -0.3];
    controls.set(id, { mesh, axis, up: mesh.position[axis], down: mesh.position[axis] + distance, on: false });
  }
  const wheel = part('volume');

  const lamp = part('lamp');
  const glow = new THREE.MeshStandardMaterial({ color: 0x8f100c, emissive: 0xff2414, emissiveIntensity: 0.22, roughness: 0.2 });
  lamp.material = glow;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture(), color: 0xff3a20, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(2.2);
  halo.position.copy(lamp.position);
  halo.position[lampAxis] += 0.3;
  halo.visible = false;
  halo.raycast = () => {};
  root.add(halo);
  // The lamp is small, so its surroundings count as well.
  const around = new THREE.Mesh(
    lampAxis === 'x' ? new THREE.CylinderGeometry(0.48, 0.48, 0.2, 20).rotateZ(Math.PI / 2)
      : lampAxis === 'z' ? new THREE.CylinderGeometry(0.42, 0.42, 0.2, 20).rotateX(Math.PI / 2) : new THREE.CylinderGeometry(0.4, 0.4, 0.2, 20),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  );
  around.position.copy(lamp.position);
  root.add(around);
  owner.set(around, 'settings');
  let hover = 0, hoverGoal = 0;

  // ---- Cassette
  let look: TapeLook = { rate: 0, progress: 0, sideB: false };
  let inside: { tape: Tape; originals: ArrayLike<number>[]; radii: [number, number]; materials: THREE.Material[] } | null = null;
  const wind = () => {
    if (!inside) return;
    reelRadii(look.progress).forEach((r, i) => {
      if (Math.abs(inside!.radii[i] - r) < 0.004) return;
      inside!.radii[i] = r;
      windReel(inside!.tape.packs[i].geometry, inside!.originals[i], r);
    });
  };

  const print = (info: CassetteLook) => texture(paperLabel(info, 110, info.side, info.colors));
  const write = (info: CassetteLook) => {
    const m = inside?.tape.label.material;
    if (!m) return;
    m.map?.dispose();
    m.map = print(info);
  };

  /** Builds a cassette of its own, because it winds and fades. */
  async function build(info: CassetteLook) {
    const made = await makeTape(styleOf(info), print(info), true);
    const materials = new Map<THREE.Material, THREE.Material>();
    made.root.traverse((o) => {
      const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      if (!mesh.material) return;
      let own = materials.get(mesh.material);
      if (!own) {
        own = mesh.material.clone();
        own.onBeforeCompile = mesh.material.onBeforeCompile;
        own.customProgramCacheKey = mesh.material.customProgramCacheKey;
        own.userData = { ...mesh.material.userData, opacity: mesh.material.opacity, transparent: mesh.material.transparent };
        materials.set(mesh.material, own);
      }
      mesh.material = own;
    });
    const packs = made.packs.map((p) => {
      p.geometry = p.geometry.clone();
      const at = p.geometry.getAttribute('position').array;
      // The shared reels are already wound, so go back to a radius of one.
      const flat = Float32Array.from(at);
      const outer = Math.max(...Array.from({ length: at.length / 3 }, (_, v) => Math.hypot(at[v * 3], at[v * 3 + 1])));
      for (let v = 0; v < flat.length; v += 3) {
        if (Math.hypot(flat[v], flat[v + 1]) > 0.75) { flat[v] /= outer; flat[v + 1] /= outer; }
      }
      return flat;
    });
    return { tape: made, originals: packs, radii: [0, 0] as [number, number], materials: [...materials.values()] };
  }

  // ---- Changing cassettes
  let shown: CassetteLook | null = null;
  let change: { start: number; next: CassetteLook | null; out: number; into: number; end: number; swapped: boolean } | null = null;
  let nextTape: { id: string; ready: Awaited<ReturnType<typeof build>> | null } | null = null;
  const prepare = (info: CassetteLook | null) => {
    if (!info) { nextTape = null; return; }
    const mine = (nextTape = { id: info.id, ready: null as Awaited<ReturnType<typeof build>> | null });
    build(info).then((ready) => { mine.ready = ready; }, (e: unknown) => {
      console.error(e);
      if (nextTape === mine) nextTape = null; // the door closes again without a cassette
    });
  };
  const exchange = () => {
    if (inside) {
      tape.remove(inside.tape.root);
      inside.tape.label.material.map?.dispose();
      inside.tape.packs.forEach((p) => p.geometry.dispose());
      inside.materials.forEach((m) => m.dispose());
    }
    inside = nextTape?.ready ?? null;
    if (!inside) return;
    tape.add(inside.tape.root);
    if (shown) write(shown);
    wind();
  };
  const place = (away: number) => { // 0 lies in the player, 1 is gone
    tape.position.y = away * 5.2;
    tape.visible = away < 1;
    const opacity = 1 - smooth(clamp01((away - 0.35) / 0.65));
    for (const m of inside?.materials ?? []) {
      const transparent = m.userData.transparent || opacity < 1;
      if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
      m.opacity = m.userData.opacity * opacity;
      (m as THREE.MeshStandardMaterial).alphaTest = m.userData.print ? 0.5 * opacity : 0;
    }
  };
  place(1);

  return {
    root,
    home: new THREE.Quaternion().setFromEuler(new THREE.Euler(...home)),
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
        prepare(info);
        change.into = info ? 0.45 : 0.01;
        change.end = 0.6 + change.out + change.into;
        return change.end * 1000 - (performance.now() - change.start);
      }
      const out = shown ? 0.42 : 0.01, into = info ? 0.45 : 0.01;
      change = { start: performance.now(), next: info, out, into, end: 0.3 + out + into + 0.3, swapped: false };
      prepare(info);
      return change.end * 1000;
    },
    setTape(next) {
      look = next;
      arrow.rotation.z = look.sideB ? Math.PI : 0;
      if (!change || change.swapped) wind();
    },
    dispose() {
      root.traverse((o) => {
        const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        const m = mesh.material;
        if (!m || inside?.materials.includes(m)) return; // the cassette shares its shapes with others
        for (const map of [m.map, m.normalMap, m.roughnessMap]) map?.dispose();
        m.dispose();
        mesh.geometry?.dispose();
      });
    },
    setHover(id) { hoverGoal = id === 'settings' ? 1 : 0; },
    setVolume(v) { wheel.rotation[wheelAxis] = 1.2 - v * 2.4; },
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
      if (lights.size) {
        const goal = look.rate ? 1.05 : 0.55;
        if (shine !== goal) {
          shine = shine < 0 || Math.abs(goal - shine) < 0.01 ? goal : shine + (goal - shine) * Math.min(1, dt * 5);
          for (const m of lights) m.emissiveIntensity = shine;
          moving = true;
        }
      }
      if (change) {
        // Follows the clock, so sound and picture stay together on slow computers as well.
        let t = (performance.now() - change.start) / 1000;
        const { out, into, end } = change;
        // The door stays open until the new cassette is ready, on slow computers this takes a moment.
        if (t >= 0.25 + out && !change.swapped && nextTape && !nextTape.ready) {
          change.start += (t - 0.25 - out) * 1000;
          t = 0.25 + out - 0.001;
        }
        door.rotation.x = OPEN * (smooth(clamp01(t / 0.3)) - smooth(clamp01((t - (end - 0.3)) / 0.3)));
        const swap = 0.25 + out;
        if (t >= swap && !change.swapped) {
          change.swapped = true;
          shown = change.next;
          exchange();
        }
        if (!change.swapped) place(shown ? smooth(clamp01((t - 0.25) / out)) : 1);
        else place(shown ? 1 - smooth(clamp01((t - swap) / into)) : 1);
        if (t >= end) change = null;
        moving = true;
      }
      // Tape speed is the same everywhere, so the fuller reel turns slower.
      const way = (look.sideB ? 1 : -1) * look.rate * dt * 2.6;
      inside?.tape.hubs.forEach((h, i) => { h.rotation.z += Math.max(-0.45, Math.min(0.45, way / inside!.radii[i])); });
      return moving || look.rate !== 0;
    },
  };
}
