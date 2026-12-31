# Kassettenkind – Anforderungen

Lebendes Arbeitsdokument. Es gilt immer der Stand in dieser Datei.

- **Stand:** 31.12.2026
- **Phase:** M4 und M5: Rückmeldungen einarbeiten, restliche Muss-Anforderungen
- **Nächster Schritt:** Rückmeldung zu Geräuschen, Grafikstufen und zweiter Grundstellung (Version 0.28), dann Prüfungen für die Beta
- **Repository:** https://github.com/Maenny/Kassettenkind

**Status:** `offen` · `in Arbeit` · `fertig` · `später`
**Priorität:** `M` = muss in Version 1.0 · `S` = soll in 1.0, wenn möglich · `K` = kann, nach 1.0

**Pflege:** IDs bleiben fest und werden nicht neu vergeben. Entfallene Anforderungen werden durchgestrichen statt gelöscht. Jede Änderung an Entscheidungen kommt in Abschnitt 4, jede neue Fassung in Abschnitt 10.

---

## Was noch fehlt

**Muss für 1.0**

- Nichts Neues zu bauen, nur die Prüfungen unten

**Zu prüfen**

- Nahtlose Übergänge bei Live-Alben (HSP-9)
- Flüssigkeit, Last und Ton auf echten Windows-Rechnern, auch mit 1.000 Alben (REG-9, QUA-2 bis QUA-4)
- Firefox, Safari, Edge und macOS (WEB-3, WEB-4, WEB-11)

**Soll**

- Tray-Menü ergänzen (FEN-7)

---

## 1. Ziel

Ein einfacher Audio-Player für lokale Hörspiele, Podcasts und Musik, dessen Oberfläche ein drehbares 3D-Kassettengerät ist. Es liegt ohne Fenster und Rahmen direkt auf dem Desktop, und seine Tasten lassen sich drücken. Die Bibliothek ist eine Kassettensammlung aus 3D-Modellen mit automatisch erzeugten Hüllen, in der man stöbert.

**Schwerpunkt:** Hörspiele und Podcasts. Wer Musik hört, soll dabei keine Abstriche machen müssen.

**Plattformen**

| Plattform | Wann |
|---|---|
| Windows 10/11 | Version 1.0 |
| Webseite | Version 1.0, gleichrangig mit Windows. Vollwertiger Player ohne Installation, auch für macOS und Linux |
| Linux | später, die Architektur hält es offen |

**Nicht geplant:** Streaming-Dienste, Tag-Bearbeitung, Synchronisation, Mobil-Apps, eigenes Programm für macOS (dort über die Webseite).

---

## 2. Anforderungen

### BIB – Bibliothek

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| BIB-1 | Bibliotheksordner auswählen, alle Unterordner werden durchsucht | M | fertig |
| BIB-2 | Formate: MP3, AAC/M4A, FLAC, OGG, Opus, WAV | M | fertig |
| BIB-3 | Angaben in dieser Reihenfolge ermitteln: Dateiname → Ordnername → Name des Covers → Metadaten. Namen haben Vorrang, weil Nutzer sie bewusst vergeben. Was fehlt, kommt aus der nächsten Quelle | M | fertig |
| BIB-4 | Gängige Dateinamen verstehen, z. B. `01 - Titel`, `01 Artist - Titel`, `Artist - Album - 01 - Titel` | M | fertig |
| BIB-5 | Ein Ordner entspricht normalerweise einem Album, `CD1`/`CD2` werden zusammengefasst. Mehrere Hörspiele in einem Ordner werden anhand von Album-Tags, Folgennummern, Länge und passenden Bildern getrennt, Teile eines Hörspiels bleiben zusammen | M | fertig |
| BIB-6 | Cover nach Wahrscheinlichkeit zuordnen: übereinstimmende Wörter (seltene zählen mehr, der Serienname kaum), gleiche Folgennummer, kleine Tippfehler erlaubt. Auch Bilder aus übergeordneten Ordnern. Unsichere Treffer kommen erst nach dem Bild in der Audiodatei | M | fertig |
| ~~BIB-7~~ | ~~Ersatzmotiv ohne Cover~~ | ersetzt durch REG-17 | |
| BIB-8 | Ergebnis zwischenspeichern, beim Start nur Änderungen einlesen | S | fertig |
| BIB-9 | Unlesbare Dateien überspringen, kein Abbruch. Eine Liste mit Gründen steht in den Einstellungen, neue Fälle werden kurz gemeldet. „update library“ versucht sie noch einmal | M | fertig |
| ~~BIB-10~~ | ~~ALAC und WMA (brauchen einen Zusatzdecoder)~~ | entfällt, siehe E-30 | |
| BIB-11 | Folgen einer Serie heißen im Programm überall `[Serie] - [Episodennummer] - [Titel]`. Andere Schreibweisen werden umgeformt, Staffeln erscheinen als `S01E02`. Die Nummer hat mindestens zwei Stellen, innerhalb einer Serie gleich viele. Musikalben behalten Künstler und Titel | M | fertig |
| BIB-12 | Ein Bild mit dem Namen der Serie (`Erdsee.jpg`) oder ein `cover.jpg` im Serienordner gilt für alle Folgen ohne eigenes Bild | M | fertig |

### ABS – Wiedergabe und Tasten

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| ABS-1 | Tasten: Play, Stop, Vorspulen, Zurückspulen, Eject | M | fertig |
| ABS-2 | Kurz drücken springt einen Track, halten spult | M | fertig |
| ABS-3 | Lautstärke über ein Rad am Gerät (ziehen oder Mausrad) | M | fertig |
| ABS-4 | Richtungstaste wechselt zwischen Seite A und B | S | fertig |
| ABS-5 | Tastatur- und Medientasten: Play/Pause, Stopp, vor und zurück, auch wenn ein anderes Programm vorne ist. Sie wirken ab der ersten Wiedergabe. Das System zeigt dazu Titel und Cover | S | fertig |
| ABS-6 | Letztes Album und letzte Position beim Start wiederherstellen | S | fertig |
| ABS-7 | EJECT öffnet die Sammlung, die aktuelle Kassette spielt weiter, bis eine neue ausgewählt ist | M | fertig |
| ABS-8 | Eine neu ausgewählte Kassette startet von selbst, PLAY rastet dabei sichtbar ein | M | fertig |

### HSP – Hörspiele und Podcasts

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| HSP-1 | Jede Kassette merkt sich ihre eigene Position. Nach dem Einlegen geht es genau dort weiter | M | fertig |
| HSP-2 | Lange Einzeldateien von mehreren Stunden starten sofort und bleiben beim Spulen flüssig | M | fertig |
| HSP-3 | Kapitelmarken aus MP3, M4A/M4B, OGG, OPUS und FLAC lesen. FF und REW springen von Kapitel zu Kapitel, die Namen stehen auf der Lasche und auf der Webseite unter dem Gerät. Eine Datei mit Kapiteln läuft weiter in einem Stück ohne Seitenwechsel | M | fertig |
| ~~HSP-4~~ | ~~Einzeldatei in zwei Seiten teilen~~ | entfällt, siehe BND-5 | |
| HSP-5 | Kurz drücken bei Dateien ohne Kapitel: 30 Sekunden vor oder zurück | M | fertig |
| HSP-6 | Serien erkennen und nach Folgennummer sortieren (`Folge 012`, `012 - Titel`, Staffeln) | M | fertig |
| ~~HSP-7~~ | ~~Am Bandwickel in der Hülle ist zu sehen, wie weit eine Kassette gehört ist~~ | entfällt, siehe E-30 | |
| HSP-8 | Mehrere Dateien ohne Unterordner: jede lange Datei wird eine eigene Kassette | M | fertig |
| HSP-9 | Musik: nahtlose Übergänge zwischen Tracks (Live- und Konzeptalben) | M | in Arbeit. Umgesetzt, mit echten Live-Alben noch zu prüfen |
| ~~HSP-10~~ | ~~Einschlaf-Funktion: Stopp am Ende der Seite~~ | entfällt, siehe E-30 | |

