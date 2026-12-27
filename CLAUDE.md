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
- `app/js/net.js` ist erzeugt. Nicht von Hand ändern, siehe „neu trainieren“ in der README.

## Prüfen

- Immer `npm test`. Bei Änderungen an Oberfläche, Handschrift, Klang oder Speicher auch `npm run test:browser`.
- Ein Push auf `main` veröffentlicht das Docker-Image, und der Server holt es von selbst.
