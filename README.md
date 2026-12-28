# Karls Notenatelier

Eigene Musik schreiben, direkt im Browser: Noten mit Stift oder Finger zeichnen, anhören, speichern und als
Notenblatt drucken. Ohne Anmeldung, auch offline, am besten auf einem Tablet. 28 Instrumente vom Klavier bis zum
ganzen Orchester mit Chor, dazu Lautstärken, Bögen, Wiederholungen, Liedtext, Mischpult und Dirigentenmodus.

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
| `app/js/audio.js` | Instrumente aus `app/klang/`, Mischer, WAV-Export |
| `app/js/midi.js` | MIDI-Export |
| `app/js/keys.js`, `app/js/spiel.js` | virtuelle Klaviatur, Notenwerte aus der Spielweise |
| `app/js/laute.js` | Liedtext in Laute umwandeln (deutsche Ausspracheregeln, Ausnahmen in `WORDS`) |
| `app/js/chor.js`, `app/js/chorwerk.js`, `app/js/singen.js` | Chor singt den Text: Phrasen bilden, im Hintergrund berechnen, Stimme erzeugen |
| `app/js/store.js` | Lieder und Sicherungskopien in IndexedDB, letzter Stand sofort in Local Storage |
| `app/sw.js` | Offline-Betrieb, enthält die Liste aller Dateien |
| `tests/` | `app.mjs` ohne Browser, `browser/` mit echtem Browser, `daten/` ein Lied aus Version 1 samt seinen Tönen |
| `tools/training/` | Handschrifterkennung neu trainieren |
| `tools/stimme.py` | Laute für den Gesang (`app/klang/stimme.bin`) neu erzeugen |
| `tools/chorklang.py` | Stimmklang des Chors (`app/klang/chorklang.bin`) neu erzeugen |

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

- Notenzeichen: Bravura, Steinberg Media Technologies, SIL Open Font License 1.1
- Schriften: Hanken Grotesk und Old Standard, SIL Open Font License 1.1 (Texte in `app/fonts/`)
- Klavier: Salamander Grand Piano, Alexander Holm, CC BY 3.0 (gekürzt und als MP3 gespeichert)
- Weitere Instrumente: FluidR3 GM, Frank Wen, CC BY 3.0 in der Fassung von midi-js-soundfonts (gekürzt)
- Chorklang beim Singen: Aufnahmen „Ahh Choir“ aus FluidR3 GM, Frank Wen, MIT-Lizenz (Klangfarbe herausgerechnet)
- Singstimme: Laute aus dem Piper-Modell `de_DE-thorsten-medium` der freien Stimme „Thorsten“ (Thorsten Müller, Dominik Kreutz), CC0
- Handschrifterkennung: selbst trainiert mit dem Datensatz HOMUS (J. Calvo-Zaragoza, J. Oncina, 2014) und, für die
  Lautstärken, mit Handschrift-Schriften von Google Fonts (SIL Open Font License und Apache-Lizenz).
  Im Projekt liegen nur die Gewichte der Netze, nicht die Zeichnungen und Schriften.