### SND – Sounddesign

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| SND-1 | Tasten und Schalter klingen wie echte: eigene Aufnahmen für normale Tasten, Stop, CrO₂-Schalter und A/B-Schalter, siehe Abschnitt 8 | M | fertig |
| SND-2 | Start: Tempo und Tonhöhe laufen hoch. Stop: sie laufen herunter | M | fertig |
| SND-3 | Beim Spulen ist die Musik beschleunigt zu hören, auch rückwärts | S | fertig |
| SND-4 | Geräusche für Klappe, Hülle, Einsetzen, Herausnehmen, Ablegen und Richtungswechsel. Der hörbare Anschlag fällt mit der Bewegung zusammen | M | fertig |
| SND-5 | Bandrauschen und leichte Gleichlaufschwankungen, nur in Stellung CrO₂ (SND-7). Rauschen etwa 65 dB unter Vollaussteuerung, Schwankung etwa 0,05 % wie bei einem guten Tapedeck | S | fertig |
| SND-6 | Jede Effektgruppe ist einzeln abschaltbar | M | fertig |
| SND-7 | Schieberegler NORMAL/CrO₂ an der Geräteseite. NORMAL: unbearbeiteter Klang. CrO₂: nostalgischer Retro-Klang mit vollerem Bass, weicheren Höhen, leichter Sättigung und Kompression, etwa gleich laut. Keine Simulation echter Chrombänder | M | fertig |
| SND-8 | CrO₂ ist auf langes, angenehmes Hören abgestimmt: Bass +2 bis 3 dB um 85 Hz, Höhen bis 15 kHz höchstens 1 dB leiser, Verzerrung unter 0,5 % bei normalem Pegel (vorher bis 19 % bei lauten Stellen), gleich laut wie NORMAL auf 0,5 dB genau | M | fertig |

### BND – Bandlogik

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| BND-1 | Das Album wird in Seite A und B geteilt, an der Trackgrenze, die der halben Spielzeit am nächsten liegt. Die Trackreihenfolge bleibt | M | fertig |
| BND-2 | Am Ende von Seite A: Klack, Laufrichtung dreht, Seite B startet automatisch | M | fertig |
| BND-3 | Am Ende von Seite B: Band stoppt, die Taste springt heraus | M | fertig |
| BND-4 | Seitenwechsel ist abschaltbar, dann läuft das Album ohne Pause durch | M | fertig |
| BND-5 | Alben mit nur einem Track laufen am Stück durch, ohne Seiten und Richtungswechsel | M | fertig |

### MOD – 3D-Modelle

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| MOD-1 | Echtes 3D-Modell, per Maus frei drehbar | M | fertig |
| MOD-2 | Tasten bewegen sich sichtbar und sind direkt am Modell anklickbar | M | fertig |
| MOD-3 | Kassette ist durchs Fenster sichtbar, die Spulen drehen sich passend zu Tempo und Richtung | M | fertig |
| MOD-4 | Bandwickel wachsen und schrumpfen passend zur Position | M | fertig |
| MOD-5 | Animation: Klappe auf, Kassette heraus, neue hinein, Klappe zu | M | fertig |
| MOD-6 | Sechs Gerätemodelle nach den Stimmungsbildern, siehe Tabelle unten. Zunächst keine weiteren (E-30) | M | fertig |
| MOD-7 | Je Modell zunächst eine Farbvariante, weitere sollen später ohne neues Modell möglich sein | M | später |
| MOD-8 | Doppelklick dreht das Gerät in die Grundstellung. Steht es schon dort, dreht es sich zur anderen Seite (nach links oder rechts gewandt). Die gewählte Seite gilt für alle Geräte und bleibt gemerkt | S | fertig. Bei Beach Banana sind die Tasten nach links gewandt verdeckt |
| MOD-9 | Gebrauchte Oberflächen: abgeriebener Lack an den Kanten, Kratzer, leichte Verfärbungen, stumpfe Tasten | M | fertig |
| MOD-10 | Aufschrift nur „KASSETTENKIND“, je nach Vorlage in Righteous oder einer eigenen Schrift. Bei Beach Banana bestehen die Buchstaben aus spiegelndem Metall. Farbe, Verlauf und Streifen unterscheiden sich je Modell. Keine fremden Marken wie „WALKMAN“ oder „SONY“ | M | fertig |
| MOD-11 | Pfeil auf dem Gerät zeigt die Laufrichtung (Seite A oder B) | S | fertig |
| MOD-12 | Tasten sind schlüssig beschriftet, jede Funktion kommt genau einmal vor. Form und Anordnung folgen dem Stimmungsbild und dürfen sich von Modell zu Modell unterscheiden | M | fertig |
| MOD-13 | Glatte Flächen zeigen keine sichtbaren Netzkanten: flächengewichtete Normalen bei allen Modellen | M | fertig |
| MOD-14 | Glasklar: rauchig dunkler Kunststoff, die Kassette füllt fast die ganze Breite, keine Schraubpfosten im Blickfeld | M | fertig |
| MOD-15 | Geräte und Sammlung werden von einer 360°-Aufnahme eines echten Raums beleuchtet, damit Metall und Kunststoff glaubwürdig spiegeln. Auf dem Tisch kommt ein Licht für die Schatten dazu | M | fertig |
| MOD-16 | Beschriftungen haben Abstand zu Kanten, Fugen und Bedienteilen. Das gilt auch für den Text auf dem Batteriedeckel | M | fertig |
| MOD-17 | Einlegen ins leere Gerät: Klappe auf, Kassette erscheint und gleitet hinein, Klappe zu, Play-Taste. Die Kassette wird vorher fertig geladen | M | fertig |
| MOD-18 | Beim Modellwechsel bleibt alles stehen: gleiche Drehung, Kassette liegt schon drin, keine Animation, der Ton läuft weiter | M | fertig |
| MOD-19 | Jede sichtbar gedrückte Taste löst ihre Funktion aus, auch am Rand und wenn sie unter der Maus wegsinkt. Nur deutliches Wegziehen bricht ab | M | fertig |
| MOD-20 | Die Antriebspins drehen sich genauso schnell wie das jeweilige Zahnrad der Kassette, die Zähne greifen dabei zwischen die Stege. Bei See-through Elegance drehen sich auch die sichtbaren Zahnräder | M | fertig |

**Die Modelle**

| Nr. | Arbeitsname | Merkmale | Status |
|---|---|---|---|
| 1 | Blau-Silber („Ocean Blue Deluxe“) | Metallicblau mit silberner Oberleiste, kleines Fenster, rot-weiße Streifen, orange Akzenttaste | fertig |
| 2 | Blau-Schwarz | Blauer Metallrahmen, schwarze genarbte Klappe, schwarze Tasten, gelb-orangefarbenes Logo mit Flügelstreifen | offen |
| 3 | Neon („Neon Dreams“) | Graphitgraues Gehäuse mit blauen, violetten und orangefarbenen Lichtlinien, dunkles Fenster, eckiger Leuchtschriftzug. Die Linien leuchten heller, solange das Band läuft | fertig |
| 4 | Glasklar („See-through Elegance“) | Rauchig-transparentes Gehäuse mit grauer Oberseite, Technik sichtbar, Logo mit Chromverlauf | fertig |
| 5 | Bordeaux | Weinrot mit cremefarbener Leiste, goldene Tastenplatte, Tasten in Messing und Orange | offen |
| 6 | Nachtblau | Dunkelblaues Gehäuse, komplett durchsichtige Klappe, silberne Tasten, bunter Streifen quer über die Klappe | offen |
| 7 | Silber („Silver Bullet Supra“) | Gebürstetes Aluminium mit verchromter Kante und schwarzer Rückseite, blauer Chromschriftzug, Drehknopf und Tasten aus Metall | fertig |
| 8 | Gelb („Beach Banana“) | Hochformat: gelbes Gehäuse, schwarze Tastenleiste links mit silbernen Tasten, Gürtelclip aus Stahl | fertig |
| 9 | Weiß („Pearl White Bliss“) | Perlweißes, leicht vergilbtes Gehäuse, Klappe über die ganze Front mit abgeschrägten Rändern, blau-graues Logo mit Schwung, Regler an der rechten Seite | fertig |

