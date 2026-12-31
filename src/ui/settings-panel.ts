import { isDesktop } from '../platform/desktop';
import { MODELS, type ModelId } from '../scene/device';
import type { Problem } from '../library/types';
import { settings, type Graphics, type Settings } from '../settings';

export interface PanelEvents {
  onChooseFolder(): void;
  onClose(): void;
  onModel(): void;
  onSettings(): void;
  onGraphics(): void;
  onHelp(): void;
}

type Switch = 'tapeEffects' | 'hiss' | 'buttonSounds' | 'autoReverse' | 'onTop';
const OPTIONS: [keyof Settings & Switch, string, string][] = [
  ['autoReverse', 'Auto reverse', 'Splits albums into side A and B'],
  ['tapeEffects', 'Motor effect', 'Speeds up and winds down on play and stop'],
  ['hiss', 'Hiss and flutter', 'Only heard with the tape switch on CrO₂'],
  ['buttonSounds', 'Mechanical sounds', 'Buttons, lid and cassettes'],
];
if (isDesktop) OPTIONS.push(['onTop', 'Always on top', 'The player stays above all other windows']);

const GRAPHICS: [Graphics, string][] = [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...children);
  return e;
}

/** Opened with the battery light on the side of the player. */
export class SettingsPanel {
  readonly root = el('section', { id: 'panel', className: 'panel', hidden: true });
  private folder = el('span');
  private models = el('select');
  private graphics = el('select');
  private boxes = new Map<Switch, HTMLInputElement>();
  private problems = el('details', { hidden: true });
  private button = el('button', { type: 'button', className: 'main-button' });

  constructor(events: PanelEvents) {
    this.root.setAttribute('aria-label', 'Settings');
    const close = el('button', { type: 'button', title: 'Close', textContent: '×', onclick: () => events.onClose() });
    const help = el('button', { type: 'button', title: 'How to use Kassettenkind', textContent: '?', onclick: () => events.onHelp() });
    const header = el('header', {}, el('h1', { textContent: 'Settings' }), help, close);
    header.setAttribute('data-tauri-drag-region', '');
    this.button.onclick = () => events.onChooseFolder();
    const options = OPTIONS.map(([key, title, info]) => {
      const box = el('input', { type: 'checkbox', checked: settings[key] });
      box.onchange = () => { settings[key] = box.checked; events.onSettings(); };
      this.boxes.set(key, box);
      return el('label', { title: info }, box, title);
    });
    this.models.append(...(Object.entries(MODELS) as [ModelId, { name: string }][]).map(([id, { name }]) => el('option', { value: id, textContent: name })));
    this.models.onchange = () => { settings.model = this.models.value as ModelId; events.onModel(); };
    const models = el('label', { className: 'model' }, 'Player', this.models);
    this.graphics.append(...GRAPHICS.map(([value, textContent]) => el('option', { value, textContent })));
    this.graphics.onchange = () => { settings.graphics = this.graphics.value as Graphics; events.onGraphics(); };
    const graphics = el('label', { className: 'model', title: 'Auto goes down when your computer cannot keep up. Lower is less sharp, but smoother and easier on the battery' }, 'Graphics', this.graphics);
    this.root.append(header, el('div', { className: 'folder' }, this.folder, this.button), this.problems, models, graphics, ...options);
    this.setFolder('', false);
  }

  get open() { return !this.root.hidden; }
  toggle(open: boolean) { this.refresh(); this.root.hidden = !open; }

  /** Some things can be changed elsewhere, for example in the menu of the tray. */
  refresh() {
    this.models.value = settings.model;
    this.graphics.value = settings.graphics;
    for (const [key, box] of this.boxes) box.checked = settings[key];
  }

  /** Files that were left out. */
  setProblems(list: Problem[]) {
    this.problems.hidden = !list.length;
    this.problems.replaceChildren(
      el('summary', { textContent: list.length === 1 ? '1 file cannot be played' : `${list.length} files cannot be played` }),
      el('ul', {}, ...list.slice(0, 500).map(({ path, reason }) => el('li', {}, path, el('small', { textContent: reason })))),
    );
  }

  setFolder(name: string, locked: boolean) {
    this.folder.replaceChildren('Music folder', el('small', { textContent: name || (locked ? 'Needs a click to open again' : 'None chosen yet') }));
    this.button.textContent = locked ? 'Reopen' : name ? 'Change' : 'Choose';
  }
}
