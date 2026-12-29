import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HAND_FONT, LOGO_FONT, handwritten } from '../fonts';
import { VERSION } from '../version';

export type ButtonId = 'rew' | 'play' | 'ff' | 'stop' | 'eject' | 'flip' | 'volume' | 'off' | 'settings' | 'tone';

/** What the tape is doing, so that reels and arrow can show it. */
export interface TapeLook { rate: number; progress: number; sideB: boolean }

/**
 * Stand-in for the real player. Built from primitives on purpose:
 * the final models are made in Blender (M3). 1 unit = 1 cm.
 */
export interface Device {
  root: THREE.Group;
  buttonOf(o: THREE.Object3D): ButtonId | null;
  setPressed(id: ButtonId, on: boolean): void;
  /** `null` takes the cassette out. */
  setCassette(label: { title: string; side: string } | null): void;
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

function hub(white: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.14, 12, 40), white));
  for (let i = 0; i < 6; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.16), white);
    const a = (i / 6) * Math.PI * 2;
    tooth.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
    tooth.rotation.z = a - Math.PI / 2;
    g.add(tooth);
  }
  return g;
}

const HUB = 0.7, FULL = 1.18; // radius of an empty and of a full reel

export function createDevice(): Device {
  const root = new THREE.Group();
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, parent: THREE.Object3D = root): T => {
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const box = (w: number, h: number, d: number, r: number, m: THREE.Material) =>
    new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), m);
  const paint = (color: number, metalness = 0, roughness = 0.5) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });

  const blue = paint(0x2f5f8f, 0.55, 0.42);
  const silver = paint(0xc9c7bf, 0.8, 0.35);
  const dark = paint(0x1b1c20, 0, 0.7);
  const orange = paint(0xf07f1f);
  const tapeBrown = paint(0x3b271e, 0, 0.4);
  const white = paint(0xe9e6dc);

  put(box(13, 7.4, 3, 0.3, blue), 0, -0.9, 0);
  put(box(13, 1.7, 3.04, 0.3, silver), 0, 3.6, 0);
  put(box(10.4, 6.9, 0.3, 0.14, blue), 1.1, -0.95, 1.5);

  // Cassette compartment
  const WX = 1.1, WY = 0.12;
  put(box(7.6, 3.6, 0.1, 0.05, dark), WX, WY, 1.62);
  const cassette = put(new THREE.Group(), WX, WY, 0);
  put(box(7.3, 3.3, 0.06, 0.03, paint(0x55585e, 0, 0.6)), 0, 0, 1.67, cassette);
  const reels = [-1.75, 1.75].map((x) => {
    const pack = put(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.03, 64), tapeBrown), x, -0.42, 1.72, cassette);
    pack.rotation.x = Math.PI / 2;
    return { pack, hub: put(hub(white), x, -0.42, 1.78, cassette), radius: HUB };
  });
  const label = new Print(7.1, 1.0);
  put(label.mesh, 0, 1.12, 1.9, cassette);
  put(
    new THREE.Mesh(
      new RoundedBoxGeometry(7.6, 3.6, 0.1, 3, 0.05),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.05, clearcoat: 1, depthWrite: false }),
    ), WX, WY, 1.97,
  );

  put(new Print(9, 1.9, (c, w, h) => {
    c.fillStyle = '#f4ecd8';
    fitText(c, 'KASSETTENKIND', LOGO_FONT, h * 0.6, w * 0.98, w / 2, h * 0.36);
    ['#c8402f', '#f4ecd8', '#c8402f'].forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(w * 0.02, h * (0.74 + i * 0.08), w * 0.96, h * 0.045);
    });
  }).mesh, WX, -3.0, 1.67);

  // Type plate on the back. The serial number is the version of the program.
  const plate = put(new Print(6.4, 2.6, (c, w, h) => {
    c.fillStyle = '#c9c7bf';
    c.beginPath();
    c.roundRect(0, 0, w, h, h * 0.07);
    c.fill();
    c.strokeStyle = c.fillStyle = '#22242a';
    c.lineWidth = h * 0.012;
    c.beginPath();
    c.roundRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9, h * 0.05);
    c.stroke();
    fitText(c, 'KASSETTENKIND', LOGO_FONT, h * 0.25, w * 0.86, w / 2, h * 0.27);
    fitText(c, 'PORTABLE CASSETTE PLAYER', 'sans-serif', h * 0.105, w * 0.86, w / 2, h * 0.49);
    fitText(c, `SERIAL NO. ${VERSION}`, 'sans-serif', h * 0.17, w * 0.86, w / 2, h * 0.74);
  }).mesh, 0, -0.6, -1.51);
  plate.rotation.y = Math.PI;

  // Arrow that shows the running direction
  const arrow = put(new Print(0.9, 0.5, (c, w, h) => {
    c.strokeStyle = '#f4ecd8';
    c.lineWidth = h * 0.09;
    c.lineJoin = 'round';
    c.beginPath();
    const p: [number, number][] = [[0.08, 0.34], [0.58, 0.34], [0.58, 0.1], [0.93, 0.5], [0.58, 0.9], [0.58, 0.66], [0.08, 0.66]];
    p.forEach(([x, y], i) => (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h)));
    c.closePath();
    c.stroke();
  }).mesh, WX, 2.22, 1.67);

  // Controls
  interface Control { mesh: THREE.Object3D; axis: 'x' | 'y' | 'z'; up: number; down: number; on: boolean }
  const controls = new Map<ButtonId, Control>();
  const owner = new Map<THREE.Object3D, ButtonId>();
  const caption = (text: string, x: number, y: number, z: number, color = '#2b2c30') =>
    put(new Print(1.7, 0.42, (c, w, h) => { c.fillStyle = color; fitText(c, text, 'sans-serif', h * 0.86, w, w / 2, h / 2); }).mesh, x, y, z);
  const top = (id: ButtonId, text: string, x: number, w: number, m: THREE.Material) => {
    const mesh = put(box(w, 0.9, 1.2, 0.12, m), x, 4.62, 0);
    controls.set(id, { mesh, axis: 'y', up: 4.62, down: 4.32, on: false });
    owner.set(mesh, id);
    caption(text, x, 3.75, 1.53);
  };
  top('rew', 'REW', -5.3, 1.3, dark);
  top('play', 'PLAY', -3.5, 1.9, orange);
  top('ff', 'FF', -1.7, 1.3, dark);
  top('stop', 'STOP', -0.1, 1.5, dark);
  top('eject', 'EJECT', 1.7, 1.5, dark);
  top('off', 'OFF', 5.5, 1.2, paint(0xb3261e));

  const flip = put(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 32), silver), -5.25, 0.5, 1.6);
  flip.rotation.x = Math.PI / 2;
  controls.set('flip', { mesh: flip, axis: 'z', up: 1.6, down: 1.45, on: false });
  owner.set(flip, 'flip');
  caption('SIDE A/B', -5.25, -0.3, 1.51, '#f4ecd8');

  const wheel = put(new THREE.Group(), 3.7, 3.95, 0);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.9, 40), dark);
  rim.rotation.x = Math.PI / 2;
  wheel.add(rim);
  owner.set(rim, 'volume');
  for (let i = 0; i < 28; i++) { // ridges, one of them marks the level
    const a = (i / 28) * Math.PI * 2;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.9), i ? dark : orange);
    ridge.position.set(Math.sin(a) * 0.8, Math.cos(a) * 0.8, 0);
    ridge.rotation.z = -a;
    wheel.add(ridge);
    owner.set(ridge, 'volume');
  }
  caption('VOLUME', 3.7, 3.75, 1.53);

  // Right side: battery light (settings) and tape switch
  const SX = 6.5;
  const sideCaption = (text: string, y: number, h = 0.42) => {
    const m = put(new Print(2.4, h, (c, w, hh) => { c.fillStyle = '#f4ecd8'; fitText(c, text, 'sans-serif', hh * 0.86, w, w / 2, hh / 2); }).mesh, SX + 0.01, y, 0);
    m.rotation.y = Math.PI / 2;
  };
  const glow = new THREE.MeshStandardMaterial({ color: 0xa01410, emissive: 0xff2a18, emissiveIntensity: 0.25, roughness: 0.25 });
  const led = put(new THREE.Group(), SX, 1.75, 0);
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 32), dark);
  bezel.rotation.z = Math.PI / 2;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 16), glow);
  lamp.scale.x = 0.7;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture(), color: 0xff3a20, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(3.4);
  halo.position.x = 0.5;
  halo.raycast = () => {};
  halo.visible = false;
  led.add(bezel, lamp, halo);
  controls.set('settings', { mesh: led, axis: 'x', up: SX, down: SX - 0.12, on: false });
  owner.set(bezel, 'settings');
  owner.set(lamp, 'settings');
  sideCaption('BATT', 0.85);

  const slot = put(box(0.1, 1.9, 0.75, 0.04, dark), SX, -1.75, 0);
  const slider = put(new THREE.Group(), SX + 0.12, -2.25, 0);
  slider.add(box(0.34, 0.8, 0.95, 0.08, silver));
  for (const y of [-0.2, 0, 0.2]) put(box(0.06, 0.06, 0.8, 0.02, dark), 0.18, y, 0, slider);
  controls.set('tone', { mesh: slider, axis: 'y', up: -2.25, down: -1.25, on: false });
  owner.set(slot, 'tone');
  slider.children.forEach((m) => owner.set(m, 'tone'));
  sideCaption('CrO₂', -0.42);
  sideCaption('NORMAL', -3.08);
  let hover = 0, hoverGoal = 0;

  let look: TapeLook = { rate: 0, progress: 0, sideB: false };
  const wind = () => {
    // The wound area moves from one reel to the other, not the radius.
    const area = (p: number) => Math.sqrt(HUB ** 2 + (FULL ** 2 - HUB ** 2) * p);
    [area(1 - look.progress), area(look.progress)].forEach((r, i) => {
      reels[i].radius = r;
      reels[i].pack.scale.set(r, 1, r);
    });
  };
  wind();

  return {
    root,
    buttonOf: (o) => owner.get(o) ?? null,
    setPressed(id, on) { const c = controls.get(id); if (c) c.on = on; },
    setCassette(info) {
      cassette.visible = !!info;
      if (!info) return;
      label.draw((c, w, h) => {
        c.fillStyle = '#efe7d2';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#9db4c8';
        c.fillRect(0, h * 0.52, w, 2);
        c.fillRect(0, h * 0.94, w, 2);
        const left = info.side ? w * 0.1 : 0;
        if (info.side) {
          c.fillStyle = '#c8402f';
          c.fillRect(0, 0, left, h);
          c.fillStyle = '#efe7d2';
          fitText(c, info.side, LOGO_FONT, h * 0.6, left, left / 2, h * 0.52);
        }
        c.fillStyle = '#22233a';
        const lines = twoLines(handwritten(info.title));
        lines.forEach((line, i) => fitText(
          c, line, HAND_FONT, h * (lines.length > 1 ? 0.52 : 0.8), (w - left) * 0.94,
          left + (w - left) / 2, h * (lines.length > 1 ? 0.27 + i * 0.44 : 0.5),
        ));
      });
    },
    setTape(next) {
      look = next;
      arrow.rotation.z = look.sideB ? Math.PI : 0;
      wind();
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
        glow.emissiveIntensity = 0.25 + hover * 2.6;
        halo.material.opacity = hover * 0.75;
        halo.visible = hover > 0;
        moving = true;
      }
      // Tape speed is the same everywhere, so the fuller reel turns slower.
      const way = (look.sideB ? 1 : -1) * look.rate * dt * 1.9;
      for (const r of reels) r.hub.rotation.z += Math.max(-0.45, Math.min(0.45, way / r.radius));
      return moving || look.rate !== 0;
    },
  };
}