### FEN – Desktop-Fenster

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| FEN-1 | Kein Rahmen, kein Hintergrund, nur das Gerät ist sichtbar | M | fertig |
| FEN-2 | Klicks neben dem Gerät gehen an den Desktop oder das Programm dahinter | M | fertig |
| FEN-3 | Verhält sich wie ein normales Fenster und kann überdeckt werden | M | fertig |
| FEN-4 | Option „Immer im Vordergrund“, standardmäßig aus | M | fertig |
| FEN-5 | Verschieben mit der linken Maustaste, Drehen mit der rechten oder mit Strg + linker Maustaste. Das gilt für Geräte und Hüllen, im Programm und auf der Webseite. Auf Touch-Geräten dreht der Finger | M | fertig |
| FEN-6 | Größe in vier Stufen S, M, L, XL (70, 100, 140, 180 %), die Mitte bleibt an ihrem Platz. Auf der Webseite wächst das Gerät weniger, damit es in jeder Lage ganz zu sehen ist. Das Programm merkt sich die Position von Gerät und Sammlung, auch auf einem zweiten Bildschirm. Gibt es den Platz nicht mehr, erscheint das Fenster am üblichen Ort | M | fertig |
| FEN-7 | Symbol im Infobereich: Anzeigen, Sammlung, Einstellungen, Beenden | S | in Arbeit. Always on top und Beenden fertig. Anzeigen, Sammlung und Einstellungen fehlen |
| FEN-8 | Off-Taste am Gerät beendet das Programm: Band läuft aus, dann schließt es. Löst erst beim Loslassen aus. Auf der Webseite stoppt sie die Wiedergabe | M | fertig |

### REG – Kassettensammlung in 3D

Die Bibliothek ist eine Sammlung echter 3D-Kassetten, in der man stöbert. Sie ist keine Liste und kein Raster aus flachen Bildern.

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| REG-1 | Eigenes Fenster mit einer 3D-Szene: Die Kassetten liegen flach in schrägen Reihen auf einer dunklen Fläche, von oben gesehen, mit hartem Licht und Schatten (Stimmungsbild) | M | fertig |
| REG-2 | Front der Einlegekarte im Format 65 × 102 mm: oben das quadratische Cover, darunter rund 37 mm mit KASSETTENKIND-Logo | M | fertig |
| ~~REG-3~~ | ~~Hinter und neben dem Cover liegt ein Farbverlauf: Er beginnt mit der Farbe am Bildrand und endet in einer weiteren Hauptfarbe des Covers~~ | ersetzt durch REG-27 | |
| REG-4 | Rücken mit Künstler und Album, sichtbar beim Drehen der Hülle | M | fertig |
| ~~REG-5~~ | ~~Mehrere Layoutvarianten, je Album dauerhaft gleich zugeordnet~~ | ersetzt durch REG-28 | |
| REG-6 | Das Kassettenetikett passt zur Hülle und zeigt Seite A oder B | S | fertig |
| REG-7 | Klick holt die Kassette nach vorne, der Rest wird unscharf. Zweiter Klick oder direkter Doppelklick lädt sie ins Gerät: der Deckel schwenkt auf und nimmt Inlay und Kassette mit, dann gleitet die Kassette aus dem Deckel heraus (MOD-5) | M | fertig |
| REG-8 | Suche und feste Sortierung nach Serie, Künstler, Nummer und Titel, ohne Auswahl (E-30). Verschobene Kassetten behalten ihren Platz | S | fertig |
| REG-9 | Bleibt auch bei 1.000 Alben flüssig | M | in Arbeit. Nur sichtbare Kassetten werden gezeichnet. Mit 1.000 Alben noch zu messen |
| REG-10 | 3D-Modell der Hülle: durchsichtiger Kunststoff, beweglicher Deckel, Einlegekarte und Kassette als eigene Teile | M | fertig |
| REG-11 | Die Textur der Einlegekarte (Front, Rücken, Rückseite) wird je Album erzeugt, das Cover ersetzt darin einen festen Bereich | M | fertig |
| REG-12 | Stöbern: mit der Maus ziehen (mit Schwung), Mausrad zoomt, die Kassette unter der Maus hebt sich leicht an | M | fertig |
| REG-13 | Die nach vorne geholte Kassette lässt sich mit der rechten Maustaste drehen. Klick daneben oder Esc legt sie zurück | M | fertig |
| REG-14 | Rückseite der Hülle wie bei echten Kassetten: Die Kassette ist durch den klaren Kunststoff zu sehen, nur die schmale Lasche des Inlays liegt am Rücken an. Darauf stehen Strichcode und Trackliste. Bei gescannten Einlegern wird deren Lasche verwendet | M | fertig |
| REG-15 | Die eingelegte Kassette fehlt in der Sammlung, bis eine andere gespielt wird. Ihre Hülle ist leer. Hat sie keine, bleibt auf dem Tisch ein freier Platz mit Umriss | S | fertig |
| REG-16 | Das Kassettenetikett ist wie mit Filzstift zweizeilig beschrieben: oben die Serie (bei Musik der Künstler), darunter der Titel. Lange Titel werden kleiner, ab mehr als 50 Zeichen mit „…“ gekürzt. Die Folgennummer steht nur dort, wenn der Titel fehlt. Umlaute und ß funktionieren | M | fertig |
| REG-17 | Kassetten mit gefundenem Cover haben eine Hülle, Kassetten ohne Cover liegen ohne Hülle auf dem Tisch, mit handschriftlichem Etikett | M | fertig |
| REG-18 | Scans echter Kassettencover erkennen (nur Front, Front mit Rücken, ganzer Einleger) und die Hülle komplett damit bedecken, ohne Logo. Gibt es mehrere Bilder, hat das echte Kassettencover Vorrang | M | fertig |
| REG-19 | Erscheint die Sammlung zum ersten Mal, fallen die Kassetten nacheinander von oben herein, der Reihe nach und schon in dem Muster, in dem sie auf dem Tisch liegen | S | fertig |
| REG-20 | Kassette, Hülle und gefalteter Einleger sind Blender-Modelle. Dieselbe Kassette mit derselben Farbe und demselben Etikett liegt auf dem Tisch und im Gerät. Gehäuse siehe REG-21 | M | fertig |
| REG-21 | Rund 80 % der Kassetten haben ein schwarzes Gehäuse mit Waffel- oder Narbenstruktur. Rund 20 % sind aus rauchigem, durchsichtigem Kunststoff mit leuchtenden Kanten wie die Hüllen: Bandwickel, Rollen und Bandweg sind zu sehen. Waffelmuster nur im dickeren Bereich mit den Löchern | M | fertig |
| REG-22 | Etiketten im Stil der Achtziger mit Streifen und Farbflächen in sechs Aufteilungen. Die Druckfarben stammen aus dem Cover, ohne Cover aus festen Farbreihen. Durchscheinende Kassetten tragen nur einen schmalen Streifen | M | fertig |
| REG-23 | Fünf Farbknöpfe unten links ändern die Farbe des Tisches: Nachtblau, Pflaume, Grün, Graphit, Ocker. Die Wahl bleibt gespeichert | M | fertig |
| REG-24 | Leichte Vignette über der Szene, nicht über der Bedienoberfläche | S | fertig |
| REG-25 | Suchfeld mit dem Text „Search [X] cassettes“, keine weitere Anzeige daneben. Kein eigener Schließen-Knopf im Programm; nur die Webseite hat „Back to the player“ | M | fertig |
| REG-26 | Die Hülle sieht aus wie klares Polystyrol: Flächen fast unsichtbar, Kanten leuchten, je flacher der Blick, desto stärker die Spiegelung (Fresnel). Die Lampen des Raums stehen seitlich, sodass sie nicht auf den Covern liegen | S | fertig |
| REG-27 | Fünf gezeichnete Inlay-Layouts mit Fenster für das Cover. Die Farben bleiben, wie sie gezeichnet sind. Das Programm schreibt Titel und Künstler auf den Rücken und die Trackliste auf die Lasche | M | fertig |
| REG-28 | Das Layout wird zufällig verteilt und bleibt bei jedem Start gleich. Alle Ausgaben einer Serie bekommen dasselbe. Eine Serie wird am Künstler oder am Namen vor der Folgennummer erkannt | M | fertig |
| REG-29 | Das Cover sitzt auf der Front mit gleichem Rand links und rechts, zum Papier und zur Hülle. Das Papier liegt dicht an den Innenwänden der Hülle | M | fertig |
| REG-30 | In der Einzelansicht haben Kassetten mit und ohne Hülle denselben Maßstab | M | fertig |
| REG-31 | Beim Laden dreht sich eine stilisierte Kassette, darunter „loading your library ...“. Sie bleibt, bis die erste Kassette fällt | M | fertig |
| REG-32 | Die Sammlung öffnet sofort: Ihr Fenster entsteht einmal unsichtbar nach dem Programmstart, Schließen blendet es nur aus. Fertige Einleger und Etikettenfarben werden in einer Datenbank (IndexedDB) gespeichert und nur neu gemacht, wenn sich Dateien, Titel oder die Programmversion ändern | M | fertig |
| REG-33 | Der farbige Untergrund zeigt feine Kratzer, abgenutzte Stellen und leichte Flecken, in jeder Farbe und ohne sichtbare Wiederholung | S | fertig |
| REG-34 | Das Magnetband läuft vom linken Wickel um beide Rollen zum rechten Wickel und folgt deren Größe. In den Öffnungen ist nur Band zu sehen, nie eine weiße Rolle | M | fertig |
| REG-35 | Kassetten lassen sich im Raster verschieben: auf eine andere (beide tauschen) oder auf einen leeren Platz. Die Anordnung wird gespeichert, neue Kassetten kommen ans Ende. Die Ansicht bewegt sich nur beim Ziehen zwischen den Kassetten, auf Touchscreens hebt kurzes Halten eine Kassette an. Während einer Suche liegt das Ergebnis zusammen, danach gilt wieder die eigene Anordnung | M | fertig |
| REG-36 | Knopf mit zwei Pfeilen im Kreis oben rechts, Tooltip „update library“: liest den Ordner neu ein, nimmt Neues auf, entfernt Fehlendes und meldet kurz das Ergebnis | M | fertig |

