import { loadFonts } from './fonts';
import { collect } from './library/collection';
import type { Album } from './library/types';
import { desktop, isDesktop } from './platform/desktop';
import { libraryAccess, type Library } from './platform/library';
import { MiniPlayer } from './platform/miniplayer';
import { Player, type PlayerState } from './player/player';
import { createDevice, type ButtonId } from './scene/device';
import { DeviceView, type ButtonPhase } from './scene/view';
import { saveSettings, settings, store } from './settings';
import { Panel } from './ui/panel';

await loadFonts();

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const stage = $('#stage');
const popout = $<HTMLButtonElement>('#popout');
const hint = $('#hint');
const message = Object.assign(document.createElement('p'), { id: 'message', hidden: true });
message.setAttribute('role', 'alert');

const device = createDevice();
device.setCassette(null);
device.setVolume(settings.volume);

let mini: MiniPlayer | null = null;
let popped = false;
let label = '';
let state: PlayerState | null = null;

const player = new Player((s) => { state = s; show(s); }, notify);

const view = new DeviceView($<HTMLCanvasElement>('#device'), device, {
  onButton: button,
  onVolume: volume,
  ...(isDesktop && {
    onMoveWindow: desktop.moveWindow,
    onMask: desktop.setMask,
    // The open panel covers the whole window and needs every click.
    onCapture: (on: boolean) => desktop.setCapture(on || panel.open),
  }),
});

const panel = new Panel({
  onAlbum: insert,
  onChooseFolder: () => void chooseFolder(),
  onClose: () => openPanel(false),
  onSettings() { saveSettings(); player.applySettings(); },
});
stage.append(panel.root, message);

function notify(text: string) {
  message.textContent = text;
  message.hidden = false;
  clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => { message.hidden = true; }, 6000);
}
notify.timer = 0;

const clock = (s: number) => {
  const m = Math.floor(s / 60), h = Math.floor(m / 60);
  const sec = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m % 60).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

function show(s: PlayerState) {
  const side = s.sides > 1 ? 'AB'[s.side] : '';
  const next = s.album ? `${side}|${s.album.title}` : '';
  if (next !== label) {
    label = next;
    device.setCassette(s.album ? { title: s.album.title, side } : null);
    panel.setCurrent(s.album?.id ?? '');
  }
  device.setTape({ rate: s.rate, progress: s.progress, sideB: s.side === 1 });
  device.setPressed('play', s.transport === 'play');
  view.invalidate();
  if (!isDesktop) caption();
}

function caption() {
  if (popped) hint.textContent = 'Keep this tab open while the mini player is running.';
  else if (!state?.album) hint.textContent = 'Press EJECT to choose a cassette. Drag to rotate, double-click to reset.';
  else hint.textContent = [state.sides > 1 && `Side ${'AB'[state.side]}`, state.track, clock(state.pos)].filter(Boolean).join(' · ');
}

function volume(change: number) {
  player.setVolume(settings.volume + change);
  device.setVolume(settings.volume);
  saveSettings();
  view.invalidate();
}

function openPanel(open: boolean) {
  panel.toggle(open);
  if (isDesktop) desktop.setCapture(open);
}

const HOLD = 260; // milliseconds until skipping becomes spooling
let hold = 0;
let spooling = false;

function button(id: ButtonId, phase: ButtonPhase) {
  if (id === 'volume') return;
  const down = phase === 'down';
  void player.wake().then(() => player.sound(down ? 'down' : 'up'));
  if (id !== 'play') device.setPressed(id, down);
  view.invalidate();

  if (id === 'play' && down) player.play();
  if (id === 'stop' && down) player.stop();
  if (id === 'play' && down && !player.current) openPanel(true);
  if (id === 'ff' || id === 'rew') {
    if (down) {
      hold = window.setTimeout(() => { spooling = true; player.startSpool(id); }, HOLD);
    } else {
      clearTimeout(hold);
      if (spooling) player.endSpool();
      else if (phase === 'up') player.skip(id === 'ff' ? 1 : -1);
      spooling = false;
    }
  }
  if (phase !== 'up') return;
  if (id === 'flip') player.flip();
  if (id === 'eject') { player.stop(); openPanel(true); }
  if (id === 'off') off();
}

function off() {
  const wait = state?.transport === 'play' ? 600 : 150;
  player.stop();
  // Let the tape wind down first. A website cannot close itself, so there it only
  // stops and puts the mini player away.
  setTimeout(() => (isDesktop ? desktop.quit() : mini?.close()), wait);
}

async function insert(album: Album) {
  openPanel(false);
  if (player.current?.id === album.id) return;
  await player.load(album);
  player.sound('door');
}

// ---- Library ----

let reading = 0;
async function use(library: Library) {
  const token = ++reading;
  let restored = false;
  await collect(library.files, (albums, done) => {
    if (token !== reading) return;
    panel.setAlbums(albums, done ? 'ready' : 'reading');
    // Put last time's cassette back in, but do not start the sound.
    const last = !restored && !player.current && albums.find((a) => a.id === store.get('last', ''));
    if (last) { restored = true; void player.load(last); }
  }, () => token !== reading);
}

let locked = false;
async function chooseFolder() {
  try {
    const library = locked ? await libraryAccess.unlock() : await libraryAccess.choose();
    locked = false;
    if (library) { panel.setAlbums([], 'reading'); await use(library); }
    else if (!player.current) panel.setAlbums([], 'none');
  } catch (e) {
    console.error(e);
    notify('This folder could not be opened.');
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { openPanel(false); return; }
  if (panel.open || e.target instanceof HTMLButtonElement) return;
  const action: Record<string, () => void> = {
    ' ': () => (state?.transport === 'play' ? player.stop() : player.play()),
    ArrowRight: () => player.skip(1),
    ArrowLeft: () => player.skip(-1),
    ArrowUp: () => volume(0.05),
    ArrowDown: () => volume(-0.05),
  };
  if (action[e.key]) { e.preventDefault(); void player.wake().then(action[e.key]); }
});

if (!isDesktop) {
  document.body.classList.add('web');
  popout.className = 'main-button';
  const label = (open: boolean) => {
    popped = open;
    popout.textContent = open ? 'Back to the table' : 'Pop out player';
    caption();
  };
  const window_ = (mini = new MiniPlayer(stage, (open) => { label(open); view.attach(); }));
  popout.addEventListener('click', () => window_.toggle().catch(() => { hint.textContent = 'Your browser blocked the window.'; }));
  label(false);
  $('#bar').hidden = false;
}

const last = await libraryAccess.restore().catch(() => null);
if (last === 'ask') { locked = true; panel.setAlbums([], 'locked'); }
else if (last) void use(last);
