import { loadFonts } from './fonts';
import { collect, recall } from './library/collection';
import { loadCover } from './library/cover';
import type { Album } from './library/types';
import { desktop, isDesktop } from './platform/desktop';
import { libraryAccess, type Library } from './platform/library';
import { MiniPlayer } from './platform/miniplayer';
import { runTapesWindow, TapesWindow } from './platform/tapes';
import { Player, type PlayerState } from './player/player';
import { createDevice, MODELS, type ButtonId, type CassetteLook } from './scene/device';
import { fetchRoom } from './scene/light';
import { DeviceView, type ButtonPhase } from './scene/view';
import { saveSettings, settings, store, type Size } from './settings';
import { labelColors, type LabelColors } from './tapes/art';
import type { LibraryState } from './tapes/browser';
import { keptInks } from './tapes/prints';
import { HelpPanel } from './ui/help';
import { PlayerMenu } from './ui/player-menu';
import { SettingsPanel } from './ui/settings-panel';

/** Side of the window on the desktop at size M, in pixels. */
const WINDOW = 420;
/** On the website the player must fit on the page in every position, so it grows less there. */
const SIZES: Record<Size, number> = isDesktop ? { S: 0.7, M: 1, L: 1.4, XL: 1.8 } : { S: 0.7, M: 1, L: 1.15, XL: 1.3 };

await loadFonts();

// The same page also serves as the collection window of the desktop program.
if (isDesktop && location.hash === '#tapes') await runTapesWindow();
else await runPlayer();

