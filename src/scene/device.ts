import * as THREE from 'three';
import { LOGO_FONT } from '../fonts';
import { label as paperLabel, styleOf, type LabelColors } from '../tapes/art';
import { VERSION } from '../version';
import { cassetteKit, clearPlastic, makeTape, layTape, reelRadii, texture, windReel, type Tape } from './cassette';
import { loadModel } from './models';

export type ButtonId = 'rew' | 'play' | 'ff' | 'stop' | 'eject' | 'flip' | 'volume' | 'off' | 'settings' | 'tone' | 'help';

/** What the tape is doing, so that reels and arrow can show it. */
export interface TapeLook { rate: number; progress: number; sideB: boolean }

type Axis = 'x' | 'y' | 'z';
interface Model {
  name: string;
  /** Colour of its dot in the menu. */
  color: string;
  /** Background of the website, behind the player and at the edge. */
  page: [string, string];
  /** Tilt and turn in the resting position. */
  home: [number, number, number];
  /** Built lying on its side, stands upright in the program. */
  upright?: boolean;
  /** Axis of the volume wheel, and the side the battery light looks to. */
  wheel: Axis;
  lamp: Axis;
  /** Colour of the direction arrow, if it does not stand on something dark. */
  arrow?: string;
  /** How far each control travels when pressed. Keys go down unless stated otherwise. */
  travel: Partial<Record<ButtonId, [axis: Axis, distance: number]>>;
}
export type ModelId = 'blue-silver' | 'clear-grey' | 'neon' | 'silver' | 'yellow' | 'white';

/**
 * All players to choose from. The controls may sit anywhere, only their names
 * count. Each model marks where cassette, arrow and type plate belong.
 */
export const MODELS: Record<ModelId, Model> = {
  'blue-silver': {
    name: 'Ocean Blue Deluxe', color: '#2f73b3', page: ['#8b4e1d', '#311502'], home: [0.3, -0.6, 0.05], wheel: 'z', lamp: 'x',
    travel: { flip: ['z', -0.14], tone: ['y', 1.0], settings: ['x', -0.05] },
  },
  'clear-grey': {
    name: 'See-through Elegance', color: '#8b989c', page: ['#20dfba', '#2d3e41'], home: [0.6, -0.5, 0.1], wheel: 'x', lamp: 'y',
    travel: { off: ['x', -0.14], tone: ['y', 1.0], settings: ['y', -0.05] },
  },
  neon: {
    name: 'Neon Dreams', color: '#7a5cf0', page: ['#514077', '#0d0814'], home: [0.36, 0.42, -0.05], wheel: 'y', lamp: 'z',
    travel: { flip: ['x', 0.14], off: ['x', 0.14], tone: ['x', 0.8], settings: ['z', -0.05] },
  },
  silver: {
    name: 'Silver Bullet Supra', color: '#d5d8dc', page: ['#718fa7', '#2b4c61'], home: [0.44, 0.42, -0.07], wheel: 'y', lamp: 'y',
    travel: { flip: ['x', 0.1], off: ['x', 0.14], tone: ['y', 1.0], settings: ['y', -0.05] },
  },
  yellow: {
    name: 'Beach Banana', color: '#f2b21c', page: ['#292929', '#000000'], home: [0.34, 0.5, Math.PI / 2 - 0.12], upright: true, wheel: 'z', lamp: 'z',
    travel: { off: ['x', -0.14], tone: ['y', 1.04], settings: ['z', -0.05] },
  },
  white: {
    name: 'Pearl White Bliss', color: '#f1eee4', page: ['#fb6ad0', '#7f1099'], home: [0.40, -0.44, 0.07], wheel: 'z', lamp: 'z', arrow: '#2b4a86',
    travel: { flip: ['x', 0.12], off: ['x', -0.12], tone: ['y', 1.0], settings: ['z', -0.05] },
  },
};

/** Where the front looks to. */
export type Facing = 'left' | 'right';

export interface CassetteLook { id: string; title: string; lines: string[]; side: string; colors: LabelColors | null }

/** A player model from Blender, brought to life. 1 unit = 1 cm. See models/ for how it is made. */
export type Step = 'lidOpen' | 'slideOut' | 'slideIn' | 'lidClose';

