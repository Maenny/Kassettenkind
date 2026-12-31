import { loadFonts } from './fonts';
import { collect, recall } from './library/collection';
import { loadCover } from './library/cover';
import { contents, type Album, type Problem } from './library/types';
import { desktop, isDesktop } from './platform/desktop';
import { libraryAccess, type Library } from './platform/library';
import { loadSounds, type Sound } from './audio/sounds';
import { MediaKeys } from './platform/media-keys';
import { runTapesWindow, TapesWindow } from './platform/tapes';
import { Player, type PlayerState } from './player/player';
import { createDevice, MODELS, type ButtonId, type CassetteLook, type Step } from './scene/device';
import { fetchRoom } from './scene/light';
import { fewPictures } from './scene/quality';
import { DeviceView, type ButtonPhase } from './scene/view';
import { saveSettings, settings, store, type Graphics, type Size } from './settings';
import { labelColors, type LabelColors } from './tapes/art';
import type { LibraryState } from './tapes/browser';
import { keptInks } from './tapes/prints';
import { HelpPanel, introduction } from './ui/help';
import { PlayerMenu } from './ui/player-menu';
import { SettingsPanel } from './ui/settings-panel';
import { installStats } from './ui/stats';
import { StartHere } from './ui/start-here';
import { DOWNLOAD_SIZE, VERSION } from './version';

/** Side of the window on the desktop at size M, in pixels. */
const WINDOW = 420;
/** On the website the player must fit on the page in every position, so it grows less there. */
/** The settings lamp and the type plate are silent. */
const SOUND_OF: Partial<Record<ButtonId, Sound>> = {
  play: 'press', rew: 'press', ff: 'press', eject: 'press', stop: 'stop', tone: 'tone', flip: 'flip', off: 'flip',
};
const SIZES: Record<Size, number> = isDesktop ? { S: 0.7, M: 1, L: 1.4, XL: 1.8 } : { S: 0.7, M: 1, L: 1.15, XL: 1.3 };

await loadFonts();
installStats();

// The same page also serves as the collection window of the desktop program.
if (isDesktop && location.hash === '#tapes') await runTapesWindow();
else await runPlayer();

