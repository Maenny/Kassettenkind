import { MODELS, type ModelId } from '../scene/device';
import { settings } from '../settings';

/** Opens with a right click on the player and offers the other players. */
export class ModelMenu {
  readonly root = document.createElement('div');

  constructor(private stage: HTMLElement, onPick: (id: ModelId) => void, private onToggle: (open: boolean) => void) {
    this.root.id = 'menu';
    this.root.hidden = true;
    this.root.setAttribute('role', 'menu');
    this.root.setAttribute('aria-label', 'Choose a player');
    for (const [id, { name, color }] of Object.entries(MODELS) as [ModelId, { name: string; color: string }][]) {
      const item = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
      item.dataset.model = id;
      item.style.setProperty('--color', color);
      item.setAttribute('role', 'menuitemradio');
      item.onclick = () => { this.close(); if (settings.model !== id) onPick(id); };
      this.root.append(item);
    }
    this.root.addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (e.key === 'Escape') this.close();
      else if (step) {
        const all = [...this.root.children] as HTMLElement[];
        all[(all.indexOf(e.target as HTMLElement) + step + all.length) % all.length].focus();
      } else return;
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
    for (const b of this.root.children) b.setAttribute('aria-checked', String((b as HTMLElement).dataset.model === settings.model));
    const { clientWidth: w, clientHeight: h } = this.stage;
    this.root.style.left = `${Math.max(4, Math.min(x, w - this.root.offsetWidth - 4))}px`;
    this.root.style.top = `${Math.max(4, Math.min(y, h - this.root.offsetHeight - 4))}px`;
    this.onToggle(true);
    this.root.querySelector<HTMLElement>('[aria-checked=true]')?.focus();
  }

  close() {
    if (!this.open) return;
    this.root.hidden = true;
    this.onToggle(false);
  }
}
