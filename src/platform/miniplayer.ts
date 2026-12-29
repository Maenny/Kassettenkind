interface DocumentPip { requestWindow(o: { width: number; height: number }): Promise<Window> }

const SIZE = { width: 420, height: 420 };

/**
 * Moves the player into a small window and back again.
 * Uses Document Picture-in-Picture (stays on top); Safari gets an ordinary popup.
 */
export class MiniPlayer {
  private win: Window | null = null;

  constructor(private stage: HTMLElement, private onChange: (open: boolean) => void) {
    // A popup would outlive the page that runs the player.
    window.addEventListener('pagehide', () => this.win?.close());
  }

  close() { this.win?.close(); }

  async toggle() {
    if (this.win) { this.win.close(); return; }
    const pip = (window as { documentPictureInPicture?: DocumentPip }).documentPictureInPicture;
    const win = pip
      ? await pip.requestWindow(SIZE)
      : window.open('', 'kassettenkind', `popup,width=${SIZE.width},height=${SIZE.height}`);
    if (!win) throw new Error('blocked');
    this.win = win;

    const home = this.stage.parentElement!;
    win.document.title = 'KASSETTENKIND';
    win.document.body.replaceChildren();
    win.document.body.className = 'web';
    for (const style of document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel=stylesheet], style')) {
      const copy = win.document.importNode(style, true);
      // The new window has no address of its own, so relative links need the full one.
      if (style instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = style.href;
      win.document.head.append(copy);
    }
    win.document.body.append(this.stage);
    win.addEventListener('pagehide', () => {
      this.win = null;
      home.append(this.stage);
      this.onChange(false);
    }, { once: true });
    this.onChange(true);
  }
}
