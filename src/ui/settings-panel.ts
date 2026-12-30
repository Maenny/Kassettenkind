import { MODELS, type ModelId } from '../scene/device';
import { settings, type Settings } from '../settings';

export interface PanelEvents {
  onChooseFolder(): void;
  onClose(): void;
  onModel(): void;
  onSettings(): void;
}

type Switch = 'tapeEffects' | 'hiss' | 'buttonSounds' | 'autoReverse';
const OPTIONS: [keyof Settings & Switch, string, string][] = [
  ['autoReverse', 'Auto reverse', 'Splits albums into side A and B'],
  ['tapeEffects', 'Motor effect', 'Speeds up and winds down on play and stop'],
  ['hiss', 'Hiss and flutter', 'Only heard with the tape switch on CrO₂'],
  ['buttonSounds', 'Button sounds', 'Clicks and clacks of the player'],
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...children);
  return e;
}

/** Opened with the battery light on the side of the player. */
export class SettingsPanel {
  readonly root = el('section', { id: 'panel', hidden: true });
  private folder = el('span');
  private models = el('select');
  private button = el('button', { type: 'button', className: 'main-button' });

  constructor(events: PanelEvents) {
    this.root.setAttribute('aria-label', 'Settings');
    const close = el('button', { type: 'button', title: 'Close', textContent: '×', onclick: () => events.onClose() });
    const header = el('header', {}, el('h1', { textContent: 'Settings' }), close);
    header.setAttribute('data-tauri-drag-region', '');
    this.button.onclick = () => events.onChooseFolder();
    const options = OPTIONS.map(([key, title, info]) => {
      const box = el('input', { type: 'checkbox', checked: settings[key] });
      box.onchange = () => { settings[key] = box.checked; events.onSettings(); };
      return el('label', {}, box, el('span', {}, title, el('small', { textContent: info })));
    });
    this.models.append(...(Object.entries(MODELS) as [ModelId, { name: string }][]).map(([id, { name }]) => el('option', { value: id, textContent: name })));
    this.models.onchange = () => { settings.model = this.models.value as ModelId; events.onModel(); };
    const models = el('label', { className: 'model' }, 'Player', this.models);
    this.root.append(header, el('div', { className: 'folder' }, this.folder, this.button), models, ...options);
    this.setFolder('', false);
  }

  get open() { return !this.root.hidden; }
  toggle(open: boolean) { this.models.value = settings.model; this.root.hidden = !open; }

  setFolder(name: string, locked: boolean) {
    this.folder.replaceChildren('Music folder', el('small', { textContent: name || (locked ? 'Needs a click to open again' : 'None chosen yet') }));
    this.button.textContent = locked ? 'Reopen' : name ? 'Change' : 'Choose';
  }
}
