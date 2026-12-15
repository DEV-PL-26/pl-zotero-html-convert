# Änderungen

Alle nennenswerten Änderungen an PL Zotero HTML Convert. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/).

## [1.0.0] - 2026-12-15

Erste öffentliche Version.

### Funktionen
- HTML-Snapshots der markierten Einträge nach PDF und/oder Markdown konvertieren (Rechtsklick > PL HTML-Snapshot konvertieren)
- PDF im Original-Web-Layout über den in Zotero eingebauten Druck (Gecko), ohne Zusatzsoftware
- Alternative PDF-Wege - Pandoc + Typst (sauber gesetzter Lesetext) und Headless Chrome, Edge oder Brave
- Markdown über Pandoc mit YAML-Frontmatter (Titel, Quell-URL, Abrufdatum, Zotero-Link) und extrahierten Bildern
- Automatischer Download von Pandoc und Typst von den offiziellen GitHub-Releases, passend zu Betriebssystem und Prozessor
- Ergebnis als Anhang am Eintrag und/oder in einem Exportordner, Anhang-Titel mit Headline (Vorlage `{title} ({type})`)
- Einstellungsseite in Zotero
- Fehler-Dialog mit allen Gründen am Ende einer Konvertierung
- Automatische Updates über GitHub Releases
- Unterstützt macOS (getestet), Windows 10/11 und Linux (noch ungetestet)

### Druck-Korrektur für Webseiten
- Seiten mit `body { display:flex; height:100vh }` werden nicht mehr als nur eine Seite gedruckt
- Seiten, die sich per CSS-Animation einblenden (zum Beispiel JAMA), werden nicht mehr leer gedruckt
- Fest positionierte Kopfleisten erscheinen nicht mehr auf jeder Druckseite