### EIN – Einstellungen

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| EIN-1 | Bibliotheksordner wählen und neu einlesen | M | fertig |
| EIN-2 | Schalter für die Effekte aus SND und BND | M | fertig |
| EIN-3 | Gerätemodell in den Einstellungen wählen, der Wechsel geschieht im laufenden Betrieb. | M | fertig |
| EIN-4 | Alle Texte für Endnutzer auf Englisch (Programm, Webseite, README), die Hilfe zusätzlich auf Deutsch. Dieses Dokument bleibt deutsch | M | fertig |
| EIN-5 | Einstellungen öffnen sich über die rote Batterie-LED am Gerät. Ihr Platz hängt vom Modell ab. Ist die Maus darüber, leuchtet sie und beleuchtet mit einem echten Licht das Gehäuse | M | fertig |
| EIN-6 | Rechtsklick auf das Gerät ohne Ziehen öffnet ein Menü: oben eine Reihe mit S, M, L, XL, darunter die sechs Geräte Ocean Blue Deluxe, See-through Elegance, Neon Dreams, Silver Bullet Supra, Beach Banana, Pearl White Bliss | M | fertig |
| EIN-7 | „Always on top“ in den Einstellungen und im Tray-Menü, wird gespeichert (nur Programm) | M | fertig |
| EIN-8 | Die Einstellungen sind klein und durchscheinend, das Gerät bleibt dahinter sichtbar | M | fertig |
| EIN-9 | Ein Klick auf das Schild an der Rückseite öffnet die Hilfe: Einleitung, Anleitung, Umgang mit Covern und Benennung von Dateien. Zwei Flaggen wechseln zwischen Englisch und Deutsch, die Wahl wird gemerkt. Vorauswahl siehe WEB-17. Jede Empfehlung zur Benennung ist durch einen Test abgesichert. Auch über „?“ in den Einstellungen erreichbar | M | fertig |

### DST – Auslieferung

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| DST-1 | Portabel: eine einzelne `.exe`, kein Installer, keine Administratorrechte | M | fertig |
| DST-2 | Einstellungen, Hörpositionen und Zwischenspeicher liegen in `Kassettenkind-Data` neben dem Programm. Ist der Ordner schreibgeschützt, wird der Standardordner des Benutzers verwendet | M | fertig |
| DST-3 | Fehlt WebView2 (ältere Windows-10-Systeme), erscheint eine verständliche Meldung, die auf Wunsch die Download-Seite von Microsoft öffnet | M | fertig |
| ~~DST-4~~ | ~~Webseite geht erst mit der Beta online~~ | ersetzt durch WEB-14, siehe E-26 | |
| DST-5 | Fortlaufende Version: Jeder Build zählt hinter dem Punkt eins weiter (0.1, 0.2 … 0.9, 0.10). Eine neue Hauptversion wie 1.0 gibt es nur auf ausdrückliche Ansage | M | fertig |
| DST-6 | Die Version steht als Seriennummer auf der Rückseite jedes Gerätemodells und in den Dateinamen der Builds | M | fertig |

### WEB – Webseite

