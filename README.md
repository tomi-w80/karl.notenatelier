# Karls Notenatelier

Eigene Musik schreiben, direkt im Browser: Noten mit Stift oder Finger zeichnen oder summen oder ein Notenblatt fotografieren, anhören, speichern und als
Notenblatt drucken. Ohne Anmeldung, auch offline, am besten auf einem Tablet. 28 Instrumente vom Klavier bis zum
ganzen Orchester mit Chor, dazu Lautstärken, Bögen, Wiederholungen, Tempowechsel, Liedtext, Mischpult, Bühne mit
verschiedenen Räumen, Dirigentenmodus und Übemodus. Zu einer Melodie
schreibt die App auf Wunsch eine Begleitung oder einen vierstimmigen Satz. Export als MP3, WAV, MIDI, MusicXML und PDF.

Zurzeit online: https://apps.karl-warnecke.de/notenatelier/

## Loslegen

Es braucht nur Node.js 22 oder neuer, keine weiteren Pakete.

```sh
npm start      # Vorschau auf http://localhost:8080
npm test       # prüft Liedmodell, Handschrift, MIDI, PDF und die Offline-Dateiliste
```

Die Browsertests brauchen zusätzlich Playwright. `npm start` muss dabei laufen:

```sh
npm install --no-save playwright && npx playwright install chromium
npm run test:browser      # andere Adresse: APPURL=http://localhost:8092/ npm run test:browser
```

Als Docker-Container:

```sh
docker build -t notenatelier .
docker run --rm -p 8092:8080 notenatelier      # http://localhost:8092
```

Auf den Server bringen: [deploy/README.md](deploy/README.md)

## Aufbau

Reine ES-Module ohne Pakete. `build.mjs` kopiert `app/` nach `dist/` und trägt die Version für den Service Worker ein.

