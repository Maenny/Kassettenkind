import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import cassetteUrl from './models/cassette.glb?url';

/**
 * Cassette, case and inlay from models/cassette, used on the table and in the
 * players. Shapes are shared, so a full table stays cheap. 1 unit = 1 cm.
 */
export const CASE = { w: 7, h: 10.9, d: 1.7 };
export const TAPE = { w: 10.04, h: 6.38, d: 1.2 };
/** The label lies in a recess, a little above the middle. */
export const LABEL = { w: 9, h: 4.3, y: 0.78 };
/** The inlay from flap to front edge. */
export const CARD = { w: 9.74, h: 10.44 };
const HUB = 0.78, FULL = 2.3; // radius of an empty and of a full reel

export interface ShellStyle {
  shell: number;
  relief: 'grid' | 'grain' | 'frost';
  clear?: boolean;
  /** Dark panel around reels and window. */
  pill: boolean;
}

/** See-through plastic: nearly invisible from the front, brighter at the edges, with strong reflections. */
export function clearPlastic(color = 0xe6eef0, opacity = 0.12, rim = 0.5, polish = 1, rough = 0.09): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color, transparent: true, opacity, roughness: rough, clearcoat: polish, clearcoatRoughness: 0.05, depthWrite: false, premultipliedAlpha: true,
  });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      // Reflections lie on top of the plastic at full strength, however clear it is.
      vec3 gloss = max(outgoingLight - totalDiffuse, vec3(0.0));
      // Faint ones would only look like fog, bright windows and lamps should stand out.
      gloss *= mix(0.06, 0.6, smoothstep(0.05, 0.4, max(gloss.r, max(gloss.g, gloss.b))));
      #ifdef TONE_MAPPING // Drawn straight to the screen, adding light counts for much more.
        gloss *= gloss / (gloss + 0.6);
      #endif
      float edge = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5);
      diffuseColor.a = clamp(diffuseColor.a * (1.0 + edge * ${(rim / Math.max(opacity, 0.01)).toFixed(2)}), 0.0, 0.92);
      outgoingLight = totalDiffuse * diffuseColor.a + gloss;
      #include <opaque_fragment>`).replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => `clear-${opacity}-${rim}`;
  return m;
}

interface Moulded { color: number; opacity: number; rough: number; ior: number; edge: number; fresnel: number; shine: number }

/**
 * Clear moulded plastic: cases and see-through cassettes. Seen from the front it
 * is hardly there and only mirrors a little. The flatter the view, the more it
 * mirrors (Fresnel). Light that enters runs along inside and comes out at the
 * edges, so these glow.
 */
function mouldedPlastic({ color, opacity, rough, ior, edge, fresnel, shine }: Moulded): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color, transparent: true, opacity, roughness: rough, ior, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, // see cassetteKit
  });
  const f = (n: number) => n.toFixed(4);
  m.onBeforeCompile = (shader) => {
    // All walls are straight. Where the shape points in between, it is a bevel, a rounding or a cut.
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vShape;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShape = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vShape;')
      .replace('#include <opaque_fragment>', `
      vec3 shape = abs(normalize(vShape));
      float edge = smoothstep(0.004, 0.12, 1.0 - max(shape.x, max(shape.y, shape.z)));
      float fresnel = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 4.0);
      vec3 gloss = max(outgoingLight - totalDiffuse, vec3(0.0));
      // The even glow of the room would only be a grey veil, windows and lamps are what one sees.
      // Single lamps are held back, or they would glitter.
      gloss = min(gloss * gloss / (gloss + 0.12) * ${f(shine)}, vec3(1.0));
      float shown = opacity / ${f(opacity)}; // less than 1 while it fades in
      diffuseColor.a = clamp(diffuseColor.a + (edge * ${f(edge)} + fresnel * ${f(fresnel)}) * shown, 0.0, 0.9);
      // Light collects in the edges, so they are brighter than the plastic itself.
      vec3 body = mix(totalDiffuse, vec3(dot(totalDiffuse, vec3(0.3333))) * 0.5 + totalDiffuse * 0.8, edge);
      outgoingLight = body * diffuseColor.a + gloss * shown;
      #ifdef TONE_MAPPING
        // Drawn straight to the screen, colours are adapted before they are mixed. Thin layers would turn
        // milky, so the colour is adapted at full strength and thinned out afterwards.
        diffuseColor.a = clamp(max(diffuseColor.a, max(gloss.r, max(gloss.g, gloss.b)) * shown), 0.001, 1.0);
        outgoingLight /= diffuseColor.a;
      #endif
      #include <opaque_fragment>`).replace('#include <premultiplied_alpha_fragment>', `
      #ifdef TONE_MAPPING
        gl_FragColor.rgb *= gl_FragColor.a;
      #endif`);
  };
  m.customProgramCacheKey = () => `moulded-${opacity}-${edge}-${fresnel}-${shine}`;
  return m;
}

type Mesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