Fester Bestandteil des Projekts, für alle, die nichts installieren wollen oder können.

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| WEB-1 | Gleicher Funktionskern wie das Programm. Das Gerät steht mittig auf der Seite, darunter der Einleitungstext aus der Hilfe | M | fertig |
| WEB-2 | Musik bleibt lokal im Browser, nichts wird hochgeladen | M | fertig |
| WEB-3 | Die Sammlung wird gemerkt und liegt beim nächsten Besuch sofort auf dem Tisch. Chrome und Edge: Beim Einlegen genügt eine Bestätigung, oder keine, wenn der Zugriff dauerhaft erlaubt wurde | M | in Arbeit. Umgesetzt, die Rückfrage von Chrome und Edge ist noch zu prüfen |
| WEB-4 | Firefox und Safari: Die Sammlung wird ebenso gemerkt, beim Einlegen muss der Ordner einmal je Besuch neu gewählt werden | M | in Arbeit. Umgesetzt, in Firefox und Safari noch zu prüfen |
| ~~WEB-5~~ | ~~Demo-Kassette mit frei lizenzierter Musik zum Ausprobieren~~ | entfällt, siehe E-30 | |
| ~~WEB-6~~ | ~~Mini-Player: Eine Taste löst das Gerät aus der Seite und öffnet es in einem kleinen, schwebenden Fenster (Document Picture-in-Picture; Chrome/Edge ab 116, Firefox ab 151)~~ | entfällt, siehe E-27 | |
| ~~WEB-7~~ | ~~Im Mini-Player sind Drehen, alle Tasten und Animationen nutzbar. Der Ton läuft beim Wechsel ohne Unterbrechung weiter~~ | entfällt, siehe E-27 | |
| ~~WEB-8~~ | ~~Safari: Ersatz über ein normales kleines Browserfenster, das nicht im Vordergrund bleibt~~ | entfällt, siehe E-27 | |
| ~~WEB-9~~ | ~~Beim Schließen des Mini-Players kehrt das Gerät auf die Seite zurück~~ | entfällt, siehe E-27 | |
| ~~WEB-10~~ | ~~Hintergrund des Mini-Players: Farbe oder Material passend zum Gerät, da Browserfenster nicht durchsichtig sein können~~ | entfällt, siehe E-27 | |
| WEB-11 | Funktioniert unter Windows, macOS und Linux in aktuellen Desktop-Browsern | M | in Arbeit. Chrome unter Linux geprüft, die übrigen Kombinationen stehen aus |
| ~~WEB-12~~ | ~~Sammlung und Gerät teilen sich eine Szene, die Kassette fliegt sichtbar von der Hülle ins Gerät~~ | entfällt, siehe E-27 | |
| WEB-13 | EJECT öffnet die Sammlung als Modal über der Seite, mit derselben Bedienung wie im Programm. „Back to the player“, Esc oder ein Klick daneben schließt sie | M | fertig |
| WEB-14 | Vorschau auf GitHub Pages: https://maenny.github.io/Kassettenkind/. Sie wird bei jedem Zusammenführen in `main` neu veröffentlicht | M | fertig |
| WEB-15 | Liegt keine Kassette im Gerät, zeigt ein handgezeichneter Pfeil mit „Start here!“ auf EJECT, auch mit geladener Sammlung und bei jedem Gerät an der richtigen Stelle. Er folgt beim Drehen und lässt sich anklicken | M | fertig |
| WEB-16 | Jedes Gerät hat eigene Hintergrundfarben (Mitte, Rand): Ocean Blue Deluxe #8b4e1d/#311502, See-through Elegance #20dfba/#2d3e41, Neon Dreams #514077/#0d0814, Silver Bullet Supra #718fa7/#2b4c61, Beach Banana #292929/#000000, Pearl White Bliss #fb6ad0/#7f1099. Der Wechsel ist weich | M | fertig |
| WEB-17 | Einleitung und Hilfe erscheinen auf Deutsch, wenn Deutsch die erste Sprache des Browsers ist oder die Zeitzone in Deutschland liegt. Die Wahl über die Flaggen hat Vorrang | M | fertig |
| WEB-18 | Download-Knopf oben rechts mit dem Hinweis „You can download Kassettenkind as a portable App for Windows!“ und der Größe der Datei. Er lädt ohne Anmeldung das neueste zusammengeführte Windows-Programm als ZIP. Auf schmalen Bildschirmen ausgeblendet | M | fertig |
| WEB-19 | Erklärende und begleitende Texte auf der Webseite und im Programm in Quicksand (OFL). Knöpfe, Menü und Suchfeld behalten die Systemschrift | M | fertig |
| WEB-20 | Die Zeile unter dem Gerät zeigt Titel und „Zeit / Gesamtdauer“. Bei Alben zählen beide Werte über alle Titel und Seiten | M | fertig |

### QUA – Qualität

Zielwerte sind Vorschläge und werden in M1 bis M3 überprüft.

| ID | Anforderung | Prio | Status |
|---|---|---|---|
| QUA-1 | Programm unter 30 MB (0.21: rund 12,5 MB als ZIP) | M | fertig |
| QUA-2 | 60 Bilder/s beim Drehen auf üblicher integrierter Grafik | M | in Arbeit. Auto senkt die Stufe, wenn es ruckelt (QUA-9). Auf echten Rechnern noch zu messen |
| QUA-3 | Im Stillstand kaum Last: nur zeichnen, wenn sich etwas bewegt | M | in Arbeit. Es wird nur bei Bewegung gezeichnet. Läuft nur das Band, sind es rund 30 Bilder/s, hinter der geöffneten Sammlung (Webseite) keine. Die Last ist noch zu messen |
| QUA-4 | Keine Aussetzer im Ton, auch nicht bei Animationen | M | in Arbeit. Der Ton läuft in einem eigenen AudioWorklet, ein Dauertest steht aus |
| QUA-5 | Musikdateien werden niemals verändert | M | fertig |
| QUA-6 | Das Gerät erscheint erst, wenn Licht und Texturen geladen sind, nie schwarz | M | fertig |
| QUA-7 | Die Kassetten fallen erst, wenn alle sichtbaren fertig sind. Beim Schieben entsteht höchstens eine Kassette pro Bild | M | fertig |
| QUA-8 | Beim Zurücklegen bleibt dasselbe Modell auf dem Tisch, nur der Druck wechselt | M | fertig |
| QUA-9 | Einstellung „Graphics“ mit Auto, High, Medium und Low. Auto misst die Bildrate bei Bewegung, senkt die Stufe erst im Stillstand und merkt sich das Ergebnis bis zur nächsten Version. High: volle Auflösung (bis 2-fach). Medium: höchstens 1,5-fach, kleinere Schatten, Beschriftungen und Oberflächen der Geräte wie bei High. Low: höchstens 1-fach (auf einfachen Bildschirmen 0,8-fach), gemalte Schatten, einfaches Plastik, kleinere Oberflächen | M | fertig. Verhalten auf echten schwachen Rechnern und Handys noch zu prüfen |
| QUA-10 | Die Webseite lädt die Kassette mit kleineren Texturen, die großen nur bei „High“. Die Geräte sind überall gleich. Gerät und Kassette zusammen: 4,3 MB statt früher 6,4 MB (Ocean Blue Deluxe) | M | fertig |
| QUA-11 | Versteckte Leistungsanzeige oben links, mit Strg + Umschalt + D an und aus: Bildrate, längste Pause, CPU- und GPU-Zeit pro Bild, Speicher, geladene Dateien, Auflösung und Stufe, getrennt für Gerät und Sammlung | S | fertig. JS-Speicher zeigen nur Chrome, Edge und das Windows-Programm, die GPU-Zeit nicht jeder Browser |
| QUA-12 | Keine Kompressionsspuren auf den Oberflächen: Relief (Normal-Map), Rauheit und Metall der Geräte werden verlustfrei gespeichert, die Verschattung getrennt | M | fertig |
| QUA-13 | Sparsame Modelle: Hülle 2.368 statt 4.184 Triangles, Kassette ohne Hülle rund 11.350 statt 18.500, ohne sichtbaren Unterschied | S | fertig |

---

## 3. Technik

| Bereich | Wahl |
|---|---|
| Oberfläche und 3D | TypeScript, three.js, Vite |
| Ton | Web Audio mit eigenem AudioWorklet für Tempo und Rückwärtslauf |
| Audiodateien | `mediabunny` (MPL-2.0): liest Metadaten und dekodiert stückweise, auch bei mehrstündigen Dateien |
| Desktop-Hülle | Tauri 2 (Rust, nutzt WebView2 von Windows) |
| 3D-Modelle | Blender per Python-Skript → GLB |
| Build | GitHub Actions: portables Windows-Programm bei jedem Pull Request, Webseite auf GitHub Pages bei jedem Zusammenführen in `main` |

**Regel für die Architektur:** Kern und Oberfläche rufen nie direkt Tauri auf. Alles Plattformabhängige (Dateien, Fenster, Einstellungen) läuft über eine kleine Schnittstelle mit je einer Umsetzung für Desktop und Web. So bleiben Linux und ein Wechsel der Hülle möglich.