| Datei | Aufgabe |
| --- | --- |
| `app/js/app.js` | Oberfläche: Zeiger, Werkzeuge, Dialoge, Wiedergabe |
| `app/js/model.js` | Lied als JSON: Takte, Stimmen, Abschnitte, Taktart, Tonart, Zeichen, Liedtext, Besetzung. `compile` macht daraus die Töne samt Wiederholungen und Lautstärken |
| `app/js/cast.js`, `app/js/conduct.js` | Besetzung zusammenstellen, Dirigentenpult |
| `app/js/layout.js` | Notensatz, erzeugt Zeichenbefehle für Bildschirm (`svg.js`) und PDF (`pdf.js`) |
| `app/js/ink.js`, `app/js/net.js`, `app/js/net2.js` | zwei kleine neuronale Netze (laufen auf dem Gerät): eins für Noten und Pausen, eins für Lautstärken von pp bis ff |
| `app/js/recognize.js` | teilt Striche in Zeichen auf, findet Notenkopf, Hals, Balken und Akkorde, dazu Gabeln, Bögen, Akzent, Fermate und Wiederholungszeichen |
| `app/js/klang.js` | Instrumente aus `app/klang/*.kna` spielen: Lautstärke-Schichten, Spieltechniken, Bogenwechsel, Vibrato |
| `app/js/raum.js` | Nachhall der Räume, wird im Browser berechnet |
| `app/js/audio.js` | Mischpult, Wiedergabe, WAV- und MP3-Export |
| `app/js/ueben.js` | Übemodus: eigene Stimme vorn, langsamer, Stelle in Schleife, Anfangston |
| `app/js/werkstatt.js`, `app/js/horcher.js`, `app/js/summwerk.js` | Summ-Werkstatt: Mikrofon, Anzeige, Verbessern, Einfügen; Aufnahme (AudioWorklet) und Auswertung (Worker) |
| `app/js/summen.js` | Tonhöhe, Töne, Tonart, Tempo und Rhythmus aus einer Aufnahme erkennen, dazu Mundschlagzeug. Reine Rechnung, ohne Browser prüfbar |
| `app/js/takte.js` | Werkzeug „Kopieren“: Takte antippen und auf andere Instrumente ziehen |
| `app/js/foto.js`, `app/js/blattwerk.js` | Noten fotografieren: Bild holen oder einfügen, Ergebnis mit dem Foto vergleichen, ins Lied schreiben; Rechnung im Hintergrund |
| `app/js/zeilen.js`, `app/js/blatt.js` | im Foto die Notenlinien finden, auch schief, schattig oder gewölbt, und jede Zeile gerade ziehen |
| `app/js/blattnetz.js`, `app/js/blattgewichte.js` | kleines neuronales Netz, das die Zeichen einer Zeile findet (Gewichte erzeugt mit `tools/noten/`) |
| `app/js/lesen.js` | aus den Zeichen Musik machen: Schlüssel, Tonart, Taktart, Akkorde, Triolen, volle Takte |
| `app/js/satz.js` | Tonfolgen in volle Takte schreiben (Haltebögen, Pausen, Triolen) und wieder lesen, Auftakt und Taktart erraten |
| `app/js/harmonie.js`, `app/js/begleiter.js` | Akkorde zur Melodie, Begleitstile, vierstimmiger Satz; Dialoge dazu |
| `app/js/probe.js` | Vorschau in Dialogen: kleine Noten mit eigenem Mischpult |
| `app/js/pult.js` | Dialoge für Bühne, Chor, Tonhöhe, Tempo und Spieltechnik, der gezeichnete Dirigent |
| `app/js/mp3.js`, `app/js/mp3werk.js`, `app/js/mp3tab.js` | eigener MP3-Kodierer, Tabellen erzeugt mit `tools/mp3tafeln.py` |
| `app/js/musicxml.js` | MusicXML-Export |
| `app/js/midi.js` | MIDI-Export |
| `app/js/keys.js`, `app/js/spiel.js` | virtuelle Klaviatur, Notenwerte aus der Spielweise |
| `app/js/laute.js` | Liedtext in Laute umwandeln (deutsche Ausspracheregeln, Ausnahmen in `WORDS`) |
| `app/js/chor.js`, `app/js/chorwerk.js`, `app/js/singen.js` | der Chor: Phrasen bilden, im Hintergrund berechnen, jede Person einzeln singen lassen |
| `app/js/store.js` | Lieder und Sicherungskopien in IndexedDB, letzter Stand sofort in Local Storage |
| `app/sw.js` | Offline-Betrieb, enthält die Liste aller Dateien |
| `tests/` | `app.mjs` ohne Browser, `browser/` mit echtem Browser, `daten/` ein Lied aus Version 1 samt seinen Tönen |
| `tools/training/` | Handschrifterkennung neu trainieren |
| `tools/noten/` | Notenlesen vom Foto neu trainieren |
| `tools/stimme.py` | Laute für den Gesang (`app/klang/stimme.bin`) neu erzeugen |
| `tools/sprecher.py` | Laute der klaren Einzelstimmen (`app/klang/sprecher.bin`) neu erzeugen |
| `tools/saenger.py` | Sängerinnen und Sänger des Chors (`app/klang/saenger-*.bin`) neu erzeugen |
| `tools/instrumente.py` | Instrumente (`app/klang/*.kna`) neu erzeugen |

Die Lieder liegen nur im Browser und hängen an der Webadresse. Wechselt die Adresse, müssen alle vorher
„Alle Lieder sichern“ benutzen und die Datei an der neuen Adresse öffnen.

## Handschrifterkennung neu trainieren

Nur nötig, wenn die App neue Zeichen lernen soll. Braucht Python mit PyTorch und NumPy, dauert etwa fünf Minuten:

```sh
git clone https://github.com/apacha/Homus /tmp/homus
node tools/training/daten.mjs /tmp/homus/HOMUS   # Bilder erzeugen (rund 160 MB in tools/training/daten/)
python3 tools/training/training.py               # überschreibt app/js/net.js
node tools/training/auswerten.mjs                # Trefferquote je Zeichen
```

