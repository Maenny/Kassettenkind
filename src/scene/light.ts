import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import roomUrl from './light/room.exr?url';

/**
 * Lights a scene with a photographed room (a 360° picture with real
 * brightness), so metal and clear plastic have something to reflect.
 * `turn` tips the room forward and around, until its windows and lamps
 * show up in the front of a player. On the table they stand at the sides:
 * edges and side walls of the cases catch them, the covers stay free.
 */
const LOOK = {
  player: { strength: 1, turn: [0, Math.PI] },
  table: { strength: 1, turn: [3.9, 2.6] },
} as const;
let picture: Promise<THREE.DataTexture> | null = null;

async function load() {
  const map = await new EXRLoader().loadAsync(roomUrl);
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