**Struktur**

```
kassettenkind/
├─ ANFORDERUNGEN.md
├─ src/
│  ├─ library/     Dateien erkennen, benennen, Cover zuordnen
│  ├─ player/      Wiedergabe und Bandlogik
│  ├─ audio/       AudioWorklet, Klang, Kapitelmarken
│  ├─ scene/       three.js: Gerät, Kassetten, Licht
│  ├─ tapes/       Sammlung, Einleger, Etiketten
│  ├─ ui/          Einstellungen, Hilfe, Menü
│  ├─ platform/    Unterschiede zwischen Programm und Webseite
│  └─ fonts/
├─ src-tauri/      Fenster, Dateizugriff (Rust)
├─ models/         Blender-Skripte
├─ scripts/        Versionsnummer
└─ .github/workflows/
```

---

## 4. Entscheidungen

| Nr. | Datum | Entscheidung | Begründung |
|---|---|---|---|
| E-1 | 29.12.2026 | Windows zuerst, Linux später | Fokus |
| E-2 | 29.12.2026 | Normales Fensterverhalten, „Immer im Vordergrund“ als Option | |
| ~~E-3~~ | 29.12.2026 | ~~Geräusche werden selbst aufgenommen~~ | Ersetzt durch E-13 |
| E-4 | 29.12.2026 | Öffentliches GitHub-Repo | |
| E-5 | 29.12.2026 | 3D-Modelle entstehen per Skript in Blender | Reproduzierbar, versionierbar |
| E-6 | 29.12.2026 | Tauri statt Electron, bestätigt in E-19 | Electron 45 belegt leer 358 MB entpackt, rund 110 MB komprimiert. Tauri nutzt das vorhandene WebView2 |
| E-7 | 29.12.2026 | Eigene Gerätedesigns, die Marke „Walkman“ wird nicht verwendet | Marke und Designs von Sony |
| E-8 | 29.12.2026 | Die Bibliothek besteht aus 3D-Kassetten, das Cover ersetzt einen Teil der Textur | Soll sich anfühlen wie das Stöbern in der eigenen Sammlung |
| E-9 | 29.12.2026 | Die Webseite ist fester Bestandteil, deshalb three.js statt Godot | Musikformate, Ton und Dateizugriff sind im Browser direkt nutzbar. Godot bräuchte eine Erweiterung für FLAC/AAC/Opus und eigenes JavaScript für die Ordnerwahl |
| ~~E-10~~ | 29.12.2026 | ~~Die Webseite bekommt einen Mini-Player als schwebendes Fenster~~ | Ersetzt durch E-27 |
| E-11 | 29.12.2026 | Fünf Modelle mit je einer Farbvariante, gebrauchte Optik | Stimmungsbilder. Bild 3 und 5 ähneln sich stark und werden zu Modell 3 zusammengefasst |
| E-12 | 29.12.2026 | Schriften nur mit offener Lizenz (OFL, Apache, „100% Free“) | Repo ist öffentlich, Schriften werden mitgeliefert |
| E-13 | 29.12.2026 | Geräusche kommen aus einer SFX-Bibliothek | Sie behalten deren Lizenz und fallen nicht unter die Projektlizenz |
| E-14 | 29.12.2026 | Portables Programm ohne Installer | Einfach ausprobieren und rückstandsfrei löschen |
| E-15 | 29.12.2026 | Hörspiele und Podcasts sind der Schwerpunkt, Musik ohne Abstriche | siehe HSP |
| E-16 | 29.12.2026 | Logo in Righteous, Etiketten in TrashHand (Ersatz: Permanent Marker) | |
| ~~E-17~~ | 29.12.2026 | ~~Webseite geht erst mit der Beta online~~ | Ersetzt durch E-26 |
| E-18 | 29.12.2026 | Die Sammlung besteht aus schräg angeordneten, liegenden Kassetten. Klick holt nach vorne, zweiter Klick lädt | Stimmungsbild |
| E-19 | 29.12.2026 | Tauri ist bestätigt, das transparente Fenster funktioniert unter Windows | Test auf echtem PC |
| E-20 | 29.12.2026 | Versionszählung über die Nummer des Build-Laufs, Start bei 0.1 | Kein Handgriff nötig, keine Nummer doppelt. Fehlgeschlagene Builds hinterlassen Lücken |
| E-21 | 30.12.2026 | Neon ist das dritte Modell. Nachtblau rückt auf Platz 6 | Neue Vorlage |
| E-22 | 30.12.2026 | Raumlicht aus einer 360°-Aufnahme von Poly Haven (CC0), Farben abgeschwächt | Realistische Spiegelungen, freie Lizenz, nur 190 KB |
| E-23 | 30.12.2026 | Raumlicht ist die Lagerhalle („warehouse“), um 180° gedreht, in ihren echten Farben, für Gerät und Sammlung. Ersetzt die Halle aus E-22 | Auswahl aus der Vorschau |
| E-24 | 30.12.2026 | Builds entstehen nur noch im Pull Request, nicht beim Zusammenführen | Beim Zusammenführen entstünde dasselbe Programm ein zweites Mal |
| E-25 | 30.12.2026 | Datei- und Ordnernamen vor Metadaten | Nutzer benennen ihre Dateien bewusst, Metadaten sind oft falsch oder unvollständig |
| E-26 | 30.12.2026 | Webseite schon vor der Beta als Vorschau online | Wunsch nach einer Vorschau zum Ausprobieren und Zeigen |
| E-27 | 30.12.2026 | Kein Mini-Player, Sammlung auf der Webseite als Modal | Einfacher und gleiche Bedienung wie im Programm |
| E-28 | 30.12.2026 | Deutschland wird an der Zeitzone erkannt, nicht an der IP-Adresse | GitHub Pages kennt die Adresse der Besucher nicht. Ein fremder Dienst müsste sie bekommen, das wäre ein Datenschutzproblem |
| E-29 | 30.12.2026 | Das Windows-Programm liegt mit auf der Webseite | Dateien aus einem Build-Lauf bekommt man nur mit GitHub-Konto. Angeboten werden nur Builds, die in `main` stecken |
| E-30 | 31.12.2026 | Zunächst keine weiteren Modelle. Keine Sortierauswahl, kein Podcast-Datum, kein Hörfortschritt am Wickel, keine Demo-Kassette, keine Einschlaf-Funktion, kein ALAC und WMA | Entscheidung des Auftraggebers, der Umfang für 1.0 bleibt klein |
| E-31 | 31.12.2026 | Lizenz: MIT für den Code, CC BY 4.0 für Modelle, Texturen und Einleger | Geräusche und Schriften behalten ihre eigenen Lizenzen. Alle Hinweise stehen in `licenses.txt`, sie liegt dem Programm und der Webseite bei |
| E-32 | 31.12.2026 | Grafikstufen mit Auto als Vorgabe, die Webseite lädt die Kassette mit kleinen Texturen, die Geräte mit vollen | Schwache Rechner und Handys sollen flüssig bleiben, und die Webseite muss alles erst laden. Das Desktop-Programm enthält nur die großen Texturen und verkleinert sie bei Low selbst |

---

## 5. Offene Fragen

