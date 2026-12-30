import { isDesktop } from '../platform/desktop';
import { store } from '../settings';

type Language = 'en' | 'de';
/** `code` inside a line is set apart, for file names. */
interface Text { name: string; title: string; close: string; intro: string; topics: [title: string, lines: string[]][] }

const FLAGS: Record<Language, string> = {
  en: `<svg viewBox="0 0 60 36" aria-hidden="true"><path fill="#012169" d="M0 0h60v36H0z"/><path stroke="#fff" stroke-width="7" d="M0 0l60 36M60 0L0 36"/>
    <path stroke="#c8102e" stroke-width="3" d="M0 0l60 36M60 0L0 36"/><path stroke="#fff" stroke-width="12" d="M30 0v36M0 18h60"/><path stroke="#c8102e" stroke-width="7" d="M30 0v36M0 18h60"/></svg>`,
  de: '<svg viewBox="0 0 60 36" aria-hidden="true"><path fill="#111" d="M0 0h60v12H0z"/><path fill="#d00" d="M0 12h60v12H0z"/><path fill="#ffce00" d="M0 24h60v12H0z"/></svg>',
};

const TEXTS: Record<Language, Text> = {
  en: {
    name: 'English',
    title: 'How to use Kassettenkind',
    close: 'Close',
    intro: "'Kassettenkind' is German for 'child of tapes' and describes a certain generation that loved listening to radio plays and mixtapes in their youth – "
      + 'with battery-driven small gadgets for cassettes. I certainly remember these plastic portable audio players very fondly, so I thought of bringing this experience '
      + 'back into the digital world. Here is how to use it:',
    topics: [
      ['Choosing a cassette', [
        'Press EJECT. The first time, choose the folder with your radio plays, podcasts or music. Every album in it becomes a cassette. Your files stay on your computer.',
        isDesktop ? 'Drag the table to look around, zoom with the mouse wheel, or search by name.'
          : 'Drag the table to look around and zoom with + and − or with Ctrl and the mouse wheel. You can also search by name.',
        'Click a cassette to pick it up and click it again to play it. A click beside it puts it back.',
        ...(isDesktop ? [] : ['The website remembers your collection. For the first cassette after a while your browser asks for the folder again, because only you can give it access.']),
      ]],
      ['Playing', [
        'PLAY and STOP do what they always did. Every cassette remembers where you stopped.',
        'Tap FF or REW for the next or previous track or chapter. In a long recording without chapters they jump 30 seconds. Hold them to wind the tape.',
        isDesktop ? 'Drag the volume wheel, or turn the mouse wheel anywhere on the player.' : 'Drag the volume wheel, or turn the mouse wheel over it.',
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
      ['Covers', [
        'Square covers go into one of five inlays. Other shapes are cropped to a square from the middle.',
        'Upright pictures shaped like the front of a cassette case (about 2:3) fill the whole front.',
        'Scans of an unfolded cassette inlay are recognised too. Front, spine and flap go where they belong. A word like `MC` or `Kassette` in the file name helps.',
        'If there are several pictures, the scan of a real cassette wins. Then comes the picture whose name fits, then the one inside the audio file, and last a general one from the folder.',
        'A cassette without any picture lies on the table without a case.',
      ]],
      ['Naming your files', [
        'Best is one folder for each release, with its tracks and one picture: `Artist - Title/01 - First track.mp3` and `Artist - Title/cover.jpg`.',
        'Several episodes in one folder work as well. Give the picture the same name or number as the episode: `Series 012 - Title.mp3` and `Series 012 - Title.jpg`.',
        'Pictures may also lie in a folder called `covers`. Small differences in spelling do not matter.',
        'Releases on several discs belong into folders called `CD1`, `CD2` and so on.',
        'Tags inside the files count more than file names, so good tags make the best labels.',
        'Episodes of a series get the same inlay when they share the artist or the name before the number.',
      ]],
      ['Keyboard', [isDesktop ? 'Space plays and stops, left and right change the track, up and down the volume.' : 'Space plays and stops, left and right change the track.']],
    ],
  },
  de: {
    name: 'Deutsch',
    title: 'So funktioniert Kassettenkind',
    close: 'Schließen',
    intro: 'Ein „Kassettenkind“ gehört zu jener Generation, die in ihrer Jugend mit Begeisterung Hörspiele und Mixtapes gehört hat – '
      + 'auf kleinen, batteriebetriebenen Geräten für Kassetten. Ich selbst erinnere mich sehr gern an diese tragbaren Player aus Plastik und wollte dieses Erlebnis '
      + 'zurück in die digitale Welt holen. So funktioniert es:',
    topics: [
      ['Eine Kassette aussuchen', [
        'Drücke EJECT. Beim ersten Mal wählst du den Ordner mit deinen Hörspielen, Podcasts oder deiner Musik. Jedes Album darin wird zu einer Kassette. Deine Dateien bleiben auf deinem Computer.',
        isDesktop ? 'Ziehe den Tisch, um dich umzusehen, zoome mit dem Mausrad oder suche nach einem Namen.'
          : 'Ziehe den Tisch, um dich umzusehen, und zoome mit + und − oder mit Strg und dem Mausrad. Du kannst auch nach einem Namen suchen.',
        'Ein Klick nimmt eine Kassette in die Hand, ein zweiter spielt sie ab. Ein Klick daneben legt sie zurück.',
        ...(isDesktop ? [] : ['Die Webseite merkt sich deine Sammlung. Für die erste Kassette nach einer Pause fragt dein Browser noch einmal nach dem Ordner, denn nur du kannst den Zugriff erlauben.']),
      ]],
      ['Abspielen', [
        'PLAY und STOP tun, was sie immer getan haben. Jede Kassette merkt sich, wo du aufgehört hast.',
        'Tippe FF oder REW an, um zum nächsten oder vorigen Titel oder Kapitel zu springen. In langen Aufnahmen ohne Kapitel sind es 30 Sekunden. Halte die Taste, um zu spulen.',
        isDesktop ? 'Ziehe am Lautstärkerad oder drehe das Mausrad irgendwo über dem Gerät.' : 'Ziehe am Lautstärkerad oder drehe das Mausrad darüber.',
        'Alben haben eine Seite A und eine Seite B. Das Gerät wechselt von selbst, mit SIDE A/B geht es sofort.',
        'Der Bandschalter: NORMAL lässt den Klang unverändert, CrO₂ gibt ihm die Wärme eines alten Bandes.',
      ]],
      ['Das Gerät', [
        'Halte die rechte Maustaste und ziehe, um es zu drehen. Ein Doppelklick dreht es zurück.',
        'Ein Klick mit der rechten Maustaste ändert die Größe oder das Modell.',
        ...(isDesktop ? ['Mit der linken Maustaste ziehst du es über deinen Desktop.'] : []),
        'Das rote Batterielicht öffnet die Einstellungen.',
        isDesktop ? 'OFF beendet das Programm.' : 'OFF hält das Band an.',
      ]],
      ['Cover', [
        'Quadratische Cover kommen in einen von fünf Einlegern. Andere Formate werden mittig auf ein Quadrat zugeschnitten.',
        'Hochformatige Bilder in der Form einer Kassettenhülle (etwa 2:3) füllen die ganze Front.',
        'Auch Scans aufgeklappter Einleger werden erkannt. Front, Rücken und Lasche landen dort, wo sie hingehören. Ein Wort wie `MC` oder `Kassette` im Dateinamen hilft dabei.',
        'Gibt es mehrere Bilder, gewinnt der Scan einer echten Kassette. Danach kommt das Bild mit dem passenden Namen, dann das in der Audiodatei und zuletzt ein allgemeines Bild aus dem Ordner.',
        'Eine Kassette ganz ohne Bild liegt ohne Hülle auf dem Tisch.',
      ]],
      ['Dateien benennen', [
        'Am besten bekommt jede Veröffentlichung einen eigenen Ordner mit ihren Titeln und einem Bild: `Künstler - Titel/01 - Erster Titel.mp3` und `Künstler - Titel/cover.jpg`.',
        'Mehrere Folgen in einem Ordner gehen auch. Gib dem Bild denselben Namen oder dieselbe Nummer wie der Folge: `Serie 012 - Titel.mp3` und `Serie 012 - Titel.jpg`.',
        'Bilder dürfen auch in einem Ordner namens `covers` liegen. Kleine Unterschiede in der Schreibweise machen nichts.',
        'Veröffentlichungen mit mehreren CDs gehören in Ordner namens `CD1`, `CD2` und so weiter.',
        'Tags in den Dateien zählen mehr als Dateinamen. Gute Tags ergeben also die besten Etiketten.',
        'Folgen einer Serie bekommen denselben Einleger, wenn der Künstler oder der Name vor der Nummer gleich ist.',
      ]],
      ['Tastatur', [isDesktop ? 'Die Leertaste startet und stoppt, links und rechts wechseln den Titel, hoch und runter die Lautstärke.' : 'Die Leertaste startet und stoppt, links und rechts wechseln den Titel.']],
    ],
  },
};

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => Object.assign(document.createElement(tag), { textContent: text });

/** The instructions. A click on the type plate on the back of the player opens them. */
export class HelpPanel {
  readonly root = document.createElement('section');
  private close = make('button', '×');
  private text = make('div');
  private flags: HTMLButtonElement[];

  constructor(onClose: () => void) {
    this.root.id = 'help';
    this.root.className = 'panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    const header = make('header');
    header.setAttribute('data-tauri-drag-region', '');
    this.close.type = 'button';
    this.close.onclick = onClose;
    this.flags = (Object.keys(TEXTS) as Language[]).map((id) => {
      const b = make('button');
      Object.assign(b, { type: 'button', className: 'flag', title: TEXTS[id].name, lang: id });
      b.dataset.id = id;
      b.setAttribute('aria-label', TEXTS[id].name);
      b.innerHTML = FLAGS[id];
      b.onclick = () => { store.set('help', id); this.write(id); };
      return b;
    });
    header.append(make('h1', 'Kassettenkind'), ...this.flags, this.close);
    this.text.className = 'text';
    this.text.tabIndex = 0; // can be scrolled with the keyboard
    this.root.append(header, this.text);
    this.write(store.get<Language>('help', 'en'));
  }

  private write(language: Language) {
    const { title, close, intro, topics } = TEXTS[language] ?? TEXTS.en;
    this.root.lang = language;
    this.root.setAttribute('aria-label', title);
    this.close.title = close;
    this.close.setAttribute('aria-label', close);
    for (const b of this.flags) b.setAttribute('aria-pressed', String(b.dataset.id === language));
    this.text.replaceChildren(make('p', intro), ...topics.flatMap(([heading, lines]) => {
      const list = make('ul');
      list.append(...lines.map((line) => {
        const item = make('li');
        item.append(...line.split('`').map((part, i) => (i % 2 ? make('code', part) : part)));
        return item;
      }));
      return [make('h2', heading), list];
    }));
    this.text.scrollTop = 0;
  }

  get open() { return !this.root.hidden; }

  toggle(open: boolean) {
    this.root.hidden = !open;
    if (open) { this.text.scrollTop = 0; this.close.focus(); }
  }
}