async function runPlayer() {
  if (!isDesktop) document.body.classList.add('web');
  const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  const stage = $('#stage');
  const popout = $<HTMLButtonElement>('#popout');
  const hint = $('#hint');
  const message = Object.assign(document.createElement('p'), { id: 'message', hidden: true });
  message.setAttribute('role', 'alert');

  if (!(settings.model in MODELS)) settings.model = 'blue-silver';
  if (!(settings.size in SIZES)) settings.size = 'M';
  fetchRoom();
  let device = await createDevice(settings.model);
  device.setVolume(settings.volume);
  device.setPressed('tone', settings.retro);

  const TIPS: Partial<Record<ButtonId, string>> = {
    rew: 'Tap: back · hold: rewind', play: 'Play', ff: 'Tap: next · hold: fast forward', stop: 'Stop', eject: 'Choose a cassette',
    flip: 'Turn the cassette over', volume: 'Volume', off: 'Switch off', settings: 'Settings', tone: 'Tape switch: NORMAL is clean, CrO₂ sounds retro', help: 'How to use Kassettenkind',
  };

  let mini: MiniPlayer | null = null;
  let popped = false;
  let label = '';
  let changing: Promise<void> = Promise.resolve(); // until the door is closed again
  let loaded = false; // the first cassette is simply there when the program starts
  let state: PlayerState | null = null;

  const player = new Player((s) => { state = s; show(s); }, notify);

  const view = new DeviceView($<HTMLCanvasElement>('#device'), device, {
    onButton: button,
    onVolume: volume,
    onHover(id) { $('#device').title = (id && TIPS[id]) || ''; },
    onMenu: (x, y) => menu.show(x, y),
    wheelAnywhere: () => isDesktop || popped,
    ...(isDesktop && {
      onMoveWindow: desktop.moveWindow,
      onMask: (w: number, h: number, solid: Uint8Array) => desktop.setMask(w, h, solid, Math.min(1, SIZES[settings.size])),
      onCapture: capture,
    }),
  });

  const panel = new SettingsPanel({
    onChooseFolder: () => void chooseFolder(),
    onClose: () => openPanel(false),
    onHelp: () => openHelp(true),
    onModel: () => void changeModel(),
    onSettings() {
      saveSettings();
      player.applySettings();
      if (isDesktop) desktop.setOnTop(settings.onTop);
    },
  });
  const help = new HelpPanel(() => openHelp(false));
  stage.append(panel.root, help.root, message);
  if (isDesktop) {
    desktop.setOnTop(settings.onTop);
    desktop.onTopChanged((on) => { settings.onTop = on; saveSettings(); panel.refresh(); });
  }
  const menu = new PlayerMenu(stage, {
    onSize: (size) => { settings.size = size; saveSettings(); resize(); },
    onModel: (id) => { settings.model = id; void changeModel(); },
    onToggle: () => capture(),
  });
  resize();

  /** An open panel or menu needs every click, also beside the player. */
  function capture(dragging = false) {
    if (isDesktop) desktop.setCapture(dragging || panel.open || menu.open || help.open);
  }

  /** On the desktop the window grows. It never gets smaller than M, so that menu and settings have room. */
  function resize() {
    const k = SIZES[settings.size];
    if (!isDesktop) { view.setZoom(k); return; }
    stage.style.setProperty('--device', `${Math.round(WINDOW * k)}px`);
    desktop.setSize(Math.round(WINDOW * Math.max(1, k)));
  }

  interface Collection { setAlbums(a: Album[], s: LibraryState): void; setCurrent(id: string): void; show(): void; prepare?(): void }
  const collection: Collection = isDesktop
    ? new TapesWindow((id) => { const a = albums.find((x) => x.id === id); if (a) void insert(a); }, () => void chooseFolder(), () => void updateLibrary())
    : await webCollection();

  function gently(): ScrollBehavior { return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; }
  function toTop() { window.scrollTo({ top: 0, behavior: gently() }); }

  async function webCollection(): Promise<Collection> {
    const { TapeBrowser } = await import('./tapes/browser');
    const place = Object.assign(document.createElement('div'), { id: 'tapes' });
    document.body.append(place);
    const browser = new TapeBrowser(place, {
      onTake(album) { if (locked) { wanted = album.id; opening ??= chooseFolder().finally(() => { opening = null; }); } },
      onInsert(album) { toTop(); void insert(album); },
      onChooseFolder: () => void chooseFolder(),
      onUpdate: () => void updateLibrary(),
      onClose: toTop,
      embedded: true,
    });
    // It draws only while it can be seen. Before that it gets ready quietly.
    new IntersectionObserver(([e]) => { if (e.isIntersecting !== browser.open) browser.show(e.isIntersecting, true); }, { threshold: 0.12 }).observe(place);
    return {
      setAlbums: (a, s) => browser.setAlbums(a, s),
      setCurrent: (id) => browser.setCurrent(id),
      show() {
        place.scrollIntoView({ behavior: gently(), block: 'start' });
        if (popped) notify('Choose a cassette in the browser tab.');
      },
    };
  }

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

  /** Colours of the paper labels, from the covers. Known before a cassette goes in. */
  const inks = new Map<string, LabelColors | null>();
  async function mixInks(album: Album) {
    if (inks.has(album.id)) return;
    const kept = await keptInks(album);
    if (kept !== undefined) { inks.set(album.id, kept); return; }
    const cover = await loadCover(album).catch(() => null);
    inks.set(album.id, cover && labelColors(cover.image));
    cover?.image.close();
  }

  const looks = (s: PlayerState): CassetteLook | null => {
    if (!s.album) return null;
    const { id, title, lines } = s.album;
    return { id, title, lines, side: s.sides > 1 ? 'AB'[s.side] : '', colors: inks.get(id) ?? null };
  };

  function show(s: PlayerState) {
    const side = s.sides > 1 ? 'AB'[s.side] : '';
    const next = s.album ? `${side}|${s.album.title}` : '';
    if (next !== label) {
      label = next;
      changing = device.setCassette(looks(s), !loaded);
      loaded = true;
      if (s.album) collection.setCurrent(s.album.id);
    }
    device.setTape({ rate: s.rate, progress: s.progress, sideB: s.side === 1 });
    device.setPressed('play', s.transport === 'play');
    view.invalidate();
    if (!isDesktop) caption();
  }

  function caption() {
    if (popped) hint.textContent = 'Keep this tab open while the mini player is running.';
    else if (!state?.album) hint.textContent = 'Press EJECT or scroll down to choose a cassette. Turn the player with the right mouse button, double-click to reset.';
    else hint.textContent = [state.sides > 1 && `Side ${'AB'[state.side]}`, state.track, clock(state.pos)].filter(Boolean).join(' · ');
  }

  function volume(change: number) {
    player.setVolume(settings.volume + change);
    device.setVolume(settings.volume);
    saveSettings();
    view.invalidate();
  }

  async function changeModel() {
    saveSettings();
    const { model } = settings;
    const next = await createDevice(model).catch(() => null);
    if (next) await view.prepare(next).catch(console.error);
    if (!next) { notify('This player could not be loaded.'); return; }
    if (model !== settings.model) { next.dispose(); return; } // another one was chosen meanwhile
    next.setVolume(settings.volume);
    next.setPressed('tone', settings.retro);
    if (state) {
      await next.setCassette(looks(state), true);
      next.setTape({ rate: state.rate, progress: state.progress, sideB: state.side === 1 });
      next.setPressed('play', state.transport === 'play');
    }
    if (model !== settings.model) { next.dispose(); return; }
    next.update(1); // all controls are where they belong
    view.setDevice(next);
    device = next;
    device.onDoor = door;
    label = '';
    if (state) show(state); // whatever changed in the meantime
  }

  function openPanel(open: boolean) {
    panel.toggle(open);
    if (open) help.toggle(false);
    capture();
  }

  function openHelp(open: boolean) {
    help.toggle(open);
    if (open) panel.toggle(false);
    capture();
  }

  const HOLD = 260; // milliseconds until skipping becomes spooling
  let hold = 0;
  let spooling = false;

  function button(id: ButtonId, phase: ButtonPhase) {
    if (id === 'volume') return;
    if (id === 'help') { if (phase === 'up') openHelp(true); return; }
    const down = phase === 'down';
    void player.wake().then(() => player.sound(down ? 'down' : 'up'));
    if (id !== 'play' && id !== 'tone') device.setPressed(id, down);
    view.invalidate();

    if (id === 'play' && down) player.play();
    if (id === 'stop' && down) player.stop();
    if (id === 'play' && down && !player.current) collection.show();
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
    if (id === 'eject') collection.show(); // the current cassette plays on until another one is chosen
    if (id === 'settings') openPanel(true);
    if (id === 'tone') {
      settings.retro = !settings.retro;
      device.setPressed('tone', settings.retro);
      saveSettings();
      player.applySettings();
    }
    if (id === 'off') off();
  }

  function off() {
    const wait = state?.transport === 'play' ? 600 : 150;
    player.stop();
    // Let the tape wind down first. A website cannot close itself, so there it only
    // stops and puts the mini player away.
    setTimeout(() => (isDesktop ? desktop.quit() : mini?.close()), wait);
  }

  const door = () => player.sound('door');
  device.onDoor = door;
  let wanted = '';
  /** Runs while the browser asks for the folder of last time. */
  let opening: Promise<void> | null = null;
  async function insert(chosen: Album) {
    if (opening) await opening;
    // After opening the folder the same album comes with files that can be read.
    const album = albums.find((a) => a.id === chosen.id) ?? chosen;
    if (locked) { wanted = ''; notify('Your browser needs your permission to open the folder again.'); return; }
    if (player.current?.id === album.id) { player.play(); return; }
    wanted = album.id;
    await mixInks(album);
    if (wanted !== album.id) return; // another one was picked meanwhile
    loaded = true;
    if (!(await player.load(album))) return;
    await changing;
    if (player.current?.id !== album.id) return;
    // The door is closed, now the button goes down by itself.
    await new Promise((r) => setTimeout(r, 220));
    if (player.current?.id === album.id) { player.sound('down'); player.play(); }
  }

  // ---- Library ----

  let albums: Album[] = [];
  let prepared = false;
  let folder = '';
  let reading = 0;

  function setAlbums(list: Album[], s: LibraryState) {
    albums = list;
    collection.setAlbums(list, s);
    // Once the player stands, the collection gets ready in the background.
    if (list.length && !prepared) { prepared = true; setTimeout(() => collection.prepare?.(), 1200); }
    panel.setFolder(folder, s === 'locked');
  }

  async function use(library: Library, whole = false) {
    const token = ++reading;
    folder = library.name;
    let restored = false;
    await collect(library.files, (list, done) => {
      if (token !== reading) return;
      setAlbums(list, done ? 'ready' : 'reading');
      // Put last time's cassette back in, but do not start the sound.
      const last = !restored && !player.current && albums.find((a) => a.id === store.get('last', ''));
      if (last) { restored = true; void mixInks(last).then(() => { if (!player.current && !wanted) void player.load(last); }); }
    }, () => token !== reading, whole);
  }

  let locked = false;
  async function chooseFolder() {
    try {
      const again = locked;
      const library = again ? await libraryAccess.unlock() : await libraryAccess.choose();
      if (library) {
        locked = false;
        if (!again) setAlbums([], 'reading');
        void use(library).catch(console.error);
      }
      else if (!albums.length) setAlbums([], 'none');
    } catch (e) {
      console.error(e);
      notify('This folder could not be opened.');
    }
  }

  /** Finds what was added, removed or changed in the folder since it was read. */
  async function updateLibrary() {
    const token = ++reading;
    const library = await libraryAccess.unlock().catch((e) => { console.error(e); return null; });
    if (token !== reading) return; // another folder was chosen meanwhile
    if (!library) { setAlbums(albums, 'failed'); return; }
    inks.clear();
    void use(library, true).catch(console.error);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { openPanel(false); openHelp(false); return; }
    if (panel.open || help.open || e.target instanceof HTMLButtonElement || (e.target as Element).closest?.('.tapes')) return;
    const action: Record<string, () => void> = {
      ' ': () => (state?.transport === 'play' ? player.stop() : player.play()),
      ArrowRight: () => player.skip(1),
      ArrowLeft: () => player.skip(-1),
      // On the website these scroll the page.
      ...(isDesktop && { ArrowUp: () => volume(0.05), ArrowDown: () => volume(-0.05) }),
    };
    if (action[e.key]) { e.preventDefault(); void player.wake().then(action[e.key]); }
  });

  if (!isDesktop) {
    popout.className = 'main-button';
    const label = (open: boolean) => {
      popped = open;
      document.body.classList.toggle('popped', open);
      popout.textContent = open ? 'Back to the table' : 'Pop out player';
      caption();
    };
    const window_ = (mini = new MiniPlayer(stage, (open) => { label(open); view.attach(); }));
    popout.addEventListener('click', () => window_.toggle().catch(() => { hint.textContent = 'Your browser blocked the window.'; }));
    label(false);
    $('#bar').hidden = false;
  }

  const last = await libraryAccess.restore().catch(() => null);
  if (last?.locked) { locked = true; folder = last.name; setAlbums(recall(last.files), 'locked'); }
  else if (last) { setAlbums([], 'reading'); void use(last); }
  else setAlbums([], 'none');
}