| Nr. | Frage | Vorschlag |
|---|---|---|
| ~~F-1~~ | ~~Wie teilen wir Alben mit nur einem langen Track?~~ | Entschieden, siehe BND-5 |
| ~~F-2~~ | ~~Wie unterscheiden wir Verschieben und Drehen?~~ | Entschieden, siehe FEN-5 |
| ~~F-3~~ | ~~Welche Lizenz?~~ | MIT für den Code, CC BY 4.0 für Modelle, Texturen und Einleger. Geräusche, Schriften und fremde Cover sind ausgenommen, siehe E-31 |
| F-4 | Projektsprache im Repo? | README auf Englisch, dieses Dokument auf Deutsch |
| ~~F-5~~ | ~~Godot 4 statt three.js + Tauri?~~ | Entschieden, siehe E-9 |
| ~~F-6~~ | ~~Wie wird die Sammlung präsentiert?~~ | Entschieden, siehe E-18 |
| ~~F-7~~ | ~~Enthält TrashHand Umlaute und ß?~~ | Umlaute ja. ß und æ werden als „ss“ und „ae“ geschrieben. ø, # und + sind leer und kommen aus Permanent Marker |
| ~~F-8~~ | ~~Sind Hörspiele und Podcasts der Schwerpunkt?~~ | Entschieden, siehe E-15 |
| ~~F-9~~ | ~~Podcasts nur als lokale Dateien oder auch per Abo?~~ | Entschieden: zuerst lokale Dateien, Abos und Streaming später |
| ~~F-10~~ | ~~Woher kommen die Geräusche, und erlaubt die Lizenz ein öffentliches Repo?~~ | Eigene Aufnahmen des Auftraggebers, sie dürfen ins Repository |
| ~~F-11~~ | ~~Wie klingt CrO₂ mit echter Musik und Sprache?~~ | CrO₂ klingt gut, so bestätigt am 31.12.2026 |
| ~~F-12~~ | ~~Kommen die Modelle 2 (Blau-Schwarz), 5 (Bordeaux) und 6 (Nachtblau) noch?~~ | Zunächst nicht, siehe E-30 |

---

## 6. Risiken

| Nr. | Risiko | Umgang |
|---|---|---|
| ~~R-1~~ | ~~Transparente Fensterflächen fangen Klicks ab (FEN-2)~~ | Gelöst: Rust fragt die Mausposition ab und reicht Klicks neben dem Gerät durch |
| R-2 | Transparenz oder 3D ruckelt in WebView2 | In M1 messen. Rückfallebene: Electron |
| R-3 | Linux: WebKitGTK zeigt teils Darstellungsfehler und hat im Test (Ubuntu 24.04) nur WAV abgespielt, weil Decoder für MP3 und andere Formate fehlen | Vor dem Linux-Start: Electron nur für Linux oder Decoder in Rust |
| R-4 | Windows warnt vor dem unsignierten Programm | In der README erklären, Signatur später prüfen |
| ~~R-5~~ | ~~Lange Tracks brauchen dekodiert viel Speicher~~ | Gelöst: stückweise Dekodierung, 3-Stunden-Datei getestet |
| R-6 | Viele Hüllen mit eigener Textur überlasten die Grafikkarte (1.000 Texturen mit 512 × 800 Pixeln brauchen unkomprimiert über 2 GB) | In der Übersicht nur kleine Covertexturen, gesammelt in wenigen großen Bildern, und nur für sichtbare Kassetten. Volle Auflösung nur für nahe oder herausgenommene Hüllen. Gleiche Modelle gemeinsam zeichnen (Instancing) |
| R-7 | Sammlung und Gerät liegen im Programm in zwei Fenstern, die Kassette kann nicht sichtbar hinüberfliegen | Sie fliegt aus dem Sammlungsfenster heraus, das Fenster schließt sich und die Kassette liegt im Gerät |
| ~~R-8~~ | ~~Der Mini-Player hängt am Browser-Tab: Wird der Tab geschlossen, endet die Wiedergabe~~ (entfällt mit E-27) | Hinweis auf der Seite. Beim Schließen während der Wiedergabe nachfragen |
| ~~R-9~~ | ~~Browser bremsen Tabs im Hintergrund, Animationen im Mini-Player könnten stocken~~ (entfällt mit E-27) | Zeichentakt vom Mini-Player-Fenster nehmen, in M1 testen |
| ~~R-10~~ | ~~SFX-Lizenzen verbieten oft, die Dateien einzeln weiterzugeben. Ein öffentliches Repo und eine Webseite tun genau das~~ | Entfällt, die Geräusche sind selbst aufgenommen |

---

## 7. Meilensteine

| Nr. | Inhalt | Fertig, wenn | Status |
|---|---|---|---|
| M1 | Fenster-Prototyp: drehbarer Klotz mit einer Taste | FEN-1, FEN-2 und FEN-5 funktionieren auf einem Windows-PC, E-6 ist bestätigt. Derselbe Klotz läuft auf der Webseite und im Mini-Player (WEB-6) | fertig |
| M2 | Lokale Dateien und Ton: Ordner wählen, Bandeffekt, Spulen, Seitenwechsel | Alben aus einem eigenen Ordner laufen komplett über beide Seiten | fertig |
| M3 | Erstes Gerätemodell mit Kassette und Animationen | Alle Tasten bedienbar, Eject vollständig animiert | fertig |
| M4 | Bibliothek und 3D-Kassettensammlung | Deine echte Sammlung wird korrekt eingelesen, und du kannst darin stöbern und eine Kassette einlegen | in Arbeit. Es fehlt die Bestätigung mit der echten Sammlung |
| M5 | Einstellungen, weitere Modelle und Farben | Alle Muss-Anforderungen erfüllt, im Programm und auf der Webseite | in Arbeit |
| M6 | Beta, dann Version 1.0: portables Programm und Webseite | Öffentlich herunterladbar und online | offen |

---

## 8. Geräusche

Selbst aufgenommen vom Auftraggeber (22 Dateien, FLAC, `src/audio/sfx/`). Varianten werden reihum gespielt.

| Anlass | Dateien |
|---|---|
| Play, REW, FF und EJECT, auch über Tastatur und Medientasten | `Button_1_Press_A` bis `C` |
| Stop, Bandende, Kassettenwechsel bei laufendem Band | `Stop_Button_A` bis `C` (Play springt hörbar mit hoch) |
| Schalter NORMAL/CrO₂ | `CrO2_Switch` |
| Side A/B, OFF und automatischer Seitenwechsel | `AB_Switch` |
| Klappe am Gerät auf und zu | `Lid_open_A` und `B`, `Lid_Close_A` und `B` |
| Kassette ins Gerät | `Cassette_Slide_In_A` bis `C` |
| Kassette aus Gerät oder Hülle | `Cassette_Slide_Out_A` bis `C` |
| Hülle öffnen | `Shell_open_A` bis `C` |
| Kassette landet auf dem Tisch: Regen am Anfang, Zurücklegen, Verschieben | `Drop_Cassette_On_Table`, beim Regen leiser und leicht verstimmt |

Ohne Geräusch: rote Leuchte, Typenschild, Loslassen von Tasten, Motor.

---

## 9. Ideen für später

- Orange Schaumstoff-Kopfhörer mit Kabel als Zubehör am Gerät (aus den Stimmungsbildern)
- Mixtapes: eigene Playlists als selbst beschriftete Kassette
- Bandtypen (Normal, Chrom, Metall) mit unterschiedlichem Klang
- Batterieanzeige, bei der „schwache Batterien“ das Band leiern lassen
- Hüllen als Druckvorlage exportieren

---

## 10. Änderungen

