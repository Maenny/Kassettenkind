import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARD, LABEL, SPINE } from './art';

/**
 * Simple cassette and case, shared by the whole collection so that a thousand
 * of them stay cheap. Final models come from Blender. 1 unit = 1 cm.
 */
export const CASE = { w: 7, h: 10.9, d: 1.6 };
export const TAPE = { w: 10.04, h: 6.35, d: 1.1 };

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => at(new THREE.BoxGeometry(w, h, d), x, y, z);
const disc = (r: number, d: number, x: number, y: number, z: number) =>
  at(new THREE.CylinderGeometry(r, r, d, 24).rotateX(Math.PI / 2), x, y, z);
const merge = (list: THREE.BufferGeometry[]) =>
  mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; return n; }))!;

const FRONT = TAPE.d / 2 - 0.1;
const HUBS = [-2.12, 2.12], HUB_Y = 0.1;

const geometry = {
  shell: merge([
    new RoundedBoxGeometry(TAPE.w, TAPE.h, TAPE.d - 0.2, 3, 0.22),
    // The thicker part at the open edge
    new RoundedBoxGeometry(6.7, 1.45, TAPE.d, 2, 0.1).translate(0, -TAPE.h / 2 + 0.78, 0),
  ]),
  holes: merge([
    at(new RoundedBoxGeometry(6.4, 1.6, 0.04, 2, 0.02), 0, HUB_Y, FRONT + 0.025),
    ...[-2.4, -1.3, 1.3, 2.4].map((x, i) => disc(i % 3 ? 0.24 : 0.19, 0.04, x, -TAPE.h / 2 + (i % 3 ? 0.55 : 0.95), TAPE.d / 2 + 0.005)),
    ...[[-4.6, 2.75], [4.6, 2.75], [-4.6, -2.75], [4.6, -2.75]].map(([x, y]) => disc(0.13, 0.03, x, y, FRONT + 0.01)),
  ]),
  hubs: merge(HUBS.flatMap((x) => [
    at(new THREE.TorusGeometry(0.5, 0.1, 8, 28), x, HUB_Y, FRONT + 0.05),
    ...Array.from({ length: 6 }, (_, i) =>
      new THREE.BoxGeometry(0.09, 0.2, 0.08).translate(0, 0.36, 0).rotateZ((i / 6) * Math.PI * 2).translate(x, HUB_Y, FRONT + 0.05)),
  ])),
  reel: merge([disc(0.62, 0.02, -0.95, HUB_Y, FRONT + 0.05), box(1.7, 0.9, 0.02, 0, HUB_Y, FRONT + 0.05)]),
  label: new THREE.PlaneGeometry(LABEL.w, LABEL.h).translate(0, 0.78, FRONT + 0.012),
  back: merge([
    box(CASE.w, CASE.h, 0.1, 0, 0, -CASE.d / 2 + 0.05),
    box(0.1, CASE.h, CASE.d - 0.2, CASE.w / 2 - 0.05, 0, 0),
    box(CASE.w, 0.1, CASE.d - 0.2, 0, CASE.h / 2 - 0.05, 0), box(CASE.w, 0.1, CASE.d - 0.2, 0, -CASE.h / 2 + 0.05, 0),
  ]),
  lid: merge([
    at(new RoundedBoxGeometry(CASE.w, CASE.h, 0.12, 2, 0.05), CASE.w / 2, 0, CASE.d / 2 - 0.06),
    box(0.1, CASE.h, CASE.d - 0.2, 0.05, 0, 0),
  ]),
  card: new THREE.PlaneGeometry(CARD.w, CARD.h),
  spine: new THREE.PlaneGeometry(SPINE.w, SPINE.h).rotateZ(Math.PI / 2).rotateY(-Math.PI / 2),
};

const material = {
  dark: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.6 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.5 }),
  reel: new THREE.MeshStandardMaterial({ color: 0x4a2f22, roughness: 0.35 }),
  clear: new THREE.MeshPhysicalMaterial({
    color: 0xdfe8ea, transparent: true, opacity: 0.16, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, depthWrite: false,
  }),
};

const shells = new Map<number, THREE.Material>();
const shellMaterial = (color: number) => {
  let m = shells.get(color);
  if (!m) shells.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.55 })));
  return m;
};

function mesh(g: THREE.BufferGeometry, m: THREE.Material, shadow = false) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = shadow;
  o.receiveShadow = shadow;
  return o;
}

export function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const printed = (map: THREE.Texture | null) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.65, shadowSide: THREE.DoubleSide });

export interface TapeModel { root: THREE.Group; label: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> }

/** Lies in landscape format, label readable. */
export function tapeModel(color: number, map: THREE.Texture): TapeModel {
  const root = new THREE.Group();
  const label = mesh(geometry.label, printed(map)) as TapeModel['label'];
  label.receiveShadow = true;
  root.add(mesh(geometry.shell, shellMaterial(color), true), label, mesh(geometry.holes, material.dark), mesh(geometry.reel, material.reel), mesh(geometry.hubs, material.white));
  return { root, label };
}

export interface CaseModel {
  root: THREE.Group;
  /** Turns around the left edge. */
  lid: THREE.Group;
  front: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  spine: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
}

export function caseModel(front: THREE.Texture, side: THREE.Texture): CaseModel {
  const root = new THREE.Group();
  const lid = new THREE.Group();
  lid.position.x = -CASE.w / 2;
  const card = mesh(geometry.card, printed(front), true) as CaseModel['front'];
  card.material.side = THREE.DoubleSide;
  card.position.set(CASE.w / 2 + 0.05, 0, CASE.d / 2 - 0.16);
  const edge = mesh(geometry.spine, printed(side)) as CaseModel['spine'];
  edge.position.set(-0.004, 0, 0);
  lid.add(card, edge, mesh(geometry.lid, material.clear));
  root.add(mesh(geometry.back, material.clear), lid);
  return { root, lid, front: card, spine: edge };
}

/** Side B of a cassette. Only added close up, nobody sees it on the table. */
export function tapeBack(map: THREE.Texture) {
  const back = new THREE.Group();
  back.add(mesh(geometry.label, printed(map)), mesh(geometry.holes, material.dark), mesh(geometry.reel, material.reel), mesh(geometry.hubs, material.white));
  back.rotation.y = Math.PI;
  return back;
}

/** Paper back with the tracks, seen when a case is turned around. */
export function caseBack(map: THREE.Texture) {
  const back = mesh(geometry.card, printed(map));
  back.rotation.y = Math.PI;
  back.position.z = -CASE.d / 2 + 0.12;
  return back;
}
