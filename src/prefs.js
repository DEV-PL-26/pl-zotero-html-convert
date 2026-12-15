// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Paul - siehe LICENSE
// ==============================================================================
// ZWECK: Standardwerte (Konfiguration) des Zotero-Plugins "PL Zotero HTML Convert".
//        Ersetzt die sonst übliche .env-Datei. Zotero lädt diese Datei beim
//        Start automatisch als Default-Prefs. Änderungen macht man in
//        Zotero > Einstellungen > PL Zotero HTML Convert (oder im Config Editor).
// AUFRUF: Wird von Zotero automatisch geladen.
// OPTIONEN: siehe die einzelnen pref()-Zeilen unten
// Abhängigkeiten: Zotero 8 oder neuer
// Version: 2026-12-15-2235 / 1.0.0
// ==============================================================================

// Wohin das Ergebnis geht: "attach" = als Anhang am Eintrag, "folder" = in Exportordner, "both" = beides
pref("extensions.pl-zotero-html-convert.outputMode", "attach");

// Exportordner (nur bei "folder" oder "both"). Leer = ~/Documents/PL-Zotero-HTML-Export
pref("extensions.pl-zotero-html-convert.exportDir", "");

// PDF-Engine: "gecko" = Zotero-eigener Druck nach PDF (Layout wie Webseite, keine Zusatzsoftware),
//             "typst" = Pandoc + Typst (sauberer Textsatz, Typst wird automatisch geladen),
//             "chrome" = Headless Chrome/Edge/Brave, falls installiert,
//             "auto" = Gecko, dann Typst, dann Chrome
pref("extensions.pl-zotero-html-convert.pdfEngine", "auto");

// Titel des neuen Anhangs. Platzhalter {title} = Headline, {type} = PDF / Markdown
pref("extensions.pl-zotero-html-convert.attachmentTitle", "{title} ({type})");

// Schriftgröße für Typst-PDFs
pref("extensions.pl-zotero-html-convert.typstFontSize", "11pt");

// Pfad zu Typst. Leer = automatisch suchen (Homebrew, /usr/local) oder herunterladen
pref("extensions.pl-zotero-html-convert.typstPath", "");

// Download-Quelle für Typst (GitHub API, neuestes Release)
pref("extensions.pl-zotero-html-convert.typstReleaseApi", "https://api.github.com/repos/typst/typst/releases/latest");

// Papierformat PDF: "a4" oder "letter"
pref("extensions.pl-zotero-html-convert.paperSize", "a4");

// Hintergrundfarben und -bilder mitdrucken
pref("extensions.pl-zotero-html-convert.printBackgrounds", true);

// Pandoc-Zielformat für Markdown (gfm-raw_html = GitHub-Markdown ohne HTML-Reste)
pref("extensions.pl-zotero-html-convert.markdownFormat", "gfm-raw_html");

// Bilder bei Markdown: "extract" = in Unterordner <name>_media, "embed" = als data-URI im Text belassen
pref("extensions.pl-zotero-html-convert.markdownImages", "extract");

// YAML-Frontmatter (Titel, URL, Zotero-Key, Datum) vor den Markdown-Text setzen
pref("extensions.pl-zotero-html-convert.markdownFrontmatter", true);

// Pfad zu Pandoc. Leer = automatisch suchen (Homebrew, /usr/local) oder herunterladen
pref("extensions.pl-zotero-html-convert.pandocPath", "");

// Download-Quelle für Pandoc (GitHub API, neuestes Release)
pref("extensions.pl-zotero-html-convert.pandocReleaseApi", "https://api.github.com/repos/jgm/pandoc/releases/latest");

// Bereits vorhandene Ergebnis-Anhänge gleichen Namens überspringen
pref("extensions.pl-zotero-html-convert.skipExisting", true);

// Wartezeit in Millisekunden nach dem Laden der Seite vor dem PDF-Druck (Fonts, Layout)
pref("extensions.pl-zotero-html-convert.renderDelay", 800);

// Maximale Ladezeit einer Seite in Millisekunden
pref("extensions.pl-zotero-html-convert.loadTimeout", 30000);
