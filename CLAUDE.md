# Karls Notenatelier

Web-App zum Komponieren. Karl spricht Deutsch: Antworten, Oberfläche, Kommentare und Commits auf Deutsch, einfach formuliert.
Aufbau, Befehle und Quellen stehen in `README.md`, der Server in `deploy/README.md`.

## Regeln

- Reine ES-Module ohne Pakete. Keine Inline-Skripte und keine `style`-Attribute, sonst sperrt sie die Sicherheitsregel (CSP)
  aus `deploy/nginx.conf`.
- Keine Cookies, kein Tracking, keine fremden Server, Schriften oder Skripte. Alles bleibt auf dem Gerät.
- Neue Dateien in `app/` auch in `app/sw.js` eintragen. Die Version setzt `build.mjs` selbst.
- Pfade in der App immer relativ: Sie läuft unter `/` und unter `/notenatelier/`.
- Gespeicherte Lieder und Projektdateien von früher müssen sich weiter öffnen lassen (`validate` in `app/js/model.js`).
- Nach jeder Änderung am Lied `tidy` aufrufen (macht `edit` in `app/js/app.js` schon): räumt halbe Bögen und Gabeln auf.
- `app/js/net.js` und `app/js/net2.js` sind erzeugt. Nicht von Hand ändern, siehe „neu trainieren“ in der README.
- `app/js/blattgewichte.js` (Noten fotografieren) ist erzeugt, mit `tools/noten/`. Wer am Lesen etwas ändert (`zeilen.js`, `blatt.js`, `lesen.js`), prüft mit `tests/browser/version8.mjs`: Beide Notenblätter dort müssen fehlerfrei bleiben.
- Klänge sind erzeugt: `app/klang/stimme.bin` (Laute) mit `tools/stimme.py`, `sprecher.bin` (klare Einzelstimmen) mit `tools/sprecher.py`, `saenger-*.bin` (Chorstimmen) mit `tools/saenger.py`, `*.kna` (Instrumente) mit `tools/instrumente.py`. Neues Format: Dateiname ändern, denn Klänge bleiben beim Update im Speicher.

## Pull Requests mergen

Claude darf Pull Requests in diesem Repo selbst nach `main` mergen (ausdrücklich erlaubt am 27.12.2026),
damit sich dafür niemand bei GitHub einloggen muss:

- Merge nur, wenn alle Prüfungen auf dem aktuellen Stand des PR grün sind (`test` und `image`)
  und es keinen Merge-Konflikt gibt.
- Ist eine Prüfung rot: nicht mergen, Fehler beheben oder Bescheid sagen.
- Merge-Methode: normaler Merge-Commit. Nicht direkt auf `main` pushen.

## Prüfen

- Immer `npm test`. Bei Änderungen an Oberfläche, Handschrift, Klang oder Speicher auch `npm run test:browser`.
- Jeder Merge nach `main` veröffentlicht das Docker-Image, und der Server holt es von selbst.
