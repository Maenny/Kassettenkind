import { MODELS, type ModelId } from '../scene/device';
import { settings, type Size } from '../settings';

export interface MenuEvents {
  onSize(size: Size): void;
  onModel(id: ModelId): void;
  onToggle(open: boolean): void;
}

const SIZES: [Size, string][] = [['S', 'Small'], ['M', 'Medium'], ['L', 'Large'], ['XL', 'Extra large']];

/** Opens with a right click on the player: its size in a row, below it the other players. */
export class PlayerMenu {
  readonly root = document.createElement('div');
  private sizes: HTMLButtonElement[];
  private models: HTMLButtonElement[];

  constructor(private stage: HTMLElement, private events: MenuEvents) {
    this.root.id = 'menu';
    this.root.hidden = true;
    this.root.setAttribute('role', 'menu');
    this.root.setAttribute('aria-label', 'Size and model of the player');
    const item = (text: string, id: string, pick: () => void) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
      b.dataset.id = id;
      b.setAttribute('role', 'menuitemradio');
      b.onclick = () => { this.close(); pick(); };
      return b;
    };
    this.sizes = SIZES.map(([id, name]) => {
      const b = item(id, id, () => { if (settings.size !== id) events.onSize(id); });
      b.title = name;
      b.setAttribute('aria-label', name);
      return b;
    });
    const row = Object.assign(document.createElement('div'), { className: 'sizes' });
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Size');
    row.append(...this.sizes);
    this.models = (Object.entries(MODELS) as [ModelId, { name: string; color: string }][]).map(([id, { name, color }]) => {
      const b = item(name, id, () => { if (settings.model !== id) events.onModel(id); });
      b.style.setProperty('--color', color);
      return b;
    });
    this.root.append(row, ...this.models);
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
      else {
        const at = e.target as HTMLButtonElement, small = this.sizes.indexOf(at);
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], side = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        const next = (list: HTMLElement[], i: number) => list[(i + list.length) % list.length].focus();
        const current = this.sizes.find((b) => b.dataset.id === settings.size)!;
        if (side && small >= 0) next(this.sizes, small + side);
        else if (step) { // the row of sizes counts as one line
          const lines = [small >= 0 ? at : current, ...this.models];
          next(lines, lines.indexOf(at) + step);
        } else return;
      }
      e.preventDefault();
      e.stopPropagation();
    });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    // A click anywhere else only closes the menu.
    stage.addEventListener('pointerdown', (e) => {
      if (!this.open || this.root.contains(e.target as Node)) return;
      e.stopPropagation();
      this.close();
    }, true);
    window.addEventListener('blur', () => this.close());
    stage.append(this.root);
  }

  get open() { return !this.root.hidden; }

  show(x: number, y: number) {
    this.root.hidden = false;
    for (const b of this.sizes) b.setAttribute('aria-checked', String(b.dataset.id === settings.size));
    for (const b of this.models) b.setAttribute('aria-checked', String(b.dataset.id === settings.model));
    const { clientWidth: w, clientHeight: h } = this.stage;
    this.root.style.left = `${Math.max(4, Math.min(x, w - this.root.offsetWidth - 4))}px`;
    this.root.style.top = `${Math.max(4, Math.min(y, h - this.root.offsetHeight - 4))}px`;
    this.events.onToggle(true);
    this.models.find((b) => b.dataset.id === settings.model)?.focus();
  }

  close() {
    if (!this.open) return;
    this.root.hidden = true;
    this.events.onToggle(false);
  }
}
