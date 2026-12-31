import * as THREE from 'three';
import { room } from '../scene/light';
import './browser.css';
import type { How, Sound } from '../audio/sounds';
import { loadCover } from '../library/cover';
import { store, type Graphics } from '../settings';
import { Meter } from '../scene/meter';
import { dots, Pace, QUALITY } from '../scene/quality';
import { contents, type Album } from '../library/types';
import * as art from './art';
import { Blur } from './blur';
import { cellAt, inRows, spot, within, withPlaces, type Cell, type Places } from './places';
import { keepPrint, keptPrint, signature, tidyPrints } from './prints';
import { CASE, IN_CASE, TAPE, makeCase, makeTape, texture, type Case } from '../scene/cassette';

/** `failed`: the folder could not be read again, the collection is the one from before. */
export type LibraryState = 'none' | 'locked' | 'reading' | 'ready' | 'failed';

export interface BrowserEvents {
  onInsert(album: Album): void;
  onChooseFolder(): void;
  /** Look into the folder again. */
  onUpdate(): void;
  /** Something is heard. */
  onSound?(name: Sound, how?: How): void;
  /** Leave the collection without choosing. */
  onClose(): void;
  /** A cassette is on its way into the player. Still inside the click, so a browser may ask for permission. */
  onTake?(album: Album): void;
  /** For the website, which has no window to close: shows a button for it. */
  closable?: boolean;
}

const TILT = -0.52; // the rows lie at an angle, as on the reference picture
const FOV = 28;
const ZOOM = { min: 34, start: 72, max: 150 };
const CLICK = 5; // pixels a click may move
const DOUBLE = 380; // milliseconds
const HOLD = 350; // milliseconds until a finger lifts a cassette instead of moving the table
const CARRY = 2.6; // how high a cassette is held while it is moved, compared to one under the mouse
const EDGE = 46; // pixels from the edge where the table begins to move along
/** Painted shadows: how many at most, and how far they reach beyond a cassette. */
const SPOTS = 400, SOFT = 0.9, FADED = 9; // so high above the table nothing is left of them
const SPOT = new THREE.Matrix4(), FAINT = new THREE.Color(), UP = new THREE.Vector3(0, 0, 1);
const TRIES = 3; // then a cassette is made without its cover, and after as many again not at all
const DOWN = 0.62; // seconds a cassette falls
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
  cell: Cell;
  angle: number;
  holder: THREE.Group | null;
  kind: 'case' | 'tape';
  model: Case | null;
  /** The paper label of a cassette without case. */
  label: THREE.Mesh | null;
  loading: boolean;
  /** How often making it has failed, and when it may be tried again. */
  failed: number;
  retry: number;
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

/** A cassette on its way to another place. */
interface Carried {
  item: Item;
  /** From the mouse to the middle of the cassette. */
  grip: THREE.Vector2;
  mouse: { clientX: number; clientY: number };
  cell: Cell;
  /** Makes room and shows where it will go. */
  other: Item | null;
}

interface Focus {
  item: Item;
  t: number;
  goal: 0 | 1;
  spin: THREE.Quaternion;
  /** Progress of putting the cassette into the player, or -1. */
  load: number;
  tape: THREE.Group | null;
  /** The cassette is in the player, this is only its case. */
  empty: boolean;
}

