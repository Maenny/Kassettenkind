import type { Spot } from '../scene/view';

/** Width of the arrow with its words. */
const ROOM = 215;

/**
 * A note like written on the page by hand: an arrow to the button that opens
 * the library. It can be clicked as well, for everyone who takes it literally.
 */
export class StartHere {
  readonly root = document.createElement('button');
  private wanted = false;

  constructor(onClick: () => void) {
    this.root.id = 'start';
    this.root.type = 'button';
    this.root.hidden = true;
    this.root.onclick = onClick;
    this.root.innerHTML = `<span>Start here!</span><svg viewBox="0 0 110 92" aria-hidden="true">
      <path d="M97 5C99 21 92 37 77 47C60 58 36 57 13 79"/>
      <path d="M17 53C16 62 14 71 11 81C20 79 31 78 41 80"/></svg>`;
  }

  /** `at` is the button in pixels of the stage, or `null` while it cannot be seen. */
  point(at: Spot | null) {
    this.root.hidden = !this.wanted || !at;
    if (!at) return;
    // The arrow comes from above on the right, or from the left if the button is there or the page too narrow.
    const left = at.side === 'left' || at.x + ROOM > (this.root.parentElement?.clientWidth ?? Infinity);
    this.root.classList.toggle('left', left);
    this.root.style.translate = `${at.x.toFixed(1)}px ${Math.max(at.y, 104).toFixed(1)}px`; // the words stay on the page
  }

  get active() { return this.wanted; }
  set active(on: boolean) { this.wanted = on; if (!on) this.root.hidden = true; }
}
