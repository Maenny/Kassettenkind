import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import roomUrl from './light/room.exr?url';

/**
 * Lights a scene with a photographed room (a 360° picture with real
 * brightness), so metal and clear plastic have something to reflect.
 * `turn` tips the room forward and around, until its windows and lamps
 * show up in the front of a player or on the table.
 */
const LOOK = {
  player: { strength: 1.25, turn: [0.75, Math.PI / 2] },
  table: { strength: 0.55, turn: [2.3, -0.5] },
} as const;
const COLOR = 0.4; // the floor of the room is brown, which would make silver look like gold

let picture: Promise<THREE.DataTexture> | null = null;

async function load() {
  const map = await new EXRLoader().setDataType(THREE.FloatType).loadAsync(roomUrl);
  const p = map.image.data as Float32Array;
  for (let i = 0; i < p.length; i += 4) {
    const grey = p[i] * 0.21 + p[i + 1] * 0.72 + p[i + 2] * 0.07;
    for (let k = 0; k < 3; k++) p[i + k] = grey + (p[i + k] - grey) * COLOR;
  }
  map.mapping = THREE.EquirectangularReflectionMapping;
  map.needsUpdate = true;
  return map;
}

/** Starts loading early, while other things are still being prepared. */
export const fetchRoom = () => { (picture ??= load()).catch(() => {}); };

export async function room(renderer: THREE.WebGLRenderer, scene: THREE.Scene, look: keyof typeof LOOK) {
  const map = await (picture ??= load());
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(map).texture;
  pmrem.dispose();
  scene.environmentIntensity = LOOK[look].strength;
  scene.environmentRotation.set(LOOK[look].turn[0], LOOK[look].turn[1], 0);
}