/** It cannot be made. The others must not wait for it. */
const lost = (i: Item) => !i.holder && i.failed >= TRIES * 2;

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
  private update = document.createElement('button');
  private news = document.createElement('p');
  /** The cassettes before the library was read again. */
  private before: Set<string> | null = null;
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
  private bounds = new THREE.Box2(new THREE.Vector2(), new THREE.Vector2());
  private places = store.get<Places | null>('places', null);
  /** Where cell 0/0 lies before the table is turned. */
  private origin = new THREE.Vector2();
  private carried: Carried | null = null;
  /** Shows the place on the table where the cassette would go. */
  private mark: THREE.Mesh;
  /** The empty place of a cassette without case while it is in the player. */
  private gap: THREE.Mesh;
  private state: LibraryState = 'none';
  private view = new THREE.Vector3(0, 0, ZOOM.start);
  private zoomGoal = ZOOM.start;
  private speed = new THREE.Vector2();
  private hovered: Item | null = null;
  private focus: Focus | null = null;
  private drag: { id: number; x: number; y: number; far: boolean; turn: boolean; click: boolean; time: number; item: Item | null; hold: number } | null = null;
  private click = { time: -Infinity, id: '' };
  private frame = 0;
  private last = 0;
  private blurValid = false;
  private shadowsValid = false;
  private shadowView = new THREE.Vector3();
  private spots: THREE.InstancedMesh;
  private pace: Pace;
  private meter: Meter;
  private moved = false;
  private steady = false;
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
    this.root.hidden = true;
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
    if (events.closable) {
      const close = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Back to the player' });
      close.onclick = () => events.onClose();
      top.append(close);
    }
    this.update.type = 'button';
    this.update.className = 'update';
    this.update.title = 'update library';
    this.update.setAttribute('aria-label', 'update library');
    this.update.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.6 10.2A8 8 0 0 0 5 8.1M4.4 13.8A8 8 0 0 0 19 15.9"/><path d="M4.6 3.6v4.9h4.9M19.4 20.4v-4.9h-4.9"/></svg>';
    this.update.onclick = () => {
      if (this.before) return;
      this.before = new Set(this.items.keys());
      this.news.hidden = true;
      this.showUpdate();
      events.onUpdate();
    };
    this.news.className = 'news';
    this.news.hidden = true;
    this.news.setAttribute('role', 'status');
    const right = document.createElement('div');
    right.className = 'right';
    right.append(this.news, ...top.querySelectorAll('button:not(.reopen)'), this.update);
    top.append(right);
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
    if (events.closable && matchMedia('(pointer: coarse)').matches) { // no mouse wheel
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
    this.renderer.shadowMap.autoUpdate = false;
    this.pace = new Pace('table', this.renderer, () => { this.applyLevel(); this.touch(); });
    this.meter = new Meter('collection', this.renderer, this.scene, this.pace);
    this.renderer.autoClear = false;
    this.lit = room(this.renderer, this.scene, 'table').catch(console.error).then(() => { this.touch(); this.invalidate(); });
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
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.sun.layers.enableAll();
    this.shade.visible = false;
    this.shade.castShadow = true;
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(CASE.w + 0.9, CASE.h + 0.9), new THREE.MeshBasicMaterial({ map: texture(art.placeMark()), transparent: true, depthWrite: false, toneMapped: false }));
    this.mark.rotation.z = TILT;
    this.mark.position.z = 0.04;
    this.mark.visible = false;
    this.scene.add(this.mark);
    this.gap = new THREE.Mesh(new THREE.PlaneGeometry(TAPE.h, TAPE.w), (this.mark.material as THREE.MeshBasicMaterial).clone());
    (this.gap.material as THREE.MeshBasicMaterial).opacity = 0.45;
    this.gap.position.z = 0.03;
    this.gap.visible = false;
    this.scene.add(this.gap);
    this.spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture(art.spot()), color: 0, transparent: true, opacity: 0.62, depthWrite: false }), SPOTS);
    // The colour of each spot is how strong it is.
    (this.spots.material as THREE.Material).onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= vColor.r;'); };
    this.spots.setColorAt(0, FAINT.setScalar(1));
    this.spots.frustumCulled = false;
    this.spots.renderOrder = -1;
    this.applyLevel();
    this.scene.add(this.spots, this.table, this.shade, this.sun, this.sun.target);
    this.paint(store.get('table', 'green'), true);

    this.canvas.addEventListener('pointerdown', this.down);
    this.canvas.addEventListener('pointermove', this.move);
    this.canvas.addEventListener('pointerup', this.up);
    this.canvas.addEventListener('pointercancel', () => { clearTimeout(this.drag?.hold); this.drag = null; this.canvas.classList.remove('dragging'); this.putDown(false); });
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
    this.root.hidden = !open;
    if (!open) return;
    this.last = 0;
    this.dropFocus();
    this.resize();
    if (!keep || !this.shown) this.goTo(this.current);
    this.shown = true;
    this.canvas.focus();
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
    this.touch();
    this.invalidate();
  }

  /** This cassette is in the player now, so it is missing here. */
  setCurrent(id: string) {
    if (id === this.current) return;
    this.current = id;
    this.touch();
    this.invalidate();
  }

  /** A cassette without case leaves an empty place on the table. Of the others the case stays. */
  private leaveGap() {
    const item = this.items.get(this.current);
    const gone = item?.kind === 'tape' && item !== this.focus?.item && item.holder && !Number.isNaN(item.pos.x) && this.rain === null ? item : null;
    this.gap.visible = !!gone;
    if (!gone) return;
    gone.holder!.visible = false;
    this.gap.position.setX(gone.pos.x);
    this.gap.position.setY(gone.pos.y);
    this.gap.rotation.z = TILT + gone.angle;
  }

  setAlbums(albums: Album[], state: LibraryState) {
    this.state = state;
    if (!this.items.size && albums.length && !slow.matches) { this.rain = 0; this.rainFrom = performance.now(); this.dry = 'waiting'; }
    const seen = new Set<string>();
    for (const album of albums) {
      seen.add(album.id);
      const old = this.items.get(album.id);
      if (old) {
        // Tags arrive step by step, so title or cover may have changed.
        const changed = signature(old.album) !== signature(album);
        old.album = album;
        if (old.unsure && state !== 'locked') { old.unsure = false; old.stale = true; }
        if (changed) old.stale = true;
        continue;
      }
      const h = art.hash(album.id);
      this.items.set(album.id, {
        album, pos: new THREE.Vector2(NaN, NaN), goal: new THREE.Vector2(), cell: [0, 0], angle: ((h % 100) / 100 - 0.5) * 0.05,
        holder: null, kind: 'case', model: null, label: null, loading: false, failed: 0, retry: 0, stale: false, unsure: false, inks: null, drop: 1, fall: null, lift: 0, used: 0, far: null,
      });
    }
    for (const [id, item] of this.items) {
      if (seen.has(id)) continue;
      if (this.focus?.item === item) this.dropFocus();
      if (this.hovered === item) this.hovered = null;
      this.dispose(item);
      this.items.delete(id);
    }
    this.order = albums.map((a) => this.items.get(a.id)!);
    this.layOut();
    if (state === 'ready') { void tidyPrints(albums); this.tidyPlaces(); }
    if (this.before && (state === 'ready' || state === 'failed')) {
      const { before } = this;
      this.before = null;
      const added = albums.filter((a) => !before.has(a.id)).length, gone = [...before].filter((id) => !seen.has(id)).length;
      this.tell(state === 'failed' ? 'The folder was not opened'
        : [added && `${added} new`, gone && `${gone} removed`].filter(Boolean).join(', ') || 'Your library is up to date');
    }
    this.showUpdate();
  }

  private tell(text: string) {
    this.news.textContent = text;
    this.news.hidden = false;
    clearTimeout(this.telling);
    this.telling = window.setTimeout(() => { this.news.hidden = true; }, 5000);
  }
  private telling = 0;

  private showUpdate() {
    this.update.hidden = this.state === 'none' || this.state === 'locked' || (this.state === 'reading' && !this.order.length);
    this.update.classList.toggle('busy', !!this.before);
  }

  // ---- Placement --------------------------------------------------------------

  private layOut() {
    this.putDown(false);
    const words = this.search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const list = this.order.filter((i) => {
      const text = `${i.album.artist} ${i.album.title}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    const shown = new Set(list);
    for (const i of this.items.values()) if (!shown.has(i)) { this.dispose(i); i.pos.set(NaN, NaN); }

    // While searching, what was found lies close together. The own arrangement comes back afterwards.
    const own = words.length ? null : withPlaces(list.map((i) => i.album.id), this.places);
    const cells = own ?? inRows(list.length);
    list.forEach((item, i) => { item.cell = cells[i]; });
    if (own) this.origin.fromArray(this.places!.origin);
    else this.origin.copy(this.around(list).getCenter(new THREE.Vector2()).negate()); // columns are shifted and the last row may be short
    this.setBounds(list);
    for (const item of list) {
      this.aim(item);
      if (Number.isNaN(item.pos.x)) item.pos.copy(item.goal);
    }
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
      failed: 'The folder could not be opened.',
    }[this.state];
    this.invalidate();
  }

  private around(list: Item[]) {
    return new THREE.Box2().setFromPoints(list.length ? list.map((i) => new THREE.Vector2(...spot(i.cell))) : [new THREE.Vector2()]);
  }

  /** The view may go as far as there are cassettes. */
  private setBounds(list = this.order) { this.bounds.copy(this.around(list)).translate(this.origin); }

  private toWorld(cell: Cell) { return new THREE.Vector2(...spot(cell)).add(this.origin).rotateAround(new THREE.Vector2(), TILT); }

  /** Sends a cassette to its place. It never lies perfectly straight. */
  private aim(item: Item, cell = item.cell) {
    const h = art.hash(item.album.id);
    item.goal.set((((h >> 8) % 100) / 100 - 0.5) * 0.5, (((h >> 16) % 100) / 100 - 0.5) * 0.5).rotateAround(new THREE.Vector2(), TILT).add(this.toWorld(cell));
  }

  private savePlaces() {
    this.places = { origin: [this.origin.x, this.origin.y], at: Object.fromEntries(this.order.map((i) => [i.album.id, i.cell])) };
    store.set('places', this.places);
  }

  /** New cassettes get a lasting place, missing ones lose theirs. Another library leaves the arrangement alone. */
  private tidyPlaces() {
    if (!this.places || this.search.value.trim() || !this.order.some((i) => Object.hasOwn(this.places!.at, i.album.id))) return;
    this.savePlaces();
  }

  // ---- Moving cassettes ----------------------------------------------------------

  private get movable() { return this.rain === null && !this.search.value.trim(); }

  private take(item: Item, e: { clientX: number; clientY: number }) {
    this.hover(null);
    this.speed.set(0, 0);
    this.carried = { item, grip: new THREE.Vector2(), mouse: { clientX: e.clientX, clientY: e.clientY }, cell: item.cell, other: null };
    const { x, y } = this.toTable(e);
    this.carried.grip.set(item.pos.x - x, item.pos.y - y);
    this.canvas.classList.add('dragging');
    this.carry();
  }

  /** The cassette follows the mouse, and the one in the place below it makes room. */
  private carry() {
    const c = this.carried!;
    const { x, y } = this.toTable(c.mouse), under = new THREE.Vector2(x, y).add(c.grip);
    // Held up it is closer to the eye. It must still be seen above the place where it will lie.
    const view = new THREE.Vector2(this.view.x, this.view.y);
    c.item.goal.copy(under).sub(view).multiplyScalar((this.view.z - CARRY * 1.5) / this.view.z).add(view);
    const p = under.rotateAround(new THREE.Vector2(), -TILT).sub(this.origin);
    const cell = within(cellAt(p.x, p.y), this.order.map((i) => i.cell));
    if (cell.join() !== c.cell.join()) {
      if (c.other) this.aim(c.other);
      c.cell = cell;
      c.other = this.order.find((i) => i !== c.item && i.cell.join() === cell.join()) ?? null;
      if (c.other) this.aim(c.other, c.item.cell);
    }
    const mark = this.toWorld(c.cell);
    this.mark.position.setX(mark.x);
    this.mark.position.setY(mark.y);
    this.mark.visible = true;
    this.invalidate();
  }

  /** Lets go of the cassette, in its new place or back in the old one. */
  private putDown(there: boolean) {
    const c = this.carried;
    if (!c) return;
    this.carried = null;
    this.mark.visible = false;
    this.events.onSound?.('drop', { hitIn: 0.14 });
    if (there && c.cell.join() !== c.item.cell.join()) {
      if (c.other) c.other.cell = c.item.cell;
      c.item.cell = c.cell;
      this.setBounds();
      this.savePlaces();
    }
    this.aim(c.item);
    if (c.other) this.aim(c.other);
    this.canvas.classList.remove('dragging');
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
    const to = item && !this.search.value ? item.goal : this.bounds.getCenter(new THREE.Vector2()).rotateAround(new THREE.Vector2(), TILT);
    this.view.setX(to.x);
    this.view.setY(to.y);
    this.invalidate();
  }

  /** Half the visible height on the table. */
  private get reach() { return this.view.z * Math.tan(THREE.MathUtils.degToRad(FOV / 2)); }

  private limitView() {
    const p = new THREE.Vector2(this.view.x, this.view.y).rotateAround(new THREE.Vector2(), -TILT);
    const { min, max } = this.bounds;
    p.set(clamp(p.x, min.x, max.x), clamp(p.y, min.y, max.y));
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
      if ((kept || cover) && item.failed < TRIES) { // only cassettes with a cover have a case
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
        else if (kept === undefined && !cover) void keepPrint(album, null);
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
      item.failed = 0;
    } catch (e) {
      console.error(e);
      item.stale ||= !!item.holder;
      item.retry = performance.now() + 400 * ++item.failed;
      setTimeout(() => this.invalidate(), 400 * item.failed + 20);
    } finally {
      item.loading = false;
      this.jobs--;
      this.touch();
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
      if ((!i.holder || i.stale) && !i.loading && now >= i.retry && !lost(i) && this.jobs < 5 && i !== this.focus?.item && i !== this.carried?.item) void this.build(i);
    }
    const built = this.order.filter((i) => i.holder && i.used !== now && i !== this.focus?.item && i !== this.carried?.item);
    for (const i of built) i.holder!.visible = false;
    for (const i of near) if (i.holder && !i.fall) i.holder.visible = true;
    // The shower ends when everything in view has landed. What is scrolled in later appears quietly.
    if (this.rain !== null && near.length && near.every((i) => lost(i) || (i.holder && !i.fall))) {
      this.rain = null;
      // Some were made ready for another part of the table, or for a window of another size. They must not wait forever.
      for (const i of this.order) i.fall = null;
      for (const i of near) if (i.holder) i.holder.visible = true;
    }
    if (this.rain !== null && this.dry === 'waiting' && near.length) {
      const complete = near.every((i) => lost(i) || (i.holder && !i.stale && !i.loading));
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
    this.touch();
    this.invalidate();
  }

  // ---- Picking up ---------------------------------------------------------------

  private pickUp(item: Item) {
    if (!item.holder) return;
    if (this.focus) this.dropFocus();
    this.hover(null);
    this.speed.set(0, 0);
    const f: Focus = (this.focus = { item, t: 0, goal: 1, spin: new THREE.Quaternion(), load: -1, tape: null, empty: item.album.id === this.current });
    this.shade.visible = true;
    item.holder.traverse((o) => o.layers.set(1));
    this.touch();
    const { title, artist, tracks } = item.album;
    const parts = contents(item.album).length;
    const name = Object.assign(document.createElement('b'), { textContent: title });
    const info = [artist, parts > 1 && `${parts} ${parts > tracks.length ? 'chapters' : 'tracks'}`].filter(Boolean).join(' · ');
    this.caption.replaceChildren(
      name, Object.assign(document.createElement('small'), { textContent: info }),
      Object.assign(document.createElement('small'), { textContent: `${f.empty ? 'This cassette is in the player' : 'Click again to play'} · click beside it to put it back · turn it with the right mouse button` }),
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
    if (f.empty) return;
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
    if (this.focus && this.focus.load < 0) {
      if (this.focus.goal) this.events.onSound?.('drop', { hitIn: this.focus.t * 0.42 });
      this.focus.goal = 0;
      this.root.classList.remove('focused');
      this.touch();
      this.invalidate();
    }
  }

  private insert() {
    const f = this.focus;
    if (!f || f.load >= 0) return;
    this.events.onTake?.(f.item.album);
    if (f.empty) { // nothing to take out, it only goes back to the player
      const { album } = f.item;
      this.dropFocus();
      this.events.onInsert(album);
      return;
    }
    f.goal = 1;
    f.load = 0;
    if (f.item.kind === 'case') this.events.onSound?.('caseOpen');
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
    this.touch();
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
    const item = e.button === 0 && !e.ctrlKey && !this.focus && this.movable ? this.itemAt(e) : null;
    const d = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false, turn, click: e.button === 0, time: performance.now(), item, hold: 0 };
    this.drag = d;
    // A finger moves the table. It has to rest on a cassette for a moment to lift it.
    if (item && e.pointerType === 'touch') {
      d.item = null;
      d.hold = window.setTimeout(() => {
        if (this.drag !== d || d.far || this.focus || this.items.get(item.album.id) !== item || !item.holder) return;
        d.far = true;
        d.item = item;
        this.take(item, { clientX: d.x, clientY: d.y });
      }, HOLD);
    }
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
    if (!d.far) {
      d.far = true;
      clearTimeout(d.hold);
      this.hover(null);
      this.canvas.classList.add('dragging');
      if (d.item?.holder && this.items.get(d.item.album.id) === d.item && !this.focus) this.take(d.item, { clientX: d.x, clientY: d.y });
    }
    if (this.carried) {
      this.carried.mouse = { clientX: e.clientX, clientY: e.clientY };
      this.carry();
      return;
    }
    if (d.item) return; // it was taken away while being held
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
    clearTimeout(d.hold);
    this.canvas.classList.remove('dragging');
    if (this.carried) { this.putDown(true); return; }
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
    e.preventDefault();
    if (this.focus?.goal) return;
    this.zoomGoal = clamp(this.zoomGoal * Math.exp(Math.sign(e.deltaY) * Math.min(120, Math.abs(e.deltaY)) * 0.0016), ZOOM.min, ZOOM.max);
    this.invalidate();
  };

  private key = (e: KeyboardEvent) => {
    const typing = e.target === this.search;
    if (e.key === 'Escape') {
      if (this.carried) this.putDown(false);
      else if (this.focus) this.putBack();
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
    const { samples, soft } = QUALITY[this.pace.level];
    this.renderer.setPixelRatio(dots(this.pace.level));
    this.renderer.setSize(w, h, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.blur.resize(size.x, size.y, samples, soft);
    this.touch();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  /** Something on the table looks different now. */
  private touch() { this.blurValid = this.shadowsValid = false; }

  /** The setting may have been changed in the other window. */
  setGraphics(graphics: Graphics) { this.pace.choose(graphics); }

  private applyLevel() {
    const { shadow } = QUALITY[this.pace.level], { sun } = this;
    sun.castShadow = shadow > 0;
    this.spots.visible = !shadow;
    if (shadow && sun.shadow.mapSize.x !== shadow) {
      sun.shadow.mapSize.set(shadow, shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    this.resize();
  }

  /** Without real shadows a soft dark spot lies under each cassette, further away the higher it is. */
  private paintSpots() {
    if (!this.spots.visible) return;
    let n = 0;
    const put = (at: THREE.Vector3, turn: number, w: number, h: number, d: number) => {
      const high = Math.max(0, at.z - d / 2);
      if (n >= SPOTS || high > FADED) return;
      const grow = SOFT * 2 * (1 + high * 0.25);
      SPOT.compose(new THREE.Vector3(at.x + (high + d / 2) * 0.95, at.y - high - d / 2, 0.02), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(w + grow, h + grow, 1));
      this.spots.setColorAt(n, FAINT.setScalar(1 - high / FADED));
      this.spots.setMatrixAt(n++, SPOT);
    };
    for (const i of this.order) {
      if (!i.holder?.visible || i === this.focus?.item) continue;
      const [w, h, d] = i.kind === 'case' ? [CASE.w, CASE.h, CASE.d] : [TAPE.h, TAPE.w, TAPE.d];
      put(i.holder.position.clone().setZ(i.holder.position.z + d / 2), i.holder.rotation.z, w, h, d);
    }
    if (this.focus) put(this.shade.position, TILT, this.shade.scale.x, this.shade.scale.y, 0.6);
    this.spots.count = n;
    this.spots.instanceMatrix.needsUpdate = true;
    if (this.spots.instanceColor) this.spots.instanceColor.needsUpdate = true;
  }

  private invalidate() {
    if (!this.open) this.pump();
    else if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.frame = 0;
    if (!this.open) return;
    this.meter.begin(this.last > 0);
    const gone = this.last ? now - this.last : 1000;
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
    this.leaveGap();
    busy = this.moveFocus(dt) || tableMoves || this.jobs > 0;
    this.draw(tableMoves);
    this.meter.end();
    // Making and loading cassettes takes time of its own, which says nothing about the pictures.
    if (this.moved && this.steady && !this.jobs) this.pace.measure(gone);
    this.steady = !this.jobs;
    this.moved = busy;
    if (busy) { this.invalidate(); return; }
    this.last = 0;
    if (!this.drag) this.pace.rest();
  };

  private moveView(dt: number): boolean {
    const dz = this.zoomGoal - this.view.z;
    this.view.z = Math.abs(dz) < 0.05 ? this.zoomGoal : this.view.z + dz * Math.min(1, dt * 11);
    let moving = Math.abs(dz) >= 0.05;
    if (this.carried) {
      // Near the edge the table moves along.
      const r = this.canvas.getBoundingClientRect(), { clientX: x, clientY: y } = this.carried.mouse;
      const push = (from: number, to: number) => clamp((EDGE - from) / EDGE, 0, 1) - clamp((EDGE - to) / EDGE, 0, 1);
      const dx = push(r.right - x, x - r.left), dy = push(y - r.top, r.bottom - y);
      if (dx || dy) {
        const step = this.reach * 1.1 * dt;
        this.view.x += dx * step;
        this.view.y += dy * step;
        moving = true;
      }
    }
    if (!this.drag && this.speed.lengthSq() > 0) {
      this.view.x += this.speed.x * dt;
      this.view.y += this.speed.y * dt;
      this.speed.multiplyScalar(Math.exp(-dt * 4.2));
      if (this.speed.length() < 0.4) this.speed.set(0, 0);
      moving = true;
    }
    this.limitView();
    if (this.carried && moving) this.carry();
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
    if (this.rain !== null) { if (this.dry === 'off') this.nextInLine(dt); moving = true; }
    const approach = (from: number, to: number, rate: number) => {
      const next = from + (to - from) * Math.min(1, dt * rate);
      if (Math.abs(to - next) < 0.004) return to;
      moving = true;
      return next;
    };
    for (const i of this.order) {
      if (Number.isNaN(i.pos.x)) continue;
      if (!i.holder || (!i.holder.visible && !i.fall)) { i.pos.copy(i.goal); continue; }
      const held = i === this.carried?.item;
      if (held) i.pos.copy(i.goal);
      else i.pos.set(approach(i.pos.x, i.goal.x, 8), approach(i.pos.y, i.goal.y, 8));
      if (i.fall) {
        moving = true;
        if (i.fall.t >= 0) i.fall.t += dt;
        this.falling(i, i.fall);
        continue;
      }
      i.drop = approach(i.drop, 0, 9);
      i.lift = approach(i.lift, held ? CARRY : i === this.hovered ? 1 : 0, 14);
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
    const next = this.order.find((i) => !lost(i) && (!i.holder || (i.fall && i.fall.t < 0))
      && !Number.isNaN(i.pos.x) && Math.abs(i.goal.x - this.view.x) < rx && Math.abs(i.goal.y - this.view.y) < ry);
    if (!next?.fall) return; // still being made, the others wait for it
    next.fall.t = 0;
    this.events.onSound?.('drop', { hitIn: DOWN, gain: 0.35 + Math.random() * 0.3, rate: 0.92 + Math.random() * 0.16 });
    this.rain = 0.065;
  }

  /** Straight down from above the camera to the final place, with one small bounce. */
  private falling(i: Item, { t, height }: NonNullable<Item['fall']>) {
    const BOUNCE = 0.24;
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
    if (f.t !== before) this.touch();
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
      const before = f.load;
      f.load += dt / (item.kind === 'case' ? 1.7 : 0.6);
      if (item.kind === 'case' && before < 0.4 && f.load >= 0.4) this.events.onSound?.('slideOut');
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
    // Shadows are only made anew when they have changed.
    if (tableMoves || !this.shadowsValid || !this.shadowView.equals(this.view)) {
      renderer.shadowMap.needsUpdate = true;
      this.shadowView.copy(this.view);
      this.shadowsValid = true;
      this.paintSpots();
    }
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
