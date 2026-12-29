import { Motor } from './audio/motor';
import { loadFonts } from './fonts';
import { desktop, isDesktop } from './platform/desktop';
import { MiniPlayer } from './platform/miniplayer';
import { createDevice } from './scene/device';
import { DeviceView } from './scene/view';

const text = navigator.language.startsWith('de')
  ? {
      out: 'Gerät herauslösen', back: 'Zurück auf den Tisch', blocked: 'Der Browser hat das Fenster blockiert.',
      hint: 'Ziehen dreht das Gerät, Doppelklick stellt es zurück. Die orange Taste ist Play.',
      open: 'Dieser Tab muss offen bleiben, solange der Mini-Player läuft.',
    }
  : {
      out: 'Pop out player', back: 'Back to the table', blocked: 'Your browser blocked the window.',
      hint: 'Drag to rotate, double-click to reset. The orange button is Play.',
      open: 'Keep this tab open while the mini player is running.',
    };

await loadFonts();

const canvas = document.querySelector<HTMLCanvasElement>('#device')!;
const device = createDevice("Best of '88");
const motor = new Motor();
let playing = false;

let mini: MiniPlayer | null = null;

function setPlaying(on: boolean) {
  playing = on;
  device.setPlaying(on);
  motor.setRunning(on);
  view.invalidate();
}

const view = new DeviceView(canvas, device, {
  onPlay: () => setPlaying(!playing),
  onOff() {
    const wasPlaying = playing;
    setPlaying(false);
    // Let the motor wind down first. A website cannot close itself, so there it
    // only stops and puts the mini player away.
    setTimeout(() => (isDesktop ? desktop.quit() : mini?.close()), wasPlaying ? 600 : 150);
  },
  ...(isDesktop && { onMoveWindow: desktop.moveWindow, onMask: desktop.setMask, onCapture: desktop.setCapture }),
});

if (!isDesktop) {
  document.body.classList.add('web');
  const bar = document.querySelector<HTMLElement>('#bar')!;
  const button = document.querySelector<HTMLButtonElement>('#popout')!;
  const hint = document.querySelector<HTMLElement>('#hint')!;
  const label = (open: boolean) => {
    button.textContent = open ? text.back : text.out;
    hint.textContent = open ? text.open : text.hint;
  };
  const player = (mini = new MiniPlayer(canvas, (open) => { label(open); view.attach(); }));
  button.addEventListener('click', () => player.toggle().catch(() => { hint.textContent = text.blocked; }));
  label(false);
  bar.hidden = false;
}