interface Kit {
  part(name: string): Mesh;
  /** Reels as they are at the start of side A. */
  packs: { l: THREE.BufferGeometry; r: THREE.BufferGeometry };
  /** The tape between them, and its material: visible from both sides. */
  run: THREE.BufferGeometry;
  film: THREE.Material;
  label: THREE.BufferGeometry;
  clearCase: THREE.Material;
  window: THREE.Material;
  caster: THREE.BufferGeometry;
  unseen: THREE.Material;
  shells: Map<string, THREE.MeshStandardMaterial>;
}

/** Changes the radius of a reel. The hole in the middle stays as it is. */
export function windReel(g: THREE.BufferGeometry, original: ArrayLike<number>, radius: number) {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let v = 0; v < p.count; v++) {
    const x = original[v * 3], y = original[v * 3 + 1];
    const k = Math.hypot(x, y) > 0.75 ? radius : 1;
    p.setXY(v, x * k, y * k);
  }
  p.needsUpdate = true;
}

const ROLLER = { x: 4.15, y: -2.5, r: 0.33 }, HUB_AT = { x: 2.125, y: 0.2 }, TAPE_WIDE = 0.2;
const BENDS = 10; // steps around a roller

/**
 * The tape between the reels: off the outside of the left one, around the left
 * roller, along the open edge, around the right roller and onto the right reel.
 * Wider than the rollers, so in the openings only tape is to be seen.
 */
export function layTape(g: THREE.BufferGeometry, left: number, right: number) {
  const half = (radius: number) => {
    // Outer common tangent of reel and roller, worked out for the right side.
    const dx = ROLLER.x - HUB_AT.x, dy = ROLLER.y - HUB_AT.y;
    const angle = Math.atan2(dy, dx) + Math.acos((radius - ROLLER.r) / Math.hypot(dx, dy));
    const at = (c: { x: number; y: number }, r: number, a: number) => [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r];
    const points = Array.from({ length: BENDS + 1 }, (_, i) => at(ROLLER, ROLLER.r, -Math.PI / 2 + ((angle + Math.PI / 2) * i) / BENDS));
    return [...points, at(HUB_AT, radius, angle)]; // from the middle outwards
  };
  const line = [...half(left).map(([x, y]) => [-x, y]).reverse(), ...half(right)];
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  line.forEach(([x, y], i) => { p.setXYZ(i * 2, x, y, -TAPE_WIDE); p.setXYZ(i * 2 + 1, x, y, TAPE_WIDE); });
  p.needsUpdate = true;
  g.computeVertexNormals();
}

export function tapeGeometry(left: number, right: number) {
  const n = 2 * (BENDS + 2), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
  g.setIndex(Array.from({ length: n - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]).flat());
  layTape(g, left, right);
  g.computeBoundingSphere();
  return g;
}

/** Radii of both reels. The wound area moves from one to the other, not the radius. */
export function reelRadii(progress: number): [number, number] {
  const r = (p: number) => Math.sqrt(HUB ** 2 + (FULL ** 2 - HUB ** 2) * p);
  return [r(1 - progress), r(progress)];
}

let loading: Promise<Kit> | null = null;

export function cassetteKit(): Promise<Kit> {
  loading ??= new GLTFLoader().loadAsync(cassetteUrl).then(({ scene }) => {
    const part = (name: string) => {
      const o = scene.getObjectByName(name);
      if (!o) throw new Error(`The cassette has no part "${name}"`);
      return o as Mesh;
    };
    // Surfaces seen edge-on shine through the paper in front of them as bright dots, so they step back a little.
    scene.traverse((o) => {
      const m = (o as Mesh).material;
      if (m && !m.name.startsWith('card_')) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    });
    // The upright edge of a reel would shine through the label as a dotted line, so it steps back a little.
    Object.assign(part('pack_l').material, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    Object.assign(part('pack_r').material, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    const reel = (radius: number) => {
      const g = part('pack_l').geometry.clone();
      windReel(g, part('pack_l').geometry.getAttribute('position').array, radius);
      g.computeBoundingSphere();
      return g;
    };
    const [l, r] = reelRadii(0);
    return {
      part,
      packs: { l: reel(l), r: reel(r) },
      run: tapeGeometry(l, r),
      film: Object.assign(part('pack_l').material.clone(), { side: THREE.DoubleSide, polygonOffset: false }),
      label: new THREE.PlaneGeometry(LABEL.w, LABEL.h).translate(0, LABEL.y, 0.411),
      clearCase: mouldedPlastic({ color: 0xe9f2f4, opacity: 0.012, rough: 0.06, ior: 1.59, edge: 0.5, fresnel: 0.1, shine: 1.6 }),
      window: clearPlastic(0xe6eef0, 0.14, 0.3),
      caster: new THREE.BoxGeometry(TAPE.w - 0.1, TAPE.h - 0.1, 0.6),
      unseen: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
      shells: new Map(),
    };
  });
  loading.catch(() => { loading = null; }); // the next cassette tries again
  return loading;
}

/** Paper with a see-through cut-out. No soft transparency, so it never fights with the clear plastic. */
export const printed = (map: THREE.Texture) => {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.65, alphaTest: 0.5, shadowSide: THREE.DoubleSide });
  m.userData.print = true; // belongs to one cassette, everything else is shared
  return m;
};

