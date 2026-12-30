import * as THREE from 'three';
import { room } from '../scene/light';
import './browser.css';
import { loadCover } from '../library/cover';
import { store } from '../settings';
import { contents, type Album } from '../library/types';
import * as art from './art';
import { Blur } from './blur';
import { keepPrint, keptPrint, tidyPrints } from './prints';
import { CASE, IN_CASE, TAPE, makeCase, makeTape, texture, type Case } from '../scene/cassette';

export type LibraryState = 'none' | 'locked' | 'reading' | 'ready';

export interface BrowserEvents {
  onInsert(album: Album): void;
  onChooseFolder(): void;
  /** Leave the collection without choosing. */
  onClose(): void;
  /** A cassette is on its way into the player. Still inside the click, so a browser may ask for permission. */
  onTake?(album: Album): void;
  /** For the website: always there as a part of the page, which scrolls with the mouse wheel. */
  embedded?: boolean;
}

const TILT = -0.52; // the rows lie at an angle, as on the reference picture
const CELL = { w: 9.4, h: 13.2 };
const FOV = 28;
const ZOOM = { min: 34, start: 72, max: 150 };
const CLICK = 5; // pixels a click may move
const DOUBLE = 380; // milliseconds
const KEEP = 140; // finished cassettes kept in memory
const OVERVIEW_PX = 58, CLOSE_PX = 150; // print resolution per centimetre

const slow = matchMedia('(prefers-reduced-motion: reduce)');
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface Item {
  album: Album;
  /** Place on the table and where it is heading while the collection is sorted. */
  pos: THREE.Vector2;
  goal: THREE.Vector2;
  angle: number;
  holder: THREE.Group | null;
  kind: 'case' | 'tape';
  model: Case | null;
  /** The paper label of a cassette without case. */
  label: THREE.Mesh | null;
  loading: boolean;
  /** Title or cover changed. The old model stays on the table until the new one is ready. */
  stale: boolean;
  /** Made while the files could not be read, so a cover may be missing. */
  unsure: boolean;
  /** Printing inks for the label, taken from the cover. */
  inks: art.LabelColors | null;
  /** 1 is in the air, 0 lies on the table. */
  drop: number;
  /** Falls onto the table when the collection appears for the first time. */
  fall: { t: number; height: number } | null;
  lift: number;
  used: number;
  /** What the sharp version replaced while the cassette is held up close. */
  far: { map?: THREE.Texture; root?: THREE.Object3D; label?: THREE.Mesh } | null;
}

interface Focus {
  item: Item;
  t: number;
  goal: 0 | 1;
  spin: THREE.Quaternion;
  /** Progress of putting the cassette into the player, or -1. */
  load: number;
  tape: THREE.Group | null;
}

/** As soon as possible. Unlike timers and frames this is not slowed down while the window is hidden. */
const channel = new MessageChannel();
const calls: (() => void)[] = [];
channel.port1.onmessage = () => calls.shift()?.();
const soon = (run: () => void) => { calls.push(run); channel.port2.postMessage(0); };

/** Shapes and plain materials are shared, only the prints belong to one cassette. */
function free(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m?.userData.print) { m.map?.dispose(); m.dispose(); }
  });
}