| Datum | Änderung |
|---|---|
| 29.12.2026 | Erste Fassung |
| 29.12.2026 | F-5 ergänzt: Vergleich mit Godot |
| 29.12.2026 | REG auf 3D-Kassettensammlung umgestellt (REG-10 bis REG-15 neu, REG-9 jetzt Muss), E-8, F-6, R-6, R-7 und Geräusche ergänzt |
| 29.12.2026 | Webseite als fester Bestandteil: WEB-6 bis WEB-12 neu, WEB-4 jetzt Muss, F-5 entschieden, E-9, E-10, R-8, R-9 ergänzt, M1 und M5 erweitert |
| 29.12.2026 | Stimmungsbilder eingearbeitet: fünf Modelle (MOD-6, MOD-7, MOD-9 bis MOD-12), Filzstift-Etiketten (REG-16), E-11, E-12, F-7, F-8. M1 begonnen, Transparenz und Durchklicken unter Linux (X11) erfolgreich getestet |
| 29.12.2026 | Schwerpunkt Hörspiele und Podcasts (HSP neu), portables Programm (DST neu), E-13 bis E-17, F-9, F-10 und R-10 ergänzt, E-3 ersetzt, F-1 und F-8 entschieden, Logo in Righteous |
| 29.12.2026 | Off-Taste ergänzt (FEN-8) |
| 29.12.2026 | M1 abgeschlossen. Sammlung als liegende Kassetten (REG-1, 7, 12, 13, 17), Einzeltracks ohne Seitenwechsel, Texte auf Englisch, F-2, F-6, F-7 und F-9 entschieden, E-18, E-19 |
| 29.12.2026 | M2 umgesetzt, Test mit echter Sammlung steht aus: Ordner einlesen, Bandeffekt, Spulen, Seitenwechsel, Hörposition je Kassette. Kassettenliste als Übergang bis zur 3D-Sammlung. R-3 ergänzt, R-5 gelöst. Offen aus HSP: Kapitelmarken |
| 29.12.2026 | Rückmeldung zu M2: Zuordnung von Hörspielen und Covern nach Wahrscheinlichkeit (BIB-5, BIB-6), Batterie-LED (EIN-5), Schalter NORMAL/CrO₂ (SND-7), Tape-Browser als Prototyp vorgezogen (REG), F-11 |
| 29.12.2026 | Versionsnummer auf der Rückseite und in Dateinamen (DST-5, DST-6), E-20 |
| 29.12.2026 | ABS-7, ABS-8, REG-3, REG-17, REG-18 nach Rückmeldung. Modell 1 (Blau-Silber) in erster Fassung aus Blender, mit Klappe und Kassettenwechsel |
| 29.12.2026 | Batterie-LED halbiert, MOD-13, REG-19, REG-20 und Modellwahl (EIN-3) ergänzt, Modell 4 (Glasklar) in erster Fassung |
| 29.12.2026 | Hülle mit sichtbarer Kassette und Lasche (REG-14), Einfallen im Muster (REG-19), eigene Tasten für Modell 4 (MOD-12, EIN-5) |
| 30.12.2026 | Neue Kassetten und Etiketten (REG-21, REG-22), Glasklar überarbeitet (MOD-14), Modell 3 (Neon) in erster Fassung, E-21 |
| 30.12.2026 | Fehler behoben: Auf langsamen Rechnern blieb das Gerät leer, wenn die Kassette erst nach der Klappenanimation fertig geladen war. Die Klappe wartet jetzt |
| 30.12.2026 | Raumlicht (MOD-15, E-22), Drehen überall mit rechts (FEN-5, REG-13), Hüllenanimation (REG-7), Milchglas-Kassetten (REG-21), Modelle 7 (Silber) und 8 (Gelb) in erster Fassung |
| 30.12.2026 | Beschriftungen aller Geräte überarbeitet (MOD-16), Modellnamen und Rechtsklick-Menü (EIN-6), Sammlung mit Tischfarben, Vignette und neuem Suchfeld (REG-23 bis REG-26), flüssigerer Start (QUA-6 bis QUA-8) |
| 30.12.2026 | Fünf Inlay-Layouts und Serienerkennung (REG-27, REG-28), neues Raumlicht (E-23), Einstellungen (EIN-7, EIN-8). Fehler behoben: Kassetten-Scans neben einem anderen Cover fehlten im Sammlungsfenster des Programms |
| 30.12.2026 | Hülle mit leuchtenden Kanten und Lampen neben den Covern (REG-26), zentrierte Cover (REG-29), gleicher Maßstab (REG-30), Ladeanimation (REG-31), Einlegen, Modellwechsel und Tasten (MOD-17 bis MOD-19), Layout 5 überarbeitet, E-24 |
| 30.12.2026 | Modell 9 (Weiß), Größen S bis XL (FEN-6, EIN-6), Hilfe über das Schild (EIN-9), durchsichtige Kassetten aufgewertet (REG-21), Inlay dicht an der Hülle (REG-29), CrO₂ neu abgestimmt (SND-5, SND-8) |
| 30.12.2026 | Sammlung öffnet sofort (REG-32), Untergrund mit Kratzern (REG-33), Seite von Modell 9 überarbeitet: Buchse höher, Beschriftungen mittig (MOD-16) |
| 30.12.2026 | Kapitelmarken (HSP-3), Bandweg (REG-34), Licht der Batterie-LED (EIN-5), Hilfe zweisprachig mit Covern und Dateinamen (EIN-9), Webseite neu aufgeteilt und Sammlung gemerkt (WEB-3, WEB-4, WEB-13). Fehler behoben: In kleinen Ordnern fehlte ein Cover trotz gleichen Namens |
| 30.12.2026 | Namen vor Metadaten und einheitliches Format (BIB-3, BIB-11, E-25), Seriencover (BIB-12), Kassetten verschieben (REG-35), Sammlung aktualisieren (REG-36) |
| 30.12.2026 | Etikett zweizeilig (REG-16), neue Einleitung der deutschen Hilfe (EIN-9), Vorschau der Webseite (WEB-14, E-26) |
| 30.12.2026 | Webseite neu aufgeteilt (WEB-1, WEB-13), Mini-Player entfernt (E-27), Pfeil (WEB-15), Hintergründe (WEB-16), automatische Sprache (WEB-17, E-28) |
| 30.12.2026 | Drehende Antriebspins (MOD-20), Download-Knopf (WEB-18, E-29), Georgia (WEB-19), neue Hintergrundfarben (WEB-16) |
| 31.12.2026 | Schrift Quattrocento (WEB-19, ersetzt Georgia), Gesamtdauer (WEB-20), Download als ZIP mit Größe (WEB-18) |
| 31.12.2026 | Status aller Anforderungen geprüft und aktualisiert, Übersicht „Was noch fehlt“ ergänzt, überholte Punkte gestrichen (REG-3, REG-5, DST-4, WEB-12, E-10, E-17), F-12 |
| 31.12.2026 | Kassetten blieben nach dem Neuladen manchmal unsichtbar, behoben (Version 0.22) |
| 31.12.2026 | Fensterposition (FEN-6), Meldung zu WebView2 (DST-3), leere Hülle (REG-15), Liste unlesbarer Dateien (BIB-9), Pfeil ohne Kassette (WEB-15), Schrift Quicksand (WEB-19), Farben von Ocean Blue Deluxe, Umfang geklärt (E-30) |
| 31.12.2026 | Medientasten (ABS-5), Lizenzen (E-31), Screenshots in der README |
| 31.12.2026 | Echte Geräusche eingebaut (SND-1, SND-4, Abschnitt 8, F-10), Platzhalter entfernt |
| 31.12.2026 | Grafikstufen (QUA-9), kleine Texturen (QUA-10), sparsameres Zeichnen (QUA-3), zweite Grundstellung (MOD-8) |
| 31.12.2026 | Grafikstufen neu abgestuft: Geräte ab Medium mit vollen Texturen, keine Blöcke mehr auf den Oberflächen (QUA-9, QUA-10), Leistungsanzeige (QUA-11) |
| 31.12.2026 | Muster in den Spiegelungen behoben: Es kam aus der verlustbehaftet gespeicherten Normal-Map (QUA-12). Hüllen und Kassetten mit rund 40 % weniger Triangles (QUA-13) |
