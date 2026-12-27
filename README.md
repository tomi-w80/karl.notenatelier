# Karls Notenatelier

Eigene Musik schreiben, direkt im Browser: Noten mit Stift oder Finger zeichnen, anhören, speichern und als
Notenblatt drucken. Ohne Anmeldung, auch offline, am besten auf einem Tablet.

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
| `app/js/model.js` | Lied als JSON: Takte, Stimmen, Abschnitte, Taktart, Tonart |
| `app/js/layout.js` | Notensatz, erzeugt Zeichenbefehle für Bildschirm (`svg.js`) und PDF (`pdf.js`) |
| `app/js/ink.js`, `app/js/net.js` | kleines neuronales Netz für einzelne Zeichen (läuft auf dem Gerät) |
| `app/js/recognize.js` | teilt Striche in Zeichen auf, findet Notenkopf, Hals, Balken und Akkorde |
| `app/js/audio.js` | Instrumente aus `app/klang/`, Mischer, WAV-Export |
| `app/js/midi.js` | MIDI-Export |
| `app/js/keys.js` | virtuelle Klaviatur |
| `app/js/store.js` | Lieder und Sicherungskopien in IndexedDB, letzter Stand sofort in Local Storage |
| `app/sw.js` | Offline-Betrieb, enthält die Liste aller Dateien |
| `tests/` | `app.mjs` ohne Browser, `browser/` mit echtem Browser |
| `tools/training/` | Handschrifterkennung neu trainieren |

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

Trefferquote mit Schreibern, die das Netz nicht kennt: halbe Note 100 %, ganze 98 %, Viertel 96 %, Achtel 93 %,
Sechzehntel 89 %, Kreuz und Auflösungszeichen 98 %, B 89 %, Pausen 88 bis 100 %.

## Lizenz und Quellen

Der Programmcode steht unter der GPL 3 (siehe [LICENSE](LICENSE)). Für die mitgelieferten Inhalte gelten eigene Lizenzen:

- Notenzeichen: Bravura, Steinberg Media Technologies, SIL Open Font License 1.1
- Schriften: Hanken Grotesk und Old Standard, SIL Open Font License 1.1 (Texte in `app/fonts/`)
- Klavier: Salamander Grand Piano, Alexander Holm, CC BY 3.0 (gekürzt und als MP3 gespeichert)
- Weitere Instrumente: FluidR3 GM, Frank Wen, CC BY 3.0 in der Fassung von midi-js-soundfonts (gekürzt)
- Handschrifterkennung: selbst trainiert mit dem Datensatz HOMUS (J. Calvo-Zaragoza, J. Oncina, 2014).
  Im Projekt liegen nur die Gewichte des Netzes, nicht die Zeichnungen.
