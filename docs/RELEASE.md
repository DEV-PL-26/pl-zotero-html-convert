# Veröffentlichen - Schritt für Schritt

## Einmalig vor dem ersten Release

1. **Repository anlegen** - auf GitHub ein neues, öffentliches Repository anlegen, zum Beispiel `pl-zotero-html-convert`. Kein README, keine Lizenz und kein .gitignore von GitHub anlegen lassen, das bringt dieses Paket alles mit.
2. **scripts/.env anpassen** - alle mit `ANPASSEN` markierten Werte
   - `PLUGIN_ID` - dauerhafte ID im E-Mail-Format, zum Beispiel `pl-zotero-html-convert@dev-pl-26.github.io`. Sie muss keine echte E-Mail-Adresse sein, darf sich aber nach dem ersten Release nie mehr ändern.
   - `PLUGIN_AUTHOR` - Name, wie er in Zotero erscheinen soll
   - `GITHUB_USER` und `GITHUB_REPO` - müssen genau zum Repository passen, sonst finden die automatischen Updates nichts
3. **Copyright-Zeile** - in `README.md`, `README.en.md` und den Kopfzeilen der Dateien in `src/` den Namen bei Bedarf anpassen (`Copyright (C) 2026 Paul`)
4. **Lokal testen**

   ```sh
   ./scripts/build_xpi.sh --strict
   ```

   Die Datei `dist/pl-zotero-html-convert-<version>.xpi` in Zotero installieren und ausprobieren.
5. **Hochladen**

   ```sh
   git init
   git add .
   git commit -m "PL Zotero HTML Convert 1.0.0"
   git branch -M main
   git remote add origin https://github.com/<GITHUB_USER>/<GITHUB_REPO>.git
   git push -u origin main
   ```

## Jedes Release

1. `PLUGIN_VERSION` in `scripts/.env` erhöhen (zum Beispiel `1.0.1`)
2. `CHANGELOG.md` ergänzen
3. Commit, Tag und Push

   ```sh
   git commit -am "Release 1.0.1"
   git tag v1.0.1
   git push && git push --tags
   ```

4. Die GitHub Action (`.github/workflows/release.yml`) baut das XPI und die `updates.json` und hängt beides an ein neues Release. Den Fortschritt zeigt der Reiter **Actions** im Repository.

Der Tag muss genau `v` plus `PLUGIN_VERSION` sein, sonst bricht die Action ab. Sie bricht ebenfalls ab, solange in `scripts/.env` noch Beispielwerte stehen.

## Wie die automatischen Updates funktionieren

- `src/manifest.json` enthält als `update_url` die Adresse  
  `https://github.com/<GITHUB_USER>/<GITHUB_REPO>/releases/latest/download/updates.json`
- GitHub leitet `releases/latest/download/...` immer auf das neueste Release um
- Zotero fragt diese Datei regelmäßig ab, vergleicht die Version und installiert neuere Versionen selbstständig
- Die `updates.json` enthält zusätzlich eine SHA-256-Prüfsumme des XPI

## Ohne GitHub Action

Wer lieber von Hand veröffentlicht

1. `./scripts/build_xpi.sh --strict`
2. Auf GitHub unter **Releases > Draft a new release** einen Tag `v<PLUGIN_VERSION>` anlegen
3. `dist/pl-zotero-html-convert-<version>.xpi` und `dist/updates.json` als Dateien anhängen und veröffentlichen

## Neue Zotero-Version

Läuft das Plugin unverändert in einer neuen Zotero-Hauptversion, genügt es, `ZOTERO_MAX_VERSION` in `scripts/.env` zu erhöhen und ein neues Release zu veröffentlichen.