/** The collection: cassettes on a table to drag around, pick up and play. */
export class TapeBrowser {
  readonly root = document.createElement('section');
  private canvas = document.createElement('canvas');
  private search = document.createElement('input');
  private swatches = document.createElement('div');
  private caption = document.createElement('p');
  private empty = document.createElement('div');
  private emptyText = document.createElement('p');
  private choose = document.createElement('button');
  private waiting = document.createElement('div');
  private reopen = document.createElement('button');
  private active = false;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1.6, 5, 400);
  private blur: Blur;
  private table: THREE.Mesh;
  private sun = new THREE.DirectionalLight(0xffecd2, 2.9);
  /** Throws the shadow of the cassette that is being picked up or put back. */
  private shade = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  private tone = new THREE.Color();

  private items = new Map<string, Item>();
  private order: Item[] = [];
  private bounds = new THREE.Vector2();
  private state: LibraryState = 'none';
  private view = new THREE.Vector3(0, 0, ZOOM.start);
  private zoomGoal = ZOOM.start;
  private speed = new THREE.Vector2();
  private hovered: Item | null = null;
  private focus: Focus | null = null;
  private drag: { id: number; x: number; y: number; far: boolean; turn: boolean; click: boolean; time: number } | null = null;
  private click = { time: -Infinity, id: '' };
  private frame = 0;
  private last = 0;
  private blurValid = false;
  private jobs = 0;
  private found = 0;
  private placed = false;
  private shown = false;
  private current = '';
  /** While cassettes fall in: seconds until the next one may start, otherwise null. */
  private rain: number | null = null;
  /** The shower starts when everything in view is ready, so that nothing has to be made while it falls. */
  private rainFrom = 0;
  private dry: 'waiting' | 'off' = 'waiting';
  /** All materials are ready for the graphics card. Starts with the first cassettes and runs beside making them. */
  private warm: 'no' | 'busy' | 'yes' = 'no';
  private lit: Promise<unknown>;
  private pumping = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(container: HTMLElement, private events: BrowserEvents) {
    this.root.className = 'tapes';
    this.root.hidden = !events.embedded;
    this.root.setAttribute('aria-label', 'Your cassettes');
    this.canvas.tabIndex = 0;
    Object.assign(this.search, { type: 'search', placeholder: 'Search' });
    this.search.setAttribute('aria-label', 'Search cassettes');
    this.caption.className = 'caption';
    const top = document.createElement('div');
    top.className = 'top';
    top.append(this.search);
    this.reopen.type = 'button';
    this.reopen.className = 'reopen';
    this.reopen.textContent = 'Reopen my folder';
    this.reopen.onclick = () => events.onChooseFolder();
    top.append(this.reopen);
    if (events.embedded) {
      const close = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Back to the player' });
      close.onclick = () => events.onClose();
      top.append(close);
    }
    const vignette = document.createElement('div');
    vignette.className = 'vignette';
    this.swatches.className = 'swatches';
    this.swatches.setAttribute('role', 'group');
    this.swatches.setAttribute('aria-label', 'Colour of the table');
    for (const { id, name, color } of art.TABLES) {
      const b = Object.assign(document.createElement('button'), { type: 'button', title: name });
      b.setAttribute('aria-label', name);
      b.dataset.id = id;
      b.style.background = color;
      b.onclick = () => this.paint(id);
      this.swatches.append(b);
    }
    if (events.embedded) {
      for (const [sign, name, k] of [['−', 'Zoom out', 1.25], ['+', 'Zoom in', 0.8]] as const) {
        const b = Object.assign(document.createElement('button'), { type: 'button', title: name, textContent: sign, className: 'zoom' });
        b.setAttribute('aria-label', name);
        b.onclick = () => { this.zoomGoal = clamp(this.zoomGoal * k, ZOOM.min, ZOOM.max); this.invalidate(); };
        this.swatches.append(b);
      }
    }
    this.empty.className = 'empty';
    this.choose.type = 'button';
    this.choose.onclick = () => events.onChooseFolder();
    this.empty.append(this.emptyText, this.choose);
    this.waiting.className = 'waiting';
    this.waiting.setAttribute('role', 'status');
    this.waiting.innerHTML = `<div class="spin"><svg viewBox="0 0 120 76" aria-hidden="true">
      <rect x="2" y="2" width="116" height="72" rx="7" fill="#f0902f"/>
      <rect x="11" y="10" width="98" height="43" rx="4" fill="#f4ecd8"/>
      <path d="M18 18h84" stroke="#2a1a10" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>
      <rect x="24" y="25" width="72" height="22" rx="11" fill="#2a1a10"/>
      <g class="reel"><circle cx="37" cy="36" r="7" fill="#f4ecd8"/><path d="M37 30v12M31.8 33l10.4 6M31.8 39l10.4-6" stroke="#2a1a10" stroke-width="2"/></g>
      <g class="reel"><circle cx="83" cy="36" r="7" fill="#f4ecd8"/><path d="M83 30v12M77.8 33l10.4 6M77.8 39l10.4-6" stroke="#2a1a10" stroke-width="2"/></g>
      <path d="M28 74l5-14h54l5 14z" fill="#b8601a"/></svg></div><p>loading your library ...</p>`;
    this.root.append(this.canvas, vignette, top, this.swatches, this.caption, this.empty, this.waiting);
    container.append(this.root);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas }); // edges are smoothed in Blur
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.autoClear = false;
    this.lit = room(this.renderer, this.scene, 'table').catch(console.error).then(() => { this.blurValid = false; this.invalidate(); });
    this.blur = new Blur(this.renderer);

    const surface = texture(art.table());
    surface.wrapS = surface.wrapT = THREE.RepeatWrapping;
    surface.repeat.set(9, 9);
    const board = new THREE.MeshStandardMaterial({ map: surface, roughness: 0.75 });
    board.onBeforeCompile = (shader) => {
      // A second, larger and turned look at the same picture, so that no pattern shows when zoomed out.
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec3 far_ = texture2D(map, mat2(0.28, 0.21, -0.21, 0.28) * vMapUv + 0.37).rgb;
        diffuseColor.rgb *= clamp(1.0 + (far_.g - ${art.TABLE_MEAN.toFixed(4)}) * 1.6, 0.75, 1.3);`);
    };
    this.table = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), board);
    this.table.receiveShadow = true;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.sun.layers.enableAll();
    this.shade.visible = false;
    this.shade.castShadow = true;
    this.scene.add(this.table, this.shade, this.sun, this.sun.target);
    this.paint(store.get('table', 'green'), true);

    this.canvas.addEventListener('pointerdown', this.down);
    this.canvas.addEventListener('pointermove', this.move);
    this.canvas.addEventListener('pointerup', this.up);
    this.canvas.addEventListener('pointercancel', () => { this.drag = null; });
    this.canvas.addEventListener('pointerleave', () => this.hover(null));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', this.wheel, { passive: false });
    this.root.addEventListener('keydown', this.key);
    this.search.addEventListener('input', () => { this.placed = false; this.layOut(); });
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    this.setAlbums([], 'none');
  }

  get open() { return this.active; }

  /** `keep` leaves the view where it was last time. */
  show(open: boolean, keep = false) {
    this.active = open;
    if (!this.events.embedded) this.root.hidden = !open;
    if (!open) return;
    this.last = 0;
    this.dropFocus();
    this.resize();
    if (!keep || !this.shown) this.goTo(this.current);
    this.shown = true;
    if (!this.events.embedded) this.canvas.focus();
    this.invalidate();
  }

  /** Changes the colour of the table, softly unless `at once`. */
  private paint(id: string, atOnce = false) {
    const { id: chosen, color } = art.TABLES.find((t) => t.id === id) ?? art.TABLES[2];
    for (const b of this.swatches.querySelectorAll('[data-id]')) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === chosen));
    this.root.style.backgroundColor = color;
    this.tone.set(color).multiplyScalar(3.5); // makes up for the grey of the picture
    if (atOnce) (this.table.material as THREE.MeshStandardMaterial).color.copy(this.tone);
    else store.set('table', chosen);
    this.blurValid = false;
    this.invalidate();
  }

  setCurrent(id: string) { this.current = id; }

  setAlbums(albums: Album[], state: LibraryState) {
    this.state = state;
    if (!this.items.size && albums.length && !slow.matches) { this.rain = 0; this.rainFrom = performance.now(); this.dry = 'waiting'; }
    const seen = new Set<string>();
    for (const album of albums) {
      seen.add(album.id);
      const old = this.items.get(album.id);
      if (old) {
        // Tags arrive step by step, so title or cover may have changed.
        const changed = old.album.title !== album.title || old.album.artist !== album.artist || old.album.cover?.path !== album.cover?.path
          || art.inlayNumber(old.album) !== art.inlayNumber(album) || contents(old.album).join() !== contents(album).join();
        old.album = album;
        if (old.unsure && state !== 'locked') { old.unsure = false; old.stale = true; }
        if (changed) old.stale = true;
        continue;
      }
      const h = art.hash(album.id);
      this.items.set(album.id, {
        album, pos: new THREE.Vector2(NaN, NaN), goal: new THREE.Vector2(), angle: ((h % 100) / 100 - 0.5) * 0.05,
        holder: null, kind: 'case', model: null, label: null, loading: false, stale: false, unsure: false, inks: null, drop: 1, fall: null, lift: 0, used: 0, far: null,
      });
    }
    for (const [id, item] of this.items) {
      if (seen.has(id)) continue;
      if (this.focus?.item === item) this.dropFocus();
      this.dispose(item);
      this.items.delete(id);
    }
    this.order = albums.map((a) => this.items.get(a.id)!);
    this.layOut();
    if (state === 'ready') void tidyPrints(albums);
  }

  // ---- Placement --------------------------------------------------------------

  private layOut() {
    const words = this.search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const list = this.order.filter((i) => {
      const text = `${i.album.artist} ${i.album.title}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    const shown = new Set(list);
    for (const i of this.items.values()) if (!shown.has(i)) { this.dispose(i); i.pos.set(NaN, NaN); }

    const columns = Math.max(1, Math.ceil(Math.sqrt(list.length * (CELL.h / CELL.w) * 1.35)));
    const rows = Math.ceil(list.length / columns);
    list.forEach((item, i) => {
      const c = i % columns, r = Math.floor(i / columns);
      const h = art.hash(item.album.id);
      const x = (c - (columns - 1) / 2) * CELL.w + (((h >> 8) % 100) / 100 - 0.5) * 0.5;
      // Every other column is shifted by half a cassette.
      const y = ((rows - 1) / 2 - r) * CELL.h - (c % 2 ? CELL.h / 2 : 0) + CELL.h / 4 + (((h >> 16) % 100) / 100 - 0.5) * 0.5;
      item.goal.set(x, y);
    });
    // Columns are shifted and the last row may be short, so the middle is worked out from what is there.
    const box = new THREE.Box2().setFromPoints(list.map((i) => i.goal)), middle = box.getCenter(new THREE.Vector2());
    for (const item of list) {
      item.goal.sub(middle).rotateAround(new THREE.Vector2(), TILT);
      if (Number.isNaN(item.pos.x)) item.pos.copy(item.goal);
    }
    this.bounds.set(Math.max(0, (columns - 1) / 2) * CELL.w, Math.max(0, rows / 2) * CELL.h);
    if (!this.placed && list.length) { this.placed = true; this.goTo(this.current); }

    const total = this.order.length;
    this.search.placeholder = `Search ${total} cassette${total === 1 ? '' : 's'}`;
    this.found = list.length;
    this.showWaiting();
    this.search.hidden = !total;
    this.reopen.hidden = !(total && this.state === 'locked');
    this.choose.hidden = total > 0 || this.state === 'reading';
    this.choose.textContent = this.state === 'locked' ? 'Reopen my folder' : 'Choose folder';
    this.emptyText.textContent = total ? 'Nothing found.' : {
      none: 'Choose the folder with your radio plays, podcasts or music. Your files stay on this computer.',
      locked: 'Your browser needs a click to open your folder again.',
      reading: '',
      ready: 'No audio files found in this folder.',
    }[this.state];
    this.invalidate();
  }

  /** The turning cassette stays until the first real one falls onto the table. */
  private showWaiting() {
    const busy = this.order.length ? this.found > 0 && this.rain !== null && this.dry !== 'off' : this.state === 'reading';
    if (this.waiting.hidden === busy) this.waiting.hidden = !busy;
    this.empty.hidden = busy || this.found > 0;
  }

  /** Moves the view to a cassette, or to the middle of the collection. */
  private goTo(id: string) {
    const item = this.items.get(id);
    this.speed.set(0, 0);
    this.view.setX(item && !this.search.value ? item.goal.x : 0);
    this.view.setY(item && !this.search.value ? item.goal.y : 0);
    this.invalidate();
  }

  /** Half the visible height on the table. */
  private get reach() { return this.view.z * Math.tan(THREE.MathUtils.degToRad(FOV / 2)); }

  private limitView() {
    const p = new THREE.Vector2(this.view.x, this.view.y).rotateAround(new THREE.Vector2(), -TILT);
    p.set(clamp(p.x, -this.bounds.x, this.bounds.x), clamp(p.y, -this.bounds.y, this.bounds.y));
    p.rotateAround(new THREE.Vector2(), TILT);
    this.view.setX(p.x);
    this.view.setY(p.y);
  }

  // ---- Building ---------------------------------------------------------------

  private async build(item: Item) {
    item.loading = true;
    item.stale = false;
    this.jobs++;
    const { album } = item;
    try {
      const kept = await keptPrint(album);
      const cover = kept === undefined ? await loadCover(album).catch(() => null) : null;
      if (kept === undefined) await this.turn(); // a kept print is there at once
      if (this.items.get(album.id) !== item) { cover?.image.close(); kept?.image.close(); return; } // gone meanwhile
      const holder = new THREE.Group();
      let model: Case | null = null, label: THREE.Mesh | null = null, print: THREE.Texture;
      if (kept || cover) { // only cassettes with a cover have a case
        let canvas: HTMLCanvasElement;
        if (kept) {
          item.inks = kept.inks;
          canvas = art.copy(kept.image);
          kept.image.close();
        } else {
          const inlay = await art.inlayOf(album);
          item.inks = art.labelColors(cover!.image);
          canvas = art.card(album, cover!, inlay, OVERVIEW_PX);
          cover!.image.close();
          void keepPrint(album, { canvas, inks: item.inks });
        }
        print = texture(canvas);
        model = await makeCase(print);
        model.root.position.z = CASE.d / 2;
        holder.add(model.root);
      } else {
        if (kept === undefined && this.state === 'locked') item.unsure = true;
        else if (kept === undefined) void keepPrint(album, null);
        print = texture(art.label(album, OVERVIEW_PX));
        const tape = await makeTape(art.styleOf(album), print, false);
        label = tape.label;
        tape.root.rotation.z = Math.PI / 2; // lies upright like the cases
        tape.root.position.z = TAPE.d / 2;
        holder.add(tape.root);
      }
      this.renderer.initTexture(print); // onto the graphics card now, not in the middle of a movement
      if (this.focus?.item === item) { item.stale = true; free(holder); return; } // it is being looked at, change it later
      const before = item.holder;
      if (before) { holder.position.copy(before.position); holder.rotation.copy(before.rotation); holder.visible = before.visible; this.clear(item); }
      Object.assign(item, { holder, model, label, kind: model ? 'case' : 'tape' });
      if (!before) {
        item.drop = 1;
        if (this.rain !== null) {
          item.drop = 0;
          item.fall = { t: -1, height: this.view.z * 0.9 }; // waits for its turn
          holder.visible = false;
        }
      }
      this.scene.add(holder);
    } finally {
      item.loading = false;
      this.jobs--;
      this.blurValid = false;
      this.invalidate();
    }
  }

  /** Only one cassette is drawn per frame, so moving the table stays smooth. */
  private turn(): Promise<unknown> {
    return (this.queue = this.queue.then(() => new Promise((next) => (this.open ? requestAnimationFrame(next) : soon(() => next(0))))));
  }

  /** Takes the model of a cassette off the table. */
  private clear(item: Item) {
    if (item.far) this.restore(item);
    if (item.holder) { this.scene.remove(item.holder); free(item.holder); }
    item.holder = item.model = item.label = null;
  }

  private dispose(item: Item) {
    this.clear(item);
    item.fall = null;
  }

  /** Makes the cassettes ready while the collection is still closed, so that it opens at once. */
  private pump() {
    if (this.pumping || this.open || !this.order.length) return;
    this.pumping = true;
    soon(() => { this.pumping = false; if (!this.open) this.supply(performance.now()); });
  }

  /** Builds what comes into view and forgets what has not been seen for long. */
  private supply(now: number) {
    if (this.warm === 'no' && this.order.length) void this.warmUp();
    const ry = this.reach + 9, rx = this.reach * this.camera.aspect + 9;
    const near = this.order.filter((i) => !Number.isNaN(i.pos.x) && Math.abs(i.goal.x - this.view.x) < rx && Math.abs(i.goal.y - this.view.y) < ry);
    near.sort((a, b) => a.goal.distanceToSquared(this.view as unknown as THREE.Vector2) - b.goal.distanceToSquared(this.view as unknown as THREE.Vector2));
    // Falling in they come row by row, so the covers are loaded in the same order.
    if (this.rain !== null) near.sort((a, b) => this.order.indexOf(a) - this.order.indexOf(b));
    for (const i of near) {
      i.used = now;
      if ((!i.holder || i.stale) && !i.loading && this.jobs < 5 && i !== this.focus?.item) void this.build(i);
    }
    const built = this.order.filter((i) => i.holder && i.used !== now && i !== this.focus?.item);
    for (const i of built) i.holder!.visible = false;
    for (const i of near) if (i.holder && !i.fall) i.holder.visible = true;
    // The shower ends when everything in view has landed. What is scrolled in later appears quietly.
    if (this.rain !== null && near.length && near.every((i) => i.holder && !i.fall)) this.rain = null;
    if (this.rain !== null && this.dry === 'waiting' && near.length) {
      const complete = near.every((i) => i.holder && !i.stale && !i.loading);
      if (complete && this.warm === 'yes' && this.open && (this.state !== 'reading' || now - this.rainFrom > 2500)) this.dry = 'off';
    }
    if (built.length > KEEP) built.sort((a, b) => a.used - b.used).slice(0, built.length - KEEP).forEach((i) => this.dispose(i));
  }

  /** Prepares all materials and the parts seen up close, so nothing stutters later. */
  private async warmUp() {
    this.warm = 'busy';
    try {
      await this.lit; // the light is part of every material
      const blank = () => texture(document.createElement('canvas'));
      const group = new THREE.Group();
      const styles = [...new Set(this.order.slice(0, 60).map((i) => art.styleOf(i.album)))];
      for (const style of styles) group.add((await makeTape(style, blank(), true)).root);
      const box = await makeCase(blank());
      box.paper.visible = true;
      group.add(box.root);
      // Materials differ for the screen and for a picture in memory, and the table is drawn into one.
      await this.blur.compile(group, this.camera, this.scene);
      group.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (!m?.userData.print) for (const map of [m?.map, m?.normalMap, m?.roughnessMap, m?.metalnessMap, m?.aoMap]) if (map?.image) this.renderer.initTexture(map);
      });
      // Drawing it once, out of sight, also prepares the shadows.
      group.position.set(this.view.x, this.view.y, 0);
      group.traverse((o) => { o.frustumCulled = false; });
      this.scene.add(group);
      this.camera.position.copy(this.view);
      this.camera.updateMatrixWorld();
      this.blur.rehearse(this.scene, this.camera);
      this.scene.remove(group);
      free(group);
    } catch (e) {
      console.error(e);
    }
    this.warm = 'yes';
    this.blurValid = false;
    this.invalidate();
  }

  // ---- Picking up ---------------------------------------------------------------

  private pickUp(item: Item) {
    if (!item.holder) return;
    if (this.focus) this.dropFocus();
    this.hover(null);
    this.speed.set(0, 0);
    const f: Focus = (this.focus = { item, t: 0, goal: 1, spin: new THREE.Quaternion(), load: -1, tape: null });
    this.shade.visible = true;
    item.holder.traverse((o) => o.layers.set(1));
    this.blurValid = false;
    const { title, artist, tracks } = item.album;
    const parts = contents(item.album).length;
    const name = Object.assign(document.createElement('b'), { textContent: title });
    const info = [artist, parts > 1 && `${parts} ${parts > tracks.length ? 'chapters' : 'tracks'}`].filter(Boolean).join(' · ');
    this.caption.replaceChildren(
      name, Object.assign(document.createElement('small'), { textContent: info }),
      Object.assign(document.createElement('small'), { textContent: 'Click again to play · click beside it to put it back · turn it with the right mouse button' }),
    );
    this.root.classList.add('focused');
    if (item.kind === 'case') this.fill(f);
    void this.sharpen(f);
    this.invalidate();
  }

  /** Puts the cassette into the case as soon as it is picked up. On the table nobody sees it. */
  private fill(f: Focus) {
    const holder = (f.tape = new THREE.Group());
    holder.rotation.order = 'YXZ';
    const { lid, paper } = f.item.model!;
    paper.visible = true;
    // It sits in the pocket of the lid, together with the inlay.
    const pocket = new THREE.Group();
    pocket.position.copy(lid.position).negate();
    pocket.add(holder);
    lid.add(pocket);
    void makeTape(art.styleOf(f.item.album), texture(art.label(f.item.album, CLOSE_PX, '', f.item.inks)), true).then(({ root }) => {
      if (this.focus !== f) { free(root); return; }
      root.rotation.z = IN_CASE;
      root.traverse((o) => o.layers.set(1));
      holder.add(root);
      this.invalidate();
    });
  }

  /** Close up the overview prints would look soft, so better ones are made. */
  private async sharpen(f: Focus) {
    const { item } = f, { album } = item;
    if (item.kind === 'tape') {
      const { root, label } = await makeTape(art.styleOf(album), texture(art.label(album, CLOSE_PX)), true);
      if (this.focus !== f || !item.label) { free(root); return; }
      const old = item.label.parent!;
      root.position.copy(old.position);
      root.rotation.copy(old.rotation);
      root.traverse((o) => o.layers.set(1));
      old.parent!.add(root);
      old.removeFromParent();
      item.far = { root: old, label: item.label };
      item.label = label;
    } else {
      const cover = await loadCover(album).catch(() => null);
      if (!cover) return;
      const inlay = await art.inlayOf(album);
      if (this.focus === f && item.model) {
        const m = item.model.card.material;
        item.far = { map: m.map! };
        m.map = Object.assign(texture(art.card(album, cover, inlay, CLOSE_PX)), { flipY: false });
      }
      cover.image.close();
    }
    this.invalidate();
  }

  /** Gives a cassette its overview print back. The model itself stays, so it never disappears. */
  private restore(item: Item) {
    const { far } = item;
    item.far = null;
    if (!far) return;
    if (far.map && item.model) {
      const m = item.model.card.material;
      m.map!.dispose();
      m.map = far.map;
    }
    if (far.root && item.label) {
      const sharp = item.label.parent!;
      sharp.parent!.add(far.root);
      sharp.removeFromParent();
      free(sharp);
      item.label = far.label!;
    }
  }

  private putBack() {
    if (this.focus && this.focus.load < 0) { this.focus.goal = 0; this.root.classList.remove('focused'); this.blurValid = false; this.invalidate(); }
  }

  private insert() {
    const f = this.focus;
    if (!f || f.load >= 0) return;
    this.events.onTake?.(f.item.album);
    f.goal = 1;
    f.load = 0;
    this.invalidate();
  }

  /** Puts the cassette back on the table at once. */
  private dropFocus() {
    const f = this.focus;
    this.focus = null;
    this.root.classList.remove('focused');
    if (!f) return;
    const { item } = f;
    this.shade.visible = false;
    if (f.tape) { f.tape.parent!.removeFromParent(); free(f.tape); }
    if (item.model) { item.model.paper.visible = false; item.model.lid.rotation.y = 0; }
    this.restore(item);
    item.holder?.traverse((o) => o.layers.set(0));
    item.lift = item.drop = 0;
    this.blurValid = false;
    this.invalidate();
  }

  // ---- Input ----------------------------------------------------------------------

  private toTable(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    const ny = 1 - ((e.clientY - r.top) / r.height) * 2, nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    return { nx, ny, x: this.view.x + nx * this.reach * this.camera.aspect, y: this.view.y + ny * this.reach };
  }

  private itemAt(e: PointerEvent): Item | null {
    const { nx, ny } = this.toTable(e);
    // The tops of the cassettes are a little closer to the eye than the table.
    const k = (this.view.z - 1.3) / this.view.z;
    const p = new THREE.Vector2(this.view.x + nx * this.reach * this.camera.aspect * k, this.view.y + ny * this.reach * k);
    for (const i of this.order) {
      if (!i.holder?.visible || i.fall || i === this.focus?.item || Math.abs(i.pos.x - p.x) > 8 || Math.abs(i.pos.y - p.y) > 8) continue;
      const q = p.clone().sub(i.pos).rotateAround(new THREE.Vector2(), -(TILT + i.angle));
      const [w, h] = i.kind === 'case' ? [CASE.w, CASE.h] : [TAPE.h, TAPE.w];
      if (Math.abs(q.x) < w / 2 && Math.abs(q.y) < h / 2) return i;
    }
    return null;
  }

  private onFocused(e: PointerEvent): boolean {
    if (!this.focus?.item.holder) return false;
    const { nx, ny } = this.toTable(e);
    const ray = new THREE.Raycaster();
    ray.layers.enableAll();
    ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    return ray.intersectObject(this.focus.item.holder, true).length > 0;
  }

  private down = (e: PointerEvent) => {
    this.canvas.focus({ preventScroll: true });
    if ((e.button !== 0 && e.button !== 2) || this.drag) return;
    // Turning works as with the player: right button, or Ctrl and left. A finger has no buttons.
    const turn = e.button === 2 || e.ctrlKey || e.pointerType === 'touch';
    if (e.button === 2 && !this.focus?.goal) return;
    this.speed.set(0, 0);
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false, turn, click: e.button === 0, time: performance.now() };
    this.canvas.setPointerCapture(e.pointerId);
  };

  private move = (e: PointerEvent) => {
    const d = this.drag;
    if (!d) {
      const over = this.focus?.goal ? this.onFocused(e) : !!this.itemAt(e);
      this.canvas.classList.toggle('over', over);
      if (!this.focus?.goal) this.hover(this.itemAt(e));
      return;
    }
    if (e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.far && Math.hypot(dx, dy) < CLICK) return;
    if (!d.far) { d.far = true; this.hover(null); this.canvas.classList.add('dragging'); }
    d.x = e.clientX;
    d.y = e.clientY;
    if (this.focus?.goal) {
      if (this.focus.load < 0 && d.turn) {
        this.focus.spin.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(dy * 0.008, dx * 0.008, 0)));
      }
    } else {
      const k = (2 * this.reach) / this.canvas.clientHeight;
      const now = performance.now(), dt = Math.max(0.008, (now - d.time) / 1000);
      d.time = now;
      this.view.x -= dx * k;
      this.view.y += dy * k;
      this.speed.lerp(new THREE.Vector2((-dx * k) / dt, (dy * k) / dt), 0.4);
      this.limitView();
    }
    this.invalidate();
  };

  private up = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    this.canvas.classList.remove('dragging');
    if (!d.click) return; // a right click alone does nothing
    if (d.far) {
      if (performance.now() - d.time > 80) this.speed.set(0, 0); // held still before letting go
      this.invalidate();
      return;
    }
    const now = performance.now();
    const double = now - this.click.time < DOUBLE;
    if (this.focus?.goal) {
      // On a double click the cassette is already moving away from under the mouse.
      if ((double && this.click.id === this.focus.item.album.id) || this.onFocused(e)) this.insert();
      else this.putBack();
      this.click.time = -Infinity;
      return;
    }
    const item = this.itemAt(e);
    if (!item) return;
    this.click = { time: now, id: item.album.id };
    this.pickUp(item);
  };

  private wheel = (e: WheelEvent) => {
    if (this.events.embedded && !e.ctrlKey) return; // the page scrolls
    e.preventDefault();
    if (this.focus?.goal) return;
    this.zoomGoal = clamp(this.zoomGoal * Math.exp(Math.sign(e.deltaY) * Math.min(120, Math.abs(e.deltaY)) * 0.0016), ZOOM.min, ZOOM.max);
    this.invalidate();
  };

  private key = (e: KeyboardEvent) => {
    const typing = e.target === this.search;
    if (e.key === 'Escape') {
      if (this.focus) this.putBack();
      else if (typing && this.search.value) { this.search.value = ''; this.placed = false; this.layOut(); }
      else this.events.onClose();
    } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      if (this.focus?.goal) this.insert();
      else if (typing) {
        const first = this.order.find((i) => i.holder?.visible);
        if (first) { this.pickUp(first); this.canvas.focus(); }
      }
    } else if (!typing && !this.focus && e.key.startsWith('Arrow')) {
      const step = 60;
      this.speed.set(({ ArrowLeft: -step, ArrowRight: step } as Record<string, number>)[e.key] ?? 0, ({ ArrowUp: step, ArrowDown: -step } as Record<string, number>)[e.key] ?? 0);
      e.preventDefault();
      this.invalidate();
    } else {
      return;
    }
    e.stopPropagation();
  };

  private hover(item: Item | null) {
    if (item === this.hovered) return;
    this.hovered = item;
    this.invalidate();
  }

  // ---- Drawing ----------------------------------------------------------------------

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.blur.resize(size.x, size.y);
    this.blurValid = false;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  private invalidate() {
    if (!this.open) this.pump();
    else if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.frame = 0;
    if (!this.open) return;
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016) * (slow.matches ? 20 : 1);
    this.last = now;
    let busy = this.moveView(dt);
    const cloth = (this.table.material as THREE.MeshStandardMaterial).color;
    if (!cloth.equals(this.tone)) {
      cloth.lerp(this.tone, Math.min(1, dt * 9));
      if (Math.abs(cloth.r - this.tone.r) + Math.abs(cloth.g - this.tone.g) + Math.abs(cloth.b - this.tone.b) < 0.002) cloth.copy(this.tone);
      busy = true;
    }
    this.supply(now);
    this.showWaiting();
    const tableMoves = this.moveItems(dt) || busy;
    busy = this.moveFocus(dt) || tableMoves || this.jobs > 0;
    this.draw(tableMoves);
    if (busy) this.invalidate(); else this.last = 0;
  };

  private moveView(dt: number): boolean {
    const dz = this.zoomGoal - this.view.z;
    this.view.z = Math.abs(dz) < 0.05 ? this.zoomGoal : this.view.z + dz * Math.min(1, dt * 11);
    let moving = Math.abs(dz) >= 0.05;
    if (!this.drag && this.speed.lengthSq() > 0) {
      this.view.x += this.speed.x * dt;
      this.view.y += this.speed.y * dt;
      this.speed.multiplyScalar(Math.exp(-dt * 4.2));
      if (this.speed.length() < 0.4) this.speed.set(0, 0);
      moving = true;
    }
    this.limitView();
    this.camera.position.copy(this.view);

    const r = Math.max(this.reach, this.reach * this.camera.aspect) + 12;
    this.sun.position.set(this.view.x - 42, this.view.y + 44, 44);
    this.sun.target.position.set(this.view.x, this.view.y, 0);
    const s = this.sun.shadow.camera;
    if (s.right !== r) { Object.assign(s, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 260 }); s.updateProjectionMatrix(); }
    return moving;
  }

  private moveItems(dt: number): boolean {
    let moving = false;
    if (this.rain !== null) { if (this.dry === 'off') this.nextInLine(dt); else moving = true; }
    const approach = (from: number, to: number, rate: number) => {
      const next = from + (to - from) * Math.min(1, dt * rate);
      if (Math.abs(to - next) < 0.004) return to;
      moving = true;
      return next;
    };
    for (const i of this.order) {
      if (Number.isNaN(i.pos.x)) continue;
      if (!i.holder || (!i.holder.visible && !i.fall)) { i.pos.copy(i.goal); continue; }
      i.pos.set(approach(i.pos.x, i.goal.x, 8), approach(i.pos.y, i.goal.y, 8));
      if (i.fall) {
        moving = true;
        if (i.fall.t >= 0) i.fall.t += dt;
        this.falling(i, i.fall);
        continue;
      }
      i.drop = approach(i.drop, 0, 9);
      i.lift = approach(i.lift, i === this.hovered ? 1 : 0, 14);
      if (i === this.focus?.item) continue;
      i.holder.position.set(i.pos.x, i.pos.y, i.drop * 5 + i.lift * 1.5);
      i.holder.rotation.set(0, 0, TILT + i.angle + i.drop * 0.12);
      i.holder.scale.setScalar(1);
    }
    return moving;
  }

  /** Lets the cassettes start one after the other, in the order in which they will lie on the table. */
  private nextInLine(dt: number) {
    this.rain! -= dt;
    if (this.rain! > 0) return;
    const ry = this.reach + 9, rx = this.reach * this.camera.aspect + 9;
    const next = this.order.find((i) => (!i.holder || (i.fall && i.fall.t < 0))
      && !Number.isNaN(i.pos.x) && Math.abs(i.goal.x - this.view.x) < rx && Math.abs(i.goal.y - this.view.y) < ry);
    if (!next?.fall) return; // still being made, the others wait for it
    next.fall.t = 0;
    this.rain = 0.065;
  }

  /** Straight down from above the camera to the final place, with one small bounce. */
  private falling(i: Item, { t, height }: NonNullable<Item['fall']>) {
    const DOWN = 0.62, BOUNCE = 0.24;
    const holder = i.holder!;
    holder.visible = t > 0;
    const p = clamp(t / DOWN, 0, 1), b = clamp((t - DOWN) / BOUNCE, 0, 1);
    holder.position.set(i.pos.x, i.pos.y, (1 - p * p) * height + Math.sin(b * Math.PI) * 0.8); // faster and faster
    holder.rotation.set(0, 0, TILT + i.angle);
    if (b >= 1) i.fall = null;
  }

  private moveFocus(dt: number): boolean {
    const f = this.focus;
    if (!f?.item.holder) return false;
    const before = f.t;
    f.t = clamp(f.t + (f.goal ? dt / 0.5 : -dt / 0.42), 0, 1);
    if (f.t !== before) this.blurValid = false;
    if (!f.goal && f.t === 0) { this.dropFocus(); return true; }

    const { item } = f, holder = item.holder!;
    const t = smooth(f.t);
    // Close to the eye, as large as the window allows, a little above the caption.
    // A cassette without case comes no closer than one with, so both have their real size.
    const [w, h] = item.kind === 'case' ? [CASE.w, CASE.h] : [TAPE.w, CASE.h];
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const away = Math.max(h / 0.66, w / 0.78 / this.camera.aspect) / 2 / tan;
    const to = new THREE.Vector3(this.view.x, this.view.y + away * tan * 0.12, this.view.z - away);
    const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0.2, item.kind === 'case' ? 0 : -Math.PI / 2, 'ZYX'));
    const lying = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, TILT + item.angle));
    holder.position.set(item.pos.x, item.pos.y, item.lift * 1.5).lerp(to, t);
    holder.position.z += Math.sin(t * Math.PI) * 3;
    holder.quaternion.slerpQuaternions(lying, f.spin.clone().multiply(upright), t);

    if (f.load >= 0) {
      f.load += dt / (item.kind === 'case' ? 1.7 : 0.6);
      if (f.load >= 1) {
        const { album } = item;
        this.dropFocus();
        this.events.onInsert(album);
        return true;
      }
      const part = (a: number, b: number) => smooth(clamp((f.load - a) / (b - a), 0, 1));
      // A case that was turned around comes back to the front first.
      f.spin.slerp(new THREE.Quaternion(), Math.min(1, dt * 10));
      if (item.model && f.tape) {
        // The lid swings open and takes the cassette along. Then the cassette slides out
        // of the pocket, away from the hinge, turns its label to the front and flies off.
        const open = 2.25, turned = part(0.55, 0.85);
        item.model.lid.rotation.y = -part(0, 0.4) * open;
        holder.position.x += part(0, 0.5) * 3.4; // makes room for the lid
        holder.position.z -= part(0.1, 0.6) * 9;
        f.tape.position.x = part(0.4, 0.68) * 8.5;
        f.tape.position.y = part(0.72, 1) ** 2 * 18;
        f.tape.rotation.y = turned * open;
        f.tape.rotation.z = -turned * IN_CASE;
      } else {
        holder.position.y += part(0.25, 1) ** 2 * 16;
        holder.position.z += Math.sin(part(0, 0.6) * Math.PI) * 2;
      }
    }
    // The shadow stays on the table and wanders off as the cassette rises.
    const size = item.kind === 'case' ? CASE : { w: TAPE.h, h: TAPE.w, d: TAPE.d };
    this.shade.scale.set(size.w - 0.1, size.h - 0.1, 0.6);
    this.shade.position.set(0, 0, size.d / 2).applyQuaternion(holder.quaternion).add(holder.position);
    this.shade.quaternion.copy(holder.quaternion);
    return f.t !== f.goal || f.load >= 0;
  }

  private draw(tableMoves: boolean) {
    const { renderer, camera, scene, focus } = this;
    camera.updateMatrixWorld();
    camera.layers.set(0);
    if (!focus) { this.blur.plain(scene, camera); return; }
    this.blur.render(scene, camera, smooth(focus.t), tableMoves || !this.blurValid, () => {
      renderer.clearDepth();
      camera.layers.set(1);
      renderer.render(scene, camera);
      camera.layers.set(0);
    });
    this.blurValid = true;
  }
}
