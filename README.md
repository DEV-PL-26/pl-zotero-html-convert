# PL Zotero HTML Convert

**Deutsch** | [English](README.en.md)

Zotero-Plugin, das gespeicherte HTML-Snapshots der **markierten** Einträge nach **PDF** oder **Markdown** konvertiert. Kostenlos und quelloffen unter der GPL-3.0.

- **PDF im Original-Web-Layout** - über den in Zotero eingebauten Druck (Gecko). Keine Zusatzsoftware nötig.
- **Markdown** - über [Pandoc](https://pandoc.org), mit YAML-Frontmatter (Titel, Quell-URL, Abrufdatum, Zotero-Link) und extrahierten Bildern. Ideal für Obsidian und andere Second-Brain-Systeme.
- **Benötigte Werkzeuge lädt das Plugin selbst** - Pandoc und Typst werden bei Bedarf automatisch von ihren offiziellen GitHub-Releases geladen.

## Installation

1. Die neueste `pl-zotero-html-convert-x.y.z.xpi` unter [Releases](../../releases/latest) herunterladen
2. In Zotero - **Werkzeuge > Plugins > Zahnrad-Symbol > Install Plugin From File...**
3. Die XPI-Datei auswählen

Updates kommen danach automatisch über Zotero.

## Bedienung

1. Einen oder mehrere Einträge markieren
   - Haupteintrag markiert - alle HTML-Snapshots dieses Eintrags werden konvertiert
   - Einzelner Anhang markiert - genau dieser wird konvertiert
2. Rechtsklick > **PL HTML-Snapshot konvertieren** > **Nach PDF**, **Nach Markdown** oder **Nach PDF und Markdown**

Das Ergebnis erscheint als neuer Anhang am Eintrag, zum Beispiel „What AI can teach us … (PDF)“. Auf Wunsch landet es zusätzlich oder stattdessen in einem Exportordner.

Treten Fehler auf, zeigt ein Dialog am Ende alle Gründe an.

## PDF-Wege

| Weg | Ergebnis | Zusatzsoftware |
|---|---|---|
| Zotero-Druck (Gecko) | Layout wie die Webseite, mit Bildern und Seitenzahlen | keine |
| Pandoc + Typst | Sauber gesetzter Lesetext, Web-Layout geht verloren | wird automatisch geladen |
| Headless Chrome, Edge, Brave | Layout wie die Webseite | nur falls bereits installiert |

Bei „Automatisch“ probiert das Plugin die Wege in dieser Reihenfolge durch.

Webseiten sind nicht für den Druck gebaut. Das Plugin druckt deshalb eine Kopie des Snapshots mit einer kleinen Druck-Korrektur. Der Original-Snapshot bleibt unverändert. Die Korrektur behebt drei typische Fehler:

- Nur eine Seite gedruckt, weil `body` mit `display:flex` und `height:100vh` gestaltet ist
- Leere Seiten, weil sich die Seite per CSS-Animation von unsichtbar einblendet (zum Beispiel JAMA)
- Fest positionierte Kopfleisten, die sonst auf jeder Druckseite wiederkehren

## Einstellungen

Zotero > Einstellungen > **PL Zotero HTML Convert**

| Einstellung | Standard | Bedeutung |
|---|---|---|
| Ziel | Als Anhang | Anhang am Eintrag, Exportordner oder beides |
| Exportordner | `~/Documents/PL-Zotero-HTML-Export` | Nur bei Ziel „Ordner“ oder „Beides“ |
| Anhang-Titel | `{title} ({type})` | `{title}` = Headline, `{type}` = PDF oder Markdown |
| Vorhandene überspringen | an | Kein doppeltes Erzeugen |
| PDF-Engine | Automatisch | Zotero, Pandoc + Typst, Chrome |
| Papier | A4 | A4 oder US Letter |
| Hintergründe drucken | an | Farben und Hintergrundbilder |
| Pandoc-Format | `gfm-raw_html` | Jedes Pandoc-Markdown-Format, zum Beispiel `markdown` |
| Bilder | Extrahieren | In Unterordner `<name>_media` oder als data-URI eingebettet |
| YAML-Frontmatter | an | Metadaten oben im Markdown |
| Pandoc-Pfad, Typst-Pfad | leer | Leer = automatisch suchen oder laden |

Pandoc und Typst lassen sich in den Einstellungen per Knopf neu laden oder aktualisieren.

## Plattformen

| System | Status |
|---|---|
| macOS (Apple Silicon und Intel) | Getestet mit Zotero 10.0.10 auf macOS 26 |
| Windows 10 und 11 | Unterstützt, noch nicht getestet - Rückmeldungen willkommen |
| Linux | Unterstützt, noch nicht getestet - Rückmeldungen willkommen |

Voraussetzung ist Zotero 8 oder neuer. Unter Linux braucht das Entpacken von Typst ein `tar` mit xz-Unterstützung (bei fast allen Distributionen vorhanden).

## Wo die Werkzeuge landen

Automatisch geladene Werkzeuge liegen im Zotero-Datenordner unter `pl-zotero-html-convert-tools/`. Wer sie loswerden will, löscht einfach diesen Ordner.

## Fehlersuche

Hilfe > Fehlerbericht / Debug-Ausgabe aktivieren. Alle Meldungen des Plugins beginnen mit `PL Zotero HTML Convert:`. Fehler bitte als [Issue](../../issues) melden, mit Zotero-Version, Betriebssystem und dem Text aus dem Fehlerdialog.

## Selbst bauen

```sh
./scripts/build_xpi.sh
```

Das Skript liest alle Projektangaben aus `scripts/.env`, setzt sie in `src/manifest.json` ein und erzeugt `dist/pl-zotero-html-convert-<version>.xpi` sowie `dist/updates.json`. Wie ein Release veröffentlicht wird, steht in [docs/RELEASE.md](docs/RELEASE.md).

## Projektstruktur

```
src/                      Quellcode des Plugins (Inhalt des XPI)
  manifest.json           Vorlage mit Platzhaltern (__PLUGIN_ID__ usw.)
  bootstrap.js            Start, Kontextmenü, Einstellungsseite
  content/
    pl_zotero_html_convert.js  Konvertierung, Druck, Werkzeug-Download
  prefs.js                Standardwerte der Einstellungen
  prefs.xhtml             Einstellungsseite
  locale/                 Menütexte (de, en-US)
scripts/
  build_xpi.sh            Baut XPI und updates.json
  .env                    Projektangaben (keine Geheimnisse)
.github/workflows/
  release.yml             Baut und veröffentlicht bei jedem Tag vX.Y.Z
docs/RELEASE.md           Anleitung zum Veröffentlichen
```

## Hinweis zur KI-Nutzung und Entwicklung

**Prompt-Driven Development (PDD)** - Die Entwicklung wird durch die detaillierten Anweisungen des Autors gesteuert, während die KI die reine Tipp- und Übersetzungsarbeit übernimmt. Dieses Projekt wurde von einem Menschen konzipiert, geplant und getestet.

- **Idee und Konzept** - Die zugrunde liegende Idee sowie die fachlichen Anforderungen stammen vollständig vom Autor.
- **Implementierung (Code-Generator / Execution Engine)** - Zur Beschleunigung der Code-Erstellung wurde Künstliche Intelligenz (KI) als unterstützendes Werkzeug eingesetzt.
- **Dokumentation** - Inhalte und Anweisungen für die Texte stammen vom Autor, die KI hat sie ausformuliert. Die finale redaktionelle Kontrolle lag vollständig beim Autor.
- **Qualitätssicherung**
  - Der Code wurde durch KI geprüft.
  - Tests und Abnahmen erfolgten durch einen Menschen.

## Lizenz

Copyright (C) 2026 Paul

Dieses Programm ist freie Software. Sie können es unter den Bedingungen der **GNU General Public License Version 3** oder (nach Ihrer Wahl) jeder späteren Version weitergeben und verändern. Änderungen müssen unter derselben Lizenz wieder offengelegt werden. Den vollständigen Text enthält [LICENSE](LICENSE).

### Werkzeuge von Dritten

Das Plugin liefert keine fremde Software mit. Es lädt bei Bedarf herunter:

| Werkzeug | Lizenz | Quelle |
|---|---|---|
| Pandoc | GPL-2.0-or-later | https://github.com/jgm/pandoc |
| Typst | Apache-2.0 | https://github.com/typst/typst |

Dieses Plugin ist ein unabhängiges Projekt und steht in keiner offiziellen Verbindung zu Zotero oder dem Zotero-Team.
