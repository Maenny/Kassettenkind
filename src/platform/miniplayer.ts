interface DocumentPip { requestWindow(o: { width: number; height: number }): Promise<Window> }

const SIZE = { width: 360, height: 360 };

/**
 * Moves the canvas into a small window and back again.
 * Uses Document Picture-in-Picture (stays on top); Safari gets an ordinary popup.
 */
export class MiniPlayer {
  private win: Window | null = null;

  constructor(private canvas: HTMLCanvasElement, private onChange: (open: boolean) => void) {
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

    const home = this.canvas.parentElement!;
    win.document.title = 'KASSETTENKIND';
    win.document.body.style.cssText =
      'margin:0;height:100vh;overflow:hidden;background:radial-gradient(circle at 50% 40%,#7a5236,#3a2417 75%)';
    this.canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    win.document.body.append(this.canvas);
    win.addEventListener('pagehide', () => {
      this.win = null;
      this.canvas.style.cssText = '';
      home.append(this.canvas);
      this.onChange(false);
    }, { once: true });
    this.onChange(true);
  }
}
