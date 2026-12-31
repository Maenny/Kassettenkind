import { isDesktop } from '../platform/desktop';
import { store } from '../settings';
import { speaksGerman } from './language';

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
      + 'back into the digital world.',
    topics: [
      ['Choosing a cassette', [
        'Press EJECT. The first time, choose the folder with your radio plays, podcasts or music. Every album in it becomes a cassette. Your files stay on your computer.',
        'Drag the table to look around, zoom with the mouse wheel, or search by name.',
        'Click a cassette to pick it up and click it again to play it. A click beside it puts it back.',
        'Drag a cassette to another place on the table. Dropped onto another one, the two swap places. Your arrangement is kept. To move the table, drag between the cassettes. With a finger, hold a cassette for a moment to lift it.',
        'The button with the two arrows at the top right looks into your folder again: new cassettes appear, missing ones disappear.',
        'The cassette in the player is missing in the collection, its case stays empty until you play another one.',
        'Files that cannot be played are left out. You find a list of them in the settings.',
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
        'Hold the right mouse button and drag to turn it. A double click turns it back, another one to the other side. So it fits on the left and on the right of your screen.',
        'Click it with the right mouse button to change its size or choose another model.',
        ...(isDesktop ? ['Drag it with the left mouse button to move it across your desktop.'] : []),
        'The red battery light opens the settings.',
        'Does it stutter, or should the battery last longer? Choose a lower level at “Graphics” in the settings. Auto finds one by itself.',
        isDesktop ? 'OFF closes the program.' : 'OFF stops the tape.',
      ]],
      ['Covers', [
        'Square covers go into one of five inlays. Other shapes are cropped to a square from the middle.',
        'Upright pictures shaped like the front of a cassette case (about 2:3) fill the whole front.',
        'Scans of an unfolded cassette inlay are recognised too. Front, spine and flap go where they belong. A word like `MC` or `Kassette` in the file name helps.',
        'If there are several pictures, the scan of a real cassette wins. Then comes the picture whose name fits, then the one inside the audio file, and last one for the whole series or folder.',
        'A cassette without any picture lies on the table without a case.',
      ]],
      ['Naming your files', [
        'Best is one folder for each release, with its tracks and one picture: `Artist - Title/01 - First track.mp3` and `Artist - Title/cover.jpg`.',
        'Radio plays and podcasts are named `Series - Number - Title`. Name your files like this and everything fits: `Series - 01 - Title.mp3`. Several episodes may share one folder.',
        'Other spellings are brought into this form. What the file name leaves out is taken from the folder, the picture or the tags, for example the number from `Series 01 - Title.jpg`.',
        'File and folder names count more than the tags inside the files.',
        'Give a picture the same name or number as its episode: `Series - 01 - Title.jpg` or `01.jpg`. One picture named after the series, `Series.jpg`, is used for every episode without a picture of its own.',
        'Pictures may also lie in a folder called `covers`. Small differences in spelling do not matter.',
        'Releases on several discs belong into folders called `CD1`, `CD2` and so on.',
        'Episodes of a series get the same inlay when they share the artist or the name before the number.',
      ]],
      ['Keyboard', [isDesktop ? 'Space plays and stops, left and right change the track, up and down the volume.' : 'Space plays and stops, left and right change the track.']],
    ],
  },
  de: {
    name: 'Deutsch',
    title: 'So funktioniert Kassettenkind',
    close: 'Schließen',
    intro: '„Kassettenkind“ steht für eine Generation, die in ihrer Jugend mit Begeisterung Hörspiele und Mixtapes gehört hat – auf kleinen, batteriebetriebenen Geräten aus buntem Plastik. '
      + 'Ich selbst erinnere mich sehr gern daran zurück; das Hörspielhören hatte damals eine taktile Komponente, die mir heutzutage manchmal abgeht. '
      + 'Warum also nicht dieses Erlebnis - zumindest in Teilen - zurück in die digitale Welt holen? '
      + "Und wer damals lieber alte Madonna-Tapes als 'Masters Of The Universe' gehört hat, kann den Player natürlich auch für Musik benutzen.",
    topics: [
      ['Eine Kassette aussuchen', [
        'Drücke EJECT. Beim ersten Mal wählst du den Ordner mit deinen Hörspielen, Podcasts oder deiner Musik. Jedes Album darin wird zu einer Kassette. Deine Dateien bleiben auf deinem Computer.',
        'Ziehe den Tisch, um dich umzusehen, zoome mit dem Mausrad oder suche nach einem Namen.',
        'Ein Klick nimmt eine Kassette in die Hand, ein zweiter spielt sie ab. Ein Klick daneben legt sie zurück.',
        'Ziehe eine Kassette an einen anderen Platz auf dem Tisch. Lässt du sie auf einer anderen los, tauschen beide den Platz. Deine Anordnung bleibt gespeichert. Um den Tisch zu bewegen, ziehe zwischen den Kassetten. Mit dem Finger hältst du eine Kassette kurz, um sie anzuheben.',
        'Der Knopf mit den zwei Pfeilen oben rechts liest deinen Ordner neu ein: Neue Kassetten kommen dazu, fehlende verschwinden.',
        'Die Kassette im Gerät fehlt in der Sammlung. Ihre Hülle bleibt leer, bis du eine andere abspielst.',
        'Dateien, die sich nicht abspielen lassen, werden ausgelassen. Eine Liste davon steht in den Einstellungen.',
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
        'Halte die rechte Maustaste und ziehe, um es zu drehen. Ein Doppelklick dreht es zurück, ein weiterer zur anderen Seite. So passt es links und rechts auf deinen Bildschirm.',
        'Ein Klick mit der rechten Maustaste ändert die Größe oder das Modell.',
        ...(isDesktop ? ['Mit der linken Maustaste ziehst du es über deinen Desktop.'] : []),
        'Das rote Batterielicht öffnet die Einstellungen.',
        'Es ruckelt, oder der Akku soll länger halten? Wähle in den Einstellungen bei „Graphics“ eine niedrigere Stufe. Auto findet selbst eine passende.',
        isDesktop ? 'OFF beendet das Programm.' : 'OFF hält das Band an.',
      ]],
      ['Cover', [
        'Quadratische Cover kommen in einen von fünf Einlegern. Andere Formate werden mittig auf ein Quadrat zugeschnitten.',
        'Hochformatige Bilder in der Form einer Kassettenhülle (etwa 2:3) füllen die ganze Front.',
        'Auch Scans aufgeklappter Einleger werden erkannt. Front, Rücken und Lasche landen dort, wo sie hingehören. Ein Wort wie `MC` oder `Kassette` im Dateinamen hilft dabei.',
        'Gibt es mehrere Bilder, gewinnt der Scan einer echten Kassette. Danach kommt das Bild mit dem passenden Namen, dann das in der Audiodatei und zuletzt ein Bild für die ganze Serie oder den Ordner.',
        'Eine Kassette ganz ohne Bild liegt ohne Hülle auf dem Tisch.',
      ]],
      ['Dateien benennen', [
        'Am besten bekommt jede Veröffentlichung einen eigenen Ordner mit ihren Titeln und einem Bild: `Künstler - Titel/01 - Erster Titel.mp3` und `Künstler - Titel/cover.jpg`.',
        'Hörspiele und Podcasts heißen `Serie - Nummer - Titel`. Nennst du deine Dateien so, passt alles: `Serie - 01 - Titel.mp3`. Mehrere Folgen dürfen in einem Ordner liegen.',
        'Andere Schreibweisen werden in diese Form gebracht. Was im Dateinamen fehlt, kommt aus dem Ordner, dem Bild oder den Tags, zum Beispiel die Nummer aus `Serie 01 - Titel.jpg`.',
        'Datei- und Ordnernamen zählen mehr als die Tags in den Dateien.',
        'Gib dem Bild denselben Namen oder dieselbe Nummer wie seiner Folge: `Serie - 01 - Titel.jpg` oder `01.jpg`. Ein Bild mit dem Namen der Serie, `Serie.jpg`, gilt für alle Folgen ohne eigenes Bild.',
        'Bilder dürfen auch in einem Ordner namens `covers` liegen. Kleine Unterschiede in der Schreibweise machen nichts.',
        'Veröffentlichungen mit mehreren CDs gehören in Ordner namens `CD1`, `CD2` und so weiter.',
        'Folgen einer Serie bekommen denselben Einleger, wenn der Künstler oder der Name vor der Nummer gleich ist.',
      ]],
      ['Tastatur', [isDesktop ? 'Die Leertaste startet und stoppt, links und rechts wechseln den Titel, hoch und runter die Lautstärke.' : 'Die Leertaste startet und stoppt, links und rechts wechseln den Titel.']],
    ],
  },
};

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => Object.assign(document.createElement(tag), { textContent: text });

/**
 * The language chosen with the flags. Until then German for everyone whose
 * first language it is or who is in Germany. The time zone tells the country
 * without asking a stranger's server about the address of the visitor.
 */
export function language(): Language {
  const chosen = store.get<string>('help', '');
  if (chosen in TEXTS) return chosen as Language;
  return speaksGerman(navigator.languages?.[0] ?? navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'de' : 'en';
}

/** The first words of the instructions, also shown on the website. */
export const introduction = () => ({ text: TEXTS[language()].intro, lang: language() });

/** The instructions. A click on the type plate on the back of the player opens them. */
export class HelpPanel {
  readonly root = document.createElement('section');
  private close = make('button', '×');
  private text = make('div');
  private flags: HTMLButtonElement[];

  constructor(onClose: () => void, onLanguage: () => void) {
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
      b.onclick = () => { store.set('help', id); this.write(id); onLanguage(); };
      return b;
    });
    header.append(make('h1', 'Kassettenkind'), ...this.flags, this.close);
    this.text.className = 'text';
    this.text.tabIndex = 0; // can be scrolled with the keyboard
    this.root.append(header, this.text);
    this.write(language());
  }

  private write(language: Language) {
    const { title, close, intro, topics } = TEXTS[language];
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