async function runPlayer() {
  if (!isDesktop) document.body.classList.add('web');
  const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  const stage = $('#stage');
  /** Website only: what is playing, below the player. */
  const about = Object.assign(document.createElement('p'), { id: 'about' });
  const status = Object.assign(document.createElement('p'), { id: 'status' });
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

  let pictures = fewPictures();
  let label = '';
  let changing: Promise<void> = Promise.resolve(); // until the door is closed again
  let loaded = false; // the first cassette is simply there when the program starts
  let state: PlayerState | null = null;
  /** It is clear whether last time's cassette is still there. */
  let known = false;
  /** What is known from last time is no news. */
  let recalled = true;

  loadSounds();
  const player = new Player((s) => { state = s; show(s); }, notify);
  /** Keys on the keyboard press the same buttons, so they sound the same. */
  const keys = {
    play: () => void player.wake().then(() => { if (state?.transport !== 'play' && player.current) player.sound('press'); player.play(); }),
    stop: () => void player.wake().then(() => { if (state?.transport === 'play') player.sound('stop'); player.stop(); }),
    skip: (direction: 1 | -1) => void player.wake().then(() => { if (player.current) player.sound('press'); player.skip(direction); }),
  };
  const mediaKeys = new MediaKeys(keys, smallCover);

  const view = new DeviceView($<HTMLCanvasElement>('#device'), device, {
    onButton: button,
    onVolume: volume,
    facing: settings.facing,
    onFacing(facing) { settings.facing = facing; saveSettings(); },
    onHover(id) { $('#device').title = (id && TIPS[id]) || ''; },
    onMenu: (x, y) => menu.show(x, y),
    wheelAnywhere: () => isDesktop || document.documentElement.scrollHeight <= innerHeight, // otherwise it scrolls the page
    ...(!isDesktop && { onDrawn: () => { if (start.active) start.point(view.locate('eject')); } }),
    ...(isDesktop && {
      onMoveWindow: desktop.moveWindow,
      onMask: (w: number, h: number, solid: Uint8Array) => desktop.setMask(w, h, solid, Math.min(1, SIZES[settings.size])),
      onCapture: capture,
    }),
  });

  const start = new StartHere(() => collection.show());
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
    onGraphics: () => void changeGraphics(),
  });
  const help = new HelpPanel(() => openHelp(false), introduce);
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

  interface Collection { setAlbums(a: Album[], s: LibraryState): void; setCurrent(id: string): void; show(): void; prepare?(): void; setGraphics?(g: Graphics): void }
  const collection: Collection = isDesktop
    ? new TapesWindow((id) => { const a = albums.find((x) => x.id === id); if (a) void insert(a); }, () => void chooseFolder(), () => void updateLibrary())
    : await webCollection();
  if (!isDesktop) dressPage();

  /** On the website the collection opens above the page, otherwise it is the same as in the program. */
  async function webCollection(): Promise<Collection> {
    const { TapeBrowser } = await import('./tapes/browser');
    const home = $('#home');
    const place = Object.assign(document.createElement('div'), { id: 'tapes', hidden: true });
    const frame = document.createElement('div');
    place.setAttribute('role', 'dialog');
    place.setAttribute('aria-modal', 'true');
    place.setAttribute('aria-label', 'Your cassettes');
    place.append(frame);
    document.body.append(place);
    const toggle = (open: boolean) => {
      if (place.hidden === !open) return;
      if (open) void player.wake(); // cassettes are heard as well
      place.hidden = !open;
      home.inert = open;
      document.body.classList.toggle('choosing', open);
      view.cover(open);
      browser.show(open, true);
    };
    const browser = new TapeBrowser(frame, {
      onTake(album) { if (locked) { wanted = album.id; opening ??= chooseFolder().finally(() => { opening = null; }); } },
      onInsert(album) { toggle(false); void insert(album); },
      onChooseFolder: () => void chooseFolder(),
      onUpdate: () => void updateLibrary(),
      onSound: (name, how) => player.sound(name, how),
      onClose: () => toggle(false),
      closable: true,
    });
    place.addEventListener('pointerdown', (e) => { if (e.target === place) toggle(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !(e.target as Element).closest?.('.tapes')) toggle(false); });
    return {
      setAlbums: (a, s) => browser.setAlbums(a, s),
      setCurrent: (id) => browser.setCurrent(id),
      show: () => toggle(true),
      setGraphics: (g) => browser.setGraphics(g),
    };
  }

  /** Everything on the website around the player. */
  function dressPage() {
    introduce();
    const download = document.createElement('div');
    download.id = 'download';
    const link = Object.assign(document.createElement('a'), { href: `./download/Kassettenkind-${VERSION}.zip`, textContent: 'Download' });
    link.setAttribute('download', '');
    link.setAttribute('aria-describedby', 'download-note');
    download.append(link, Object.assign(document.createElement('p'), { id: 'download-note', textContent: `You can download Kassettenkind as a portable App for Windows!${DOWNLOAD_SIZE && ` (ZIP, ${DOWNLOAD_SIZE})`}` }));
    $('#home').append(download, status, about);
    stage.append(start.root);
    document.body.append(message); // also seen while the collection is open
    paintPage();
  }

  function introduce() {
    const { text, lang } = introduction();
    Object.assign(about, { textContent: text, lang });
  }

  /** 0 is black, 1 is white. */
  function brightness(hex: string) {
    return [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => sum + w * (parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255) ** 2.2, 0);
  }

  function paintPage() {
    if (isDesktop) return;
    const [near, far] = MODELS[settings.model].page;
    document.documentElement.style.setProperty('--near', near);
    document.documentElement.style.setProperty('--far', far);
    document.body.classList.toggle('bright', brightness(near) > 0.7); // dark ink on it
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
  /** The cover, small enough to be shown beside the title by the system. */
  async function smallCover(album: Album): Promise<string | null> {
    const cover = await loadCover(album);
    if (!cover) return null;
    const { image } = cover, side = Math.min(image.width, image.height);
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    c.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
    image.close();
    return c.toDataURL('image/jpeg', 0.85);
  }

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

  /** On its way into the player, or about to be put back in from last time. */
  let coming = 0;
  /** The arrow to EJECT is there as long as there is no cassette in the player. */
  function pointToEject() {
    start.active = !isDesktop && !player.current && !coming && known;
    view.invalidate();
  }

  let shown = '';
  function show(s: PlayerState) {
    mediaKeys.update(s);
    const side = s.sides > 1 ? 'AB'[s.side] : '';
    const next = s.album ? `${side}|${s.album.title}` : '';
    if (next !== label) {
      label = next;
      changing = device.setCassette(looks(s), !loaded);
      loaded = true;
      if (s.album) collection.setCurrent(s.album.id);
      pointToEject();
    }
    device.setTape({ rate: s.rate, progress: s.progress, sideB: s.side === 1 });
    device.setPressed('play', s.transport === 'play');
    // While the tape runs the view draws by itself, at its own pace.
    const now = [next, s.transport, s.rate ? 'on' : s.progress].join('|');
    if (now !== shown) { shown = now; view.invalidate(); }
    if (!isDesktop) caption();
  }

  function caption() {
    const album = state?.album;
    const text = state && album ? [state.sides > 1 && `Side ${'AB'[state.side]}`, contents(album).length > 1 ? state.track : album.title].filter(Boolean).join(' · ') : '';
    const time = state && album ? `${clock(state.elapsed)} / ${clock(state.length)}` : '';
    if (status.dataset.now === text + time) return;
    status.dataset.now = text + time;
    // The digits of this font differ in width. In boxes of the same size the line does not shake every second.
    const digits = Object.assign(document.createElement('span'), { className: 'time' });
    digits.append(...[...time].map((c) => (/\d/.test(c) ? Object.assign(document.createElement('i'), { textContent: c }) : c)));
    status.replaceChildren(text, text && ' · ', digits);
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
    paintPage();
    device = next;
    device.onStep = step;
    label = '';
    if (state) show(state); // whatever changed in the meantime
  }

  /** Sharpness and plastic change at once, the pictures on the player when it is loaded anew. */
  async function changeGraphics() {
    const before = pictures;
    pictures = fewPictures();
    view.setGraphics(settings.graphics);
    collection.setGraphics?.(settings.graphics);
    if (pictures !== before) await changeModel(); else saveSettings();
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
    const noise = SOUND_OF[id];
    // The slide switch moves when it is let go, everything else when it goes down.
    void player.wake().then(() => { if (noise && phase === (id === 'tone' ? 'up' : 'down')) player.sound(noise); });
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
    // Let the tape wind down first. A website cannot close itself, so there it only stops.
    if (isDesktop) setTimeout(() => desktop.quit(), wait);
  }

  /** The noise ends with the movement: the lid clacks when it is shut, the cassette when it is in. */
  const step = (name: Step, seconds: number) => player.sound(name, name === 'lidClose' || name === 'slideIn' ? { hitIn: seconds * 0.95 } : {});
  device.onStep = step;
  let wanted = '';
  /** Runs while the browser asks for the folder of last time. */
  let opening: Promise<void> | null = null;
  async function insert(chosen: Album) {
    if (opening) await opening;
    // After opening the folder the same album comes with files that can be read.
    const album = albums.find((a) => a.id === chosen.id) ?? chosen;
    if (locked) { wanted = ''; notify('Your browser needs your permission to open the folder again.'); return; }
    if (player.current?.id === album.id) { keys.play(); return; }
    wanted = album.id;
    await mixInks(album);
    if (wanted !== album.id) return; // another one was picked meanwhile
    loaded = true;
    coming++;
    pointToEject();
    if (state?.transport === 'play') player.sound('stop'); // the button springs up before the lid opens
    const ok = await player.load(album).finally(() => { coming--; pointToEject(); });
    if (!ok) return;
    await changing;
    if (player.current?.id !== album.id) return;
    // The door is closed, now the button goes down by itself.
    await new Promise((r) => setTimeout(r, 220));
    if (player.current?.id === album.id) { player.sound('press'); player.play(); }
  }

  // ---- Library ----

  let albums: Album[] = [];
  let prepared = false;
  let folder = '';
  let reading = 0;
  let problems: Problem[] = [];

  function setAlbums(list: Album[], s: LibraryState) {
    albums = list;
    collection.setAlbums(list, s);
    // Last time's cassette may still turn up while the folder is being read.
    known = s !== 'reading' || !store.get('last', '');
    pointToEject();
    // Once the player stands, the collection gets ready in the background.
    if (list.length && !prepared) { prepared = true; setTimeout(() => collection.prepare?.(), 1200); }
    panel.setFolder(folder, s === 'locked');
  }

  function setProblems(list: Problem[], done: boolean) {
    const old = new Set(problems.map((p) => p.path)), fresh = list.filter((p) => !old.has(p.path)).length;
    if (done && fresh && !recalled) notify(`${fresh === 1 ? '1 file' : `${fresh} files`} cannot be played and ${fresh === 1 ? 'was' : 'were'} left out. The list is in the settings.`);
    if (!done) return;
    recalled = false;
    problems = list;
    panel.setProblems(list);
  }

  async function use(library: Library, whole = false) {
    const token = ++reading;
    folder = library.name;
    let restored = false;
    await collect(library.files, (list, done, bad) => {
      if (token !== reading) return;
      setAlbums(list, done ? 'ready' : 'reading');
      setProblems(bad, done);
      // Put last time's cassette back in, but do not start the sound.
      const last = !restored && !player.current && albums.find((a) => a.id === store.get('last', ''));
      if (last) {
        restored = true;
        coming++;
        void mixInks(last).then(async () => { if (!player.current && !wanted) await player.load(last); }).finally(() => { coming--; pointToEject(); });
        pointToEject();
      }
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
        recalled = false; // files that cannot be played are news now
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
    recalled = false;
    inks.clear();
    void use(library, true).catch(console.error);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { openPanel(false); openHelp(false); return; }
    if (panel.open || help.open || e.target instanceof HTMLButtonElement || (e.target as Element).closest?.('.tapes')) return;
    const action: Record<string, () => void> = {
      ' ': () => (state?.transport === 'play' ? keys.stop() : keys.play()),
      ArrowRight: () => keys.skip(1),
      ArrowLeft: () => keys.skip(-1),
      // On the website these scroll the page.
      ...(isDesktop && { ArrowUp: () => volume(0.05), ArrowDown: () => volume(-0.05) }),
    };
    if (action[e.key]) { e.preventDefault(); void player.wake().then(action[e.key]); }
  });

  const last = await libraryAccess.restore().catch(() => null);
  if (last?.locked) {
    locked = true;
    folder = last.name;
    const { albums: before, problems: bad } = recall(last.files);
    setAlbums(before, 'locked');
    setProblems(bad, true);
  }
  else if (last) { setAlbums([], 'reading'); void use(last); }
  else setAlbums([], 'none');
}
