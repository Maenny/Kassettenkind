import { isDesktop } from '../platform/desktop';

const INTRO = "'Kassettenkind' is German for 'child of tapes' and describes a certain generation that loved listening to radio plays and mixtapes in their youth – "
  + 'with battery-driven small gadgets for cassettes. I certainly remember these plastic portable audio players very fondly, so I thought of bringing this experience '
  + 'back into the digital world. Here is how to use it:';

const TOPICS: [title: string, lines: string[]][] = [
  ['Choosing a cassette', [
    'Press EJECT. The first time, choose the folder with your radio plays, podcasts or music. Every album in it becomes a cassette. Your files stay on your computer.',
    'Drag the table to look around, zoom with the mouse wheel, or search by name.',
    'Click a cassette to pick it up and click it again to play it. A click beside it puts it back.',
  ]],
  ['Playing', [
    'PLAY and STOP do what they always did. Every cassette remembers where you stopped.',
    'Tap FF or REW for the next or previous track, or 30 seconds in a recording without tracks. Hold them to wind the tape.',
    'Drag the volume wheel, or turn the mouse wheel anywhere on the player.',
    'Albums have a side A and a side B. The player turns around by itself, SIDE A/B does it at once.',
    'The tape switch: NORMAL leaves the sound untouched, CrO₂ gives it the warmth of an old tape.',
  ]],
  ['The player', [
    'Hold the right mouse button and drag to turn it. A double click turns it back.',
    'Click it with the right mouse button to change its size or choose another model.',
    ...(isDesktop ? ['Drag it with the left mouse button to move it across your desktop.'] : []),
    'The red battery light opens the settings.',
    isDesktop ? 'OFF closes the program.' : 'OFF stops the tape.',
  ]],
  ['Keyboard', ['Space plays and stops, left and right change the track, up and down the volume.']],
];

/** The instructions. A click on the type plate on the back of the player opens them. */
export class HelpPanel {
  readonly root = document.createElement('section');
  private close = Object.assign(document.createElement('button'), { type: 'button', title: 'Close', textContent: '×' });

  constructor(onClose: () => void) {
    this.root.id = 'help';
    this.root.className = 'panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'How to use Kassettenkind');
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => Object.assign(document.createElement(tag), { textContent: text });
    const header = make('header');
    header.setAttribute('data-tauri-drag-region', '');
    this.close.setAttribute('aria-label', 'Close');
    this.close.onclick = onClose;
    header.append(make('h1', 'Kassettenkind'), this.close);
    const text = make('div');
    text.className = 'text';
    text.tabIndex = 0; // can be scrolled with the keyboard
    text.append(make('p', INTRO));
    for (const [title, lines] of TOPICS) {
      const list = make('ul');
      list.append(...lines.map((l) => make('li', l)));
      text.append(make('h2', title), list);
    }
    this.root.append(header, text);
  }

  get open() { return !this.root.hidden; }

  toggle(open: boolean) {
    this.root.hidden = !open;
    if (open) { this.root.querySelector('.text')!.scrollTop = 0; this.close.focus(); }
  }
}