function shellMaterial(kit: Kit, style: ShellStyle): THREE.MeshStandardMaterial {
  const key = `${style.shell}${style.relief}${style.clear ? 'c' : ''}`;
  const from = kit.part({ grid: 'tape_shell', grain: 'tape_grain', frost: 'tape_frost' }[style.relief]).material;
  let m = kit.shells.get(key);
  if (!m) {
    if (style.clear) {
      // Smoky, slightly rough plastic: reels and tape show through, the edges are bright.
      m = mouldedPlastic({ color: style.shell, opacity: 0.28, rough: 0.34, ior: 1.55, edge: 0.32, fresnel: 0.25, shine: 1.2 });
      m.normalMap = from.normalMap;
      m.normalScale.set(1.2, 1.2);
    } else {
      m = from.clone();
      m.color.set(style.shell);
    }
    // Its upright edges step back a little as well, otherwise they glitter through the inlay.
    Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    kit.shells.set(key, m);
  }
  return m;
}

export interface Tape {
  /** Lies in landscape format with the label to the viewer. */
  root: THREE.Group;
  label: Mesh;
  hubs: [THREE.Object3D, THREE.Object3D];
  packs: [Mesh, Mesh];
  /** The tape between the reels, only where it can be seen. */
  run: Mesh | null;
}

/** How the cassette lies in its case: open edge at the hinge, as in a real one. */
export const IN_CASE = -Math.PI / 2;

/** `close` adds the small parts nobody sees on the table. */
export async function makeTape(style: ShellStyle, map: THREE.Texture, close: boolean): Promise<Tape> {
  const kit = await cassetteKit();
  const root = new THREE.Group();
  const add = (name: string, options: { geometry?: THREE.BufferGeometry; material?: THREE.Material; shadow?: boolean; order?: number } = {}) => {
    const from = kit.part(name);
    const m = new THREE.Mesh(options.geometry ?? from.geometry, options.material ?? from.material) as unknown as Mesh;
    m.position.copy(from.position);
    m.castShadow = m.receiveShadow = !!options.shadow;
    m.renderOrder = options.order ?? 0;
    root.add(m);
    return m;
  };
  const shell = add('tape_shell', { material: shellMaterial(kit, style), order: style.clear ? 2 : 0 });
  shell.receiveShadow = true;
  // A plain box throws the shadow. The fine relief of the shell would cover itself with dotted lines.
  const shadow = new THREE.Mesh(kit.caster, kit.unseen);
  shadow.castShadow = true;
  shadow.raycast = () => {};
  root.add(shadow);
  const label = new THREE.Mesh(kit.label, printed(map)) as unknown as Mesh;
  label.receiveShadow = true;
  root.add(label);
  const packs: Tape['packs'] = [add('pack_l', { geometry: kit.packs.l }), add('pack_r', { geometry: kit.packs.r })];
  const hubs: Tape['hubs'] = [add('hub_l'), add('hub_r')];
  add('tape_window', { material: kit.window, order: 2 });
  add('tape_screws');
  if (style.pill) add('tape_pill');
  let run: Mesh | null = null;
  if (close || style.clear) {
    for (const name of ['tape_rollers', 'tape_pad']) add(name);
    run = new THREE.Mesh(kit.run, kit.film) as unknown as Mesh;
    root.add(run);
  }
  if (close) {
    const back = new THREE.Mesh(kit.label, label.material);
    back.rotation.y = Math.PI;
    root.add(back);
  }
  return { root, label, hubs, packs, run };
}

export interface Case {
  /** Stands upright with the front to the viewer. */
  root: THREE.Group;
  /** Turns around the hinge on the left and takes the inlay along. */
  lid: THREE.Group;
  card: Mesh;
  /** Inside of the inlay. Hidden on the table, where it would shine past the edge. */
  paper: Mesh;
}

export async function makeCase(map: THREE.Texture): Promise<Case> {
  const kit = await cassetteKit();
  const root = new THREE.Group(), lid = new THREE.Group();
  const mesh = (name: string, material?: THREE.Material, shadow = false, order = 0) => {
    const m = new THREE.Mesh(kit.part(name).geometry, material ?? kit.part(name).material) as unknown as Mesh;
    m.castShadow = m.receiveShadow = shadow;
    m.renderOrder = order;
    return m;
  };
  lid.position.copy(kit.part('case_lid').position);
  map.flipY = false; // the shape comes from a glTF file, where pictures start at the top
  const card = mesh('case_card', printed(map), true);
  // It lies close behind the clear front, so both step back by the same amount.
  Object.assign(card.material, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const paper = mesh('case_paper');
  paper.visible = false;
  lid.add(card, paper, mesh('case_lid', kit.clearCase, false, 3));
  const base = mesh('case_base', kit.clearCase, false, 1);
  base.position.copy(kit.part('case_base').position);
  root.add(base, lid);
  return { root, lid, card, paper };
}

export function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