export interface Device {
  root: THREE.Group;
  upright: boolean;
  homes: Record<Facing, THREE.Quaternion>;
  /** The side it shows when nothing was chosen yet. */
  facing: Facing;
  buttonOf(o: THREE.Object3D): ButtonId | null;
  setPressed(id: ButtonId, on: boolean): void;
  /**
   * Hangs a light in front of the settings lamp. There is only one for all
   * players: another number of lights would mean building all materials anew.
   */
  carry(light: THREE.PointLight): void;
  /** Set by whoever draws the player: `warm` loads something onto the graphics card, `wake` asks for frames. */
  host: { warm(o: THREE.Object3D): Promise<unknown>; wake(): void } | null;
  /** A step of changing the cassette begins, and how many seconds it takes. */
  onStep: ((step: Step, seconds: number) => void) | null;
  /**
   * Shows a cassette. A different one is changed through the open door, or
   * simply lies there if `atOnce`. Resolves when the door is closed again.
   */
  setCassette(look: CassetteLook | null, atOnce?: boolean): Promise<void>;
  setTape(look: TapeLook): void;
  setVolume(v: number): void;
  setHover(id: ButtonId | null): void;
  /** Frees the graphics memory when another model takes over. */
  dispose(): void;
  /** Advances animations. A tape that only plays needs far fewer pictures than a movement. */
  update(dt: number): 'moves' | 'runs' | 'rests';
}

/** Faster than this the tape is wound. */
const PLAYING = 2;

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

const KEYS: Partial<Record<string, ButtonId>> = {
  btn_rew: 'rew', btn_play: 'play', btn_ff: 'ff', btn_stop: 'stop', btn_eject: 'eject', btn_off: 'off',
  btn_flip: 'flip', volume: 'volume', slider: 'tone', lamp: 'settings',
};

const OPEN = 0.52; // angle of the open door

const LAMP_POWER = 11;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

