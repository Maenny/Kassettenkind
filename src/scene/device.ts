import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HAND_FONT, LOGO_FONT, handwritten } from '../fonts';

/**
 * M1 stand-in for the real player. Built from primitives on purpose:
 * the final models are made in Blender (M3). 1 unit = 1 cm.
 */
export interface Device {
  root: THREE.Group;
  playButton: THREE.Object3D;
  offButton: THREE.Object3D;
  /** Advances animations. Returns true while something is still moving. */
  update(dt: number): boolean;
  setPlaying(on: boolean): void;
  setOffPressed(on: boolean): void;
}

function textPlane(
  w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.Mesh {
  const px = 128; // texture pixels per cm
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * px);
  canvas.height = Math.round(h * px);
  draw(canvas.getContext('2d')!, canvas.width, canvas.height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6 }),
  );
}

/** Writes text as large as fits, so long album titles shrink instead of overflowing. */
function fitText(c: CanvasRenderingContext2D, text: string, font: string, size: number, maxW: number, x: number, y: number) {
  c.font = `${size}px ${font}`;
  const scale = Math.min(1, maxW / c.measureText(text).width);
  c.font = `${size * scale}px ${font}`;
  c.fillText(text, x, y);
}

function reel(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.5 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.16, 12, 40), white);
  g.add(ring);
  for (let i = 0; i < 6; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.2), white);
    const a = (i / 6) * Math.PI * 2;
    tooth.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
    tooth.rotation.z = a - Math.PI / 2;
    g.add(tooth);
  }
  return g;
}

export function createDevice(title: string): Device {
  const root = new THREE.Group();
  const add = (o: THREE.Object3D, x: number, y: number, z: number) => {
    o.position.set(x, y, z);
    root.add(o);
    return o;
  };

  const blue = new THREE.MeshStandardMaterial({ color: 0x2f5f8f, metalness: 0.55, roughness: 0.42 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xc9c7bf, metalness: 0.8, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.7 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xf07f1f, roughness: 0.5 });
  const tape = new THREE.MeshStandardMaterial({ color: 0x35241c, roughness: 0.45 });

  add(new THREE.Mesh(new RoundedBoxGeometry(13, 7.4, 3, 5, 0.3), blue), 0, -0.9, 0);
  add(new THREE.Mesh(new RoundedBoxGeometry(13, 1.7, 3.04, 5, 0.3), silver), 0, 3.6, 0);
  add(new THREE.Mesh(new RoundedBoxGeometry(10.4, 6.9, 0.3, 4, 0.14), blue), 1.1, -0.95, 1.5);

  // Cassette behind the window
  add(new THREE.Mesh(new RoundedBoxGeometry(7.6, 3.5, 0.1, 3, 0.05), dark), 1.1, 0.35, 1.64);
  const wound = [1.22, 0.95].map((r, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 48), tape);
    m.rotation.x = Math.PI / 2;
    return add(m, 1.1 + (i ? 1.9 : -1.9), -0.15, 1.71);
  });
  const reels = wound.map((w) => add(reel(), w.position.x, w.position.y, 1.76));
  add(textPlane(7.2, 0.95, (c, w, h) => {
    c.fillStyle = '#efe7d2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#9db4c8';
    c.fillRect(0, h * 0.86, w, 2);
    c.fillStyle = '#22233a';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fitText(c, handwritten(title), HAND_FONT, h * 0.72, w * 0.92, w / 2, h * 0.5);
  }), 1.1, 1.55, 1.9);
  const glass = new THREE.Mesh(
    new RoundedBoxGeometry(7.6, 3.5, 0.12, 3, 0.05),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.05, clearcoat: 1, depthWrite: false }),
  );
  add(glass, 1.1, 0.35, 1.98);

  add(textPlane(9, 1.9, (c, w, h) => {
    c.fillStyle = '#f4ecd8';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fitText(c, 'KASSETTENKIND', LOGO_FONT, h * 0.6, w * 0.98, w / 2, h * 0.36);
    ['#c8402f', '#f4ecd8', '#c8402f'].forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(w * 0.02, h * (0.74 + i * 0.08), w * 0.96, h * 0.045);
    });
  }), 1.1, -2.9, 1.67);

  const playButton = add(new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.9, 1.2, 4, 0.12), orange), -3.6, 4.65, 0);
  const red = new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.5 });
  const offButton = add(new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.7, 1.1, 4, 0.12), red), 4.8, 4.6, 0);
  add(textPlane(1.6, 0.6, (c, w, h) => {
    c.fillStyle = '#2b2c30';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fitText(c, 'OFF', 'sans-serif', h * 0.8, w, w / 2, h / 2);
  }), 4.8, 3.75, 1.53);

  const UP = 4.65, DOWN = 4.35;
  const OFF_UP = 4.6, OFF_DOWN = 4.35;
  let playing = false, offPressed = false, speed = 0;
  return {
    root,
    playButton,
    offButton,
    setPlaying(on) { playing = on; },
    setOffPressed(on) { offPressed = on; },
    update(dt) {
      const press = (button: THREE.Object3D, y: number) => {
        button.position.y += (y - button.position.y) * Math.min(1, dt * 28);
        const done = Math.abs(y - button.position.y) < 0.002;
        if (done) button.position.y = y;
        return done;
      };
      const playDone = press(playButton, playing ? DOWN : UP);
      const offDone = press(offButton, offPressed ? OFF_DOWN : OFF_UP);
      const settled = playDone && offDone;
      const target = playing ? 1 : 0;
      speed += (target - speed) * Math.min(1, dt * 5);
      if (Math.abs(target - speed) < 0.004) speed = target;
      // Smaller tape pack turns faster, as on a real cassette.
      reels[0].rotation.z += dt * speed * 1.9;
      reels[1].rotation.z += dt * speed * 2.75;
      return !settled || speed > 0;
    },
  };
}