Das zweite Netz für die Lautstärken lernt aus freien Handschrift-Schriften von Google Fonts (Ordner als Argument,
`schrift.py` braucht zusätzlich Pillow und scikit-image):

```sh
python3 tools/training/schrift.py /pfad/zu/google-fonts   # Schriften in Striche umwandeln
node tools/training/zeichen.mjs                           # Bilder erzeugen
python3 tools/training/training.py zeichen                # überschreibt app/js/net2.js
```

Trefferquote mit Schreibern, die das Netz nicht kennt: halbe Note 100 %, ganze 98 %, Viertel 96 %, Achtel 92 %,
Sechzehntel 89 %, Kreuz und Auflösungszeichen 98 %, B 89 %, Pausen 88 bis 100 %. Lautstärken unter den Linien 96 %,
gemessen mit unbekannten Handschrift-Schriften, nicht mit echten Stiftproben. Gabeln, Bögen, Akzent, Fermate und
Wiederholung sind nur mit künstlich verwackelten Zeichnungen geprüft.

## Lizenz und Quellen

Der Programmcode steht unter der GPL 3 (siehe [LICENSE](LICENSE)). Für die mitgelieferten Inhalte gelten eigene Lizenzen:

- **Karls Lied „Der Ausstieg“** (`app/js/lied-ausstieg.js`): Das Lied ist von Karl Warnecke und nicht Teil der GPL.
  Kopieren und Veröffentlichen nur mit Erlaubnis. In der App darf es jeder anhören und für sich ausprobieren.
- Notenzeichen: Bravura, Steinberg Media Technologies, SIL Open Font License 1.1
- Schriften: Hanken Grotesk und Old Standard, SIL Open Font License 1.1 (Texte in `app/fonts/`)
- Klavier: Salamander Grand Piano, Alexander Holm, CC BY 3.0 (gekürzt und als MP3 gespeichert)
- Orchester: VSCO 2 Community Edition und Versilian Community Sample Library, Versilian Studios, CC0
- Schlagzeug: Virtuosity Drums, Versilian Studios und Karoryfer Samples, CC0; Gitarre: Spanish Classical Guitar, Freepats, CC0;
  Bass: Black And Blue Basses, Karoryfer Samples, CC0
- Chorstimmen: VocalSet (J. Wilkins, P. Seetharaman, A. Wahl, B. Pardo, 2018, https://zenodo.org/records/1193957), CC BY 4.0,
  geschnitten, auf eine Tonhöhe gezogen und als MP3 gespeichert
- Klare Einzelstimmen, Mitlaute und Übergänge beim Singen: Laute aus dem Piper-Modell `de_DE-thorsten-medium` der freien Stimme „Thorsten“ (Thorsten Müller, Dominik Kreutz), CC0
- Handschrifterkennung: selbst trainiert mit dem Datensatz HOMUS (J. Calvo-Zaragoza, J. Oncina, 2014) und, für die
  Lautstärken, mit Handschrift-Schriften von Google Fonts (SIL Open Font License und Apache-Lizenz).
  Im Projekt liegen nur die Gewichte der Netze, nicht die Zeichnungen und Schriften.

## Notenlesen vom Foto neu trainieren

Das Netz lernt aus selbst erfundenen Notenblättern, die Verovio in zwölf freien Notenschriften setzt und die dann schief,
schattig und unscharf gemacht werden. Braucht Python mit PyTorch, Verovio, CairoSVG, OpenCV und fonttools. Die Notenschriften
(alle unter der SIL Open Font License) kommen als Unterordner nach `tools/noten/fonts/`. Mit vier Kernen dauert es rund zwei Stunden:

```sh
cd tools/noten && mkdir -p daten fotos
for s in 1 2 3 4; do python bau.py $s 1200 & done; wait   # Notenzeilen erzeugen (rund 2 GB in daten/)
python lern.py netz 55 1 3 0.004                          # 55 Minuten lernen → netz.pt
python raus.py netz.pt ../../app/js/blattgewichte.js      # Gewichte für die App
```