export async function createDevice(model: ModelId): Promise<Device> {
  const { home: [tilt, turn, roll], upright, wheel: wheelAxis, lamp: lampAxis, arrow: arrowColor = '#f1ead8', travel } = MODELS[model];
  void cassetteKit().catch(() => {}); // soon needed
  const facing: Facing = turn > 0 ? 'right' : 'left', stand = upright ? Math.PI / 2 : 0;
  /** The resting position, or with -1 the same seen in a mirror. */
  const resting = (side: 1 | -1) => new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn * side, (roll - stand) * side + stand));
  const scene = await loadModel(model);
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
    // Inner walls seen edge-on would shine through the front as fine dotted lines, so steep faces step back a little.
    else if (m) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    for (const map of [m?.map, m?.normalMap, m?.roughnessMap, m?.aoMap]) if (map) map.anisotropy = 8;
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
    c.strokeStyle = arrowColor;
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
    fitText(c, `SERIAL NO. ${VERSION}`, 'sans-serif', h * 0.17, w * 0.86, w / 2, h * 0.70);
    fitText(c, 'HOW TO USE? PRESS HERE', 'sans-serif', h * 0.1, w * 0.86, w / 2, h * 0.9);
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
  owner.set(plate, 'help'); // the type plate opens the instructions
  const wheel = part('volume');
  /** The pins under the cassette and how far they have turned. The reels sit on them, so both always turn together. */
  const drives = [part('drive_l'), part('drive_r')], turned = [0, 0];
  const between = scene.getObjectByName('drive_m'); // a small gear of the see-through player

  const lamp = part('lamp');
  const glow = new THREE.MeshStandardMaterial({ color: 0x8f100c, emissive: 0xff2414, emissiveIntensity: 0.22, roughness: 0.2 });
  lamp.material = glow;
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
  let shineLight: THREE.PointLight | null = null;

  // ---- Cassette
  let look: TapeLook = { rate: 0, progress: 0, sideB: false };
  let inside: { tape: Tape; originals: ArrayLike<number>[]; radii: [number, number]; materials: THREE.Material[] } | null = null;
  const wind = () => {
    if (!inside) return;
    const radii = reelRadii(look.progress);
    if (radii.every((r, i) => Math.abs(inside!.radii[i] - r) < 0.004)) return;
    inside.radii = radii;
    radii.forEach((r, i) => windReel(inside!.tape.packs[i].geometry, inside!.originals[i], r));
    if (inside.tape.run) layTape(inside.tape.run.geometry, ...radii);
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
    const packs = made.packs.map((p): ArrayLike<number> => {
      p.geometry = p.geometry.clone();
      const at = p.geometry.getAttribute('position').array;
      // The shared reels are already wound, so go back to a radius of one.
      const flat: ArrayLike<number> & Float32Array = Float32Array.from(at);
      const outer = Math.max(...Array.from({ length: at.length / 3 }, (_, v) => Math.hypot(at[v * 3], at[v * 3 + 1])));
      for (let v = 0; v < flat.length; v += 3) {
        if (Math.hypot(flat[v], flat[v + 1]) > 0.75) { flat[v] /= outer; flat[v + 1] /= outer; }
      }
      return flat;
    });
    if (made.run) made.run.geometry = made.run.geometry.clone();
    return { tape: made, originals: packs, radii: [0, 0] as [number, number], materials: [...materials.values()] };
  }

  // ---- Changing cassettes
  // First the new cassette is made and loaded onto the graphics card, then the
  // door opens. Doing that in between would swallow the whole movement.
  type Made = Awaited<ReturnType<typeof build>>;
  const DOOR = 0.32, OUT = 0.42, IN = 0.5, REST = 0.1; // seconds
  let shown: CassetteLook | null = null, wanted: CassetteLook | null = null;
  let change: { t: number; made: Made | null; look: CassetteLook | null; out: number; swapped: boolean; pulled: boolean; shut: boolean } | null = null;
  let token = 0;
  let drawn = 0; // time of the last picture
  let waiting: (() => void)[] = [];
  const settle = () => { waiting.forEach((f) => f()); waiting = []; };
  const discard = (made: Made) => {
    made.tape.label.material.map?.dispose();
    made.tape.packs.forEach((p) => p.geometry.dispose());
    made.tape.run?.geometry.dispose();
    made.materials.forEach((m) => m.dispose());
  };
  const exchange = (made: Made | null, next: CassetteLook | null) => {
    if (inside) { tape.remove(inside.tape.root); discard(inside); }
    inside = made;
    shown = next;
    if (!made) return;
    tape.add(made.tape.root);
    made.tape.hubs.forEach((h, i) => { h.rotation.z = turned[i]; });
    wind();
  };
  const fade = (made: Made, opacity: number) => {
    for (const m of made.materials) {
      const transparent = m.userData.transparent || opacity < 1;
      if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
      m.opacity = m.userData.opacity * opacity;
      (m as THREE.MeshStandardMaterial).alphaTest = m.userData.print ? Math.max(0.01, 0.5 * opacity) : 0;
    }
  };
  const place = (away: number) => { // 0 lies in the player, 1 is gone
    tape.position.y = away * 5.2;
    tape.visible = away < 1;
    if (inside) fade(inside, 1 - smooth(clamp01((away - 0.35) / 0.65)));
  };
  /** Makes a cassette in both states it is drawn in: solid, and see-through while it slides in. */
  async function ready(info: CassetteLook): Promise<Made> {
    const made = await build(info);
    for (const opacity of [0.5, 1]) {
      fade(made, opacity);
      await handle.host?.warm(made.tape.root);
    }
    return made;
  }
  place(1);

  const handle: Device = {
    host: null,
    onStep: null,
    root,
    upright: !!upright,
    homes: { [facing]: resting(1), [facing === 'left' ? 'right' : 'left']: resting(-1) } as Record<Facing, THREE.Quaternion>,
    facing,
    buttonOf: (o) => owner.get(o) ?? null,
    setPressed(id, on) { const c = controls.get(id); if (c) c.on = on; },
    async setCassette(info, atOnce = false) {
      if (info?.id === wanted?.id) { // the same one, perhaps turned around
        wanted = info;
        if (info && shown?.id === info.id) { shown = info; write(info); }
        return;
      }
      wanted = info;
      const mine = ++token;
      const made = info && (await ready(info).catch((e: unknown) => { console.error(e); return null; }));
      if (mine !== token) { if (made) discard(made); return; } // another one was chosen meanwhile
      const look = made ? wanted : null; // it may have been turned around while it was being made
      if (change && !change.swapped) { // the door is open already
        if (change.made) discard(change.made);
        Object.assign(change, { made, look });
      } else if (atOnce) {
        change = null;
        door.rotation.x = 0;
        exchange(made, look);
        if (look) write(look);
        place(look ? 0 : 1);
        handle.host?.wake();
        return;
      } else {
        change = { t: 0, made, look, out: shown ? OUT : 0, swapped: false, pulled: false, shut: false };
        handle.onStep?.('lidOpen', DOOR);
      }
      handle.host?.wake();
      // Behind other windows no pictures are drawn. Then nobody waits for the door.
      drawn = performance.now();
      const watch = setInterval(() => { if (performance.now() - drawn > 1500) settle(); }, 500);
      await new Promise<void>((done) => waiting.push(done));
      clearInterval(watch);
    },
    setTape(next) {
      look = next;
      arrow.rotation.z = look.sideB ? Math.PI : 0;
      if (!change || change.swapped) wind();
    },
    dispose() {
      token++;
      settle();
      root.traverse((o) => {
        const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        const m = mesh.material;
        if (!m || inside?.materials.includes(m)) return; // the cassette shares its shapes with others
        for (const map of [m.map, m.normalMap, m.roughnessMap, m.aoMap]) map?.dispose();
        m.dispose();
        mesh.geometry?.dispose();
      });
    },
    carry(light) {
      shineLight = light;
      light.position.copy(lamp.position);
      light.position[lampAxis] += 0.6;
      light.intensity = hover * LAMP_POWER;
      root.add(light);
    },
    setHover(id) { hoverGoal = id === 'settings' ? 1 : 0; },
    setVolume(v) { wheel.rotation[wheelAxis] = 1.2 - v * 2.4; },
    update(dt) {
      let moving = false;
      drawn = performance.now();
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
        glow.emissiveIntensity = 0.22 + hover * 1.3;
        if (shineLight) shineLight.intensity = hover * LAMP_POWER;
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
        // One after the other: door opens, old cassette out, new one in, door shuts.
        const c = change;
        c.t += dt;
        const swap = DOOR + c.out, laid = swap + (c.look ? IN : 0), shut = laid + REST;
        if (c.t >= DOOR && c.out && !c.pulled) { c.pulled = true; handle.onStep?.('slideOut', OUT); }
        if (c.t >= swap && !c.swapped) {
          c.swapped = true;
          if (c.look) handle.onStep?.('slideIn', IN);
          exchange(c.made, c.look);
          if (c.look) write(c.look);
        }
        if (!c.swapped) place(shown ? smooth(clamp01((c.t - DOOR) / (c.out || 1))) : 1);
        else place(shown ? 1 - smooth(clamp01((c.t - swap) / IN)) : 1);
        door.rotation.x = OPEN * (smooth(clamp01(c.t / DOOR)) - smooth(clamp01((c.t - shut) / DOOR)));
        if (c.t >= shut && !c.shut) { c.shut = true; handle.onStep?.('lidClose', DOOR); }
        if (c.t >= shut + DOOR) { change = null; settle(); }
        moving = true;
      }
      // Tape speed is the same everywhere, so the fuller reel turns slower.
      const way = (look.sideB ? 1 : -1) * look.rate * dt * 2.6;
      if (inside && way) {
        inside.radii.forEach((r, i) => {
          turned[i] = (turned[i] + Math.max(-0.45, Math.min(0.45, way / r))) % (Math.PI * 2);
          drives[i].rotation.z = inside!.tape.hubs[i].rotation.z = turned[i];
        });
        if (between) between.rotation.z -= Math.max(-0.45, Math.min(0.45, way / 0.62));
      }
      return moving || Math.abs(look.rate) > PLAYING ? 'moves' : look.rate ? 'runs' : 'rests';
    },
  };
  return handle;
}
