# Notenatelier auf dem eigenen Server (Docker)

```
Änderung auf main ──► GitHub Actions: Tests + Image bauen ──► ghcr.io/tomi-w80/karl.notenatelier:latest
                                                                  │
Server: der vorhandene Watchtower prüft alle 5 Minuten ◄──────────┘ und startet den Container neu
Internet ──► nginx-Proxy (HTTPS) ──► 192.168.0.13:8092 ──► Container notenatelier (8080)
```

## Einmalige Einrichtung

### 1. Image freigeben
Nach dem ersten Bau auf GitHub unter *Packages → karl.notenatelier → Package settings → Change visibility*
auf **Public** stellen. Sonst braucht der Server `docker login ghcr.io`.

### 2. Container starten

```sh
mkdir -p /root/docker/notenatelier && cd /root/docker/notenatelier
curl -fsSL -o docker-compose.yml https://raw.githubusercontent.com/tomi-w80/karl.notenatelier/main/deploy/docker-compose.yml
docker compose up -d
curl -s http://192.168.0.13:8092/healthz   # ok
```

Port 8092 liegt neben Lebenssimulator (8088), Homepage (8089), Wichteljagd (8090) und QuizArena (8091).
Ist er belegt oder hat der Server eine andere Adresse, in eine `.env` daneben schreiben:
`APP_PORT=8093` oder `APP_BIND=127.0.0.1`.

Die Compose-Datei bringt absichtlich keinen eigenen Watchtower mit. Der Watchtower einer anderen App auf dem Server
aktualisiert alle Container mit dem Label `com.centurylinklabs.watchtower.enable=true`, auch diesen.

### 3. Adresse einrichten

**Empfohlen: Adresse behalten.** Die Lieder hängen im Browser an der Webadresse. Bleibt es bei
`https://apps.karl-warnecke.de/notenatelier/`, sind alle Lieder und installierten Apps weiter da. Dazu im nginx-Proxy
in den `server`-Block (443) von `apps.karl-warnecke.de` vor `location /` einfügen:

```nginx
    location /notenatelier/ {
        proxy_pass http://192.168.0.13:8092;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
```

Danach `nginx -t && systemctl reload nginx`. Im Nginx Proxy Manager: beim Proxy Host unter *Custom locations*
den Ort `/notenatelier/` mit Ziel `192.168.0.13`, Port `8092` anlegen.

**Oder eine eigene Adresse**, z. B. `notenatelier.karl-warnecke.de`: DNS-Eintrag, Zertifikat und Proxy wie bei der
Wichteljagd einrichten, Ziel `http://192.168.0.13:8092`. HTTPS ist Pflicht, sonst gibt es keinen Offline-Betrieb.
Vorher muss jeder an der alten Adresse „Alle Lieder sichern“ antippen und die Datei an der neuen Adresse öffnen.

## Updates

Nichts zu tun. Sofort aktualisieren: `docker compose pull && docker compose up -d`.
Ältere Version festhalten: in der Compose-Datei statt `:latest` den Tag `:sha-<commit>` eintragen.
