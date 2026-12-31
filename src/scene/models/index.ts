import blueSilver from './blue-silver.glb?url';
import cassette from './cassette.glb?url';
import clearGrey from './clear-grey.glb?url';
import neon from './neon.glb?url';
import silver from './silver.glb?url';
import white from './white.glb?url';
import yellow from './yellow.glb?url';
// Made by models/small.py. In the desktop program this is the large one as well, see vite.config.ts.
import smallCassette from './small/cassette.glb?url';
import { Mesh, type MeshStandardMaterial, type Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { settings } from '../../settings';
import { fewPictures } from '../quality';

const FILES = { 'blue-silver': blueSilver, cassette, 'clear-grey': clearGrey, neon, silver, white, yellow };
const SMALL = 1024;

export async function loadModel(name: keyof typeof FILES) {
  const url = name === 'cassette' && settings.graphics !== 'high' ? smallCassette : FILES[name];
  const { scene } = await new GLTFLoader().loadAsync(url);
  if (!fewPictures()) return scene;
  const maps = new Set<Texture>();
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshStandardMaterial;
    // The lettering is part of the colours of a player and has to stay readable.
    for (const map of [name === 'cassette' ? m.map : null, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) if (map) maps.add(map);
  });
  // Several textures may share one picture.
  const made = new Map<unknown, Promise<ImageBitmap>>();
  await Promise.all([...maps].map(async (map) => {
    const image = map.image as ImageBitmap;
    const long = Math.max(image.width, image.height);
    if (long <= SMALL) return;
    if (!made.has(image)) made.set(image, createImageBitmap(image, { resizeWidth: Math.round((image.width * SMALL) / long), resizeHeight: Math.round((image.height * SMALL) / long), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    map.image = await made.get(image)!;
    map.needsUpdate = true;
  }));
  return scene;
}
