/* global Zotero, Services, ChromeUtils, Cc, Ci */
// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Paul - siehe LICENSE
// ==============================================================================
// ZWECK: Kernlogik des Zotero-Plugins "PL Zotero HTML Convert".
//        Nimmt NUR die markierten Einträge, sucht deren gespeicherte
//        HTML-Snapshots (bei markiertem Haupteintrag dessen HTML-Anhänge, bei
//        markiertem Anhang genau diesen) und erzeugt daraus
//          - PDF  über den Zotero-eigenen Druck nach PDF (Gecko, Layout wie
//                 im Browser, keine Zusatzsoftware), über Pandoc + Typst
//                 (sauberer Satz des Inhalts, Typst wird automatisch geladen)
//                 oder optional Headless Chrome/Edge/Brave
//          - Markdown über Pandoc. Pandoc wird gesucht (eigener Pfad,
//                 Homebrew, /usr/local) und falls nicht vorhanden automatisch
//                 vom offiziellen GitHub-Release (jgm/pandoc) passend zur
//                 Architektur (arm64 / x86_64) heruntergeladen und entpackt.
//        Ergebnis landet als neuer Anhang am Eintrag und/oder im Exportordner.
// AUFRUF: Rechtsklick auf markierte Einträge > "HTML-Snapshot konvertieren"
//         > "Nach PDF" / "Nach Markdown" / "Nach PDF und Markdown"
//         Aus der Fehlerkonsole: Zotero.PLZoteroHTMLConvert.convertItems(items, "pdf"|"md"|"both")
// OPTIONEN: siehe prefs.js (Ausgabeziel, PDF-Engine, Papier, Markdown-Format,
//           Bilder extrahieren, Frontmatter, Pandoc-Pfad, Überspringen)
// Abhängigkeiten: Zotero 8+ auf macOS, Windows 10+ oder Linux.
//                 macOS - ditto, tar, xattr (Systembestandteil)
//                 Windows - tar.exe (Systembestandteil ab Windows 10)
//                 Linux - tar mit xz-Unterstützung
//                 Pandoc und Typst werden automatisch geladen, Chrome optional
// Version: 2026-12-15-2235 / 1.0.0
// ==============================================================================

var PLZoteroHTMLConvertCore = class PLZoteroHTMLConvertCore {
  constructor({ id, version, rootURI }) {
    this.id = id;
    this.version = version;
    this.rootURI = rootURI;
    this.prefPrefix = "extensions.pl-zotero-html-convert.";

    const { Subprocess } = ChromeUtils.importESModule("resource://gre/modules/Subprocess.sys.mjs");
    const { setTimeout, clearTimeout } = ChromeUtils.importESModule("resource://gre/modules/Timer.sys.mjs");
    this.Subprocess = Subprocess;
    this.setTimeout = setTimeout;
    this.clearTimeout = clearTimeout;
  }

  // ---------------------------------------------------------------- Helfer

  get IO() {
    return (typeof IOUtils !== "undefined") ? IOUtils : Zotero.getMainWindow().IOUtils;
  }

  get Path() {
    return (typeof PathUtils !== "undefined") ? PathUtils : Zotero.getMainWindow().PathUtils;
  }

  pref(key) {
    return Zotero.Prefs.get(this.prefPrefix + key, true);
  }

  setPref(key, value) {
    Zotero.Prefs.set(this.prefPrefix + key, value, true);
  }

  log(msg) {
    Zotero.debug("PL Zotero HTML Convert: " + msg);
  }

  delay(ms) {
    return new Promise(resolve => this.setTimeout(resolve, ms));
  }

  // Dateiname aus Titel, für Finder und Zotero gültig
  safeName(title) {
    let name = Zotero.File.getValidFileName(String(title || "Snapshot")).trim();
    if (name.length > 120) name = name.slice(0, 120).trim();
    return name || "Snapshot";
  }

  // Nur ASCII für den Medien-Unterordner (saubere Links im Markdown)
  asciiName(text) {
    const s = String(text)
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/ß/g, "ss")
      .replace(/[^A-Za-z0-9_-]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "");
    return (s || "snapshot").slice(0, 80);
  }

  async makeTempDir() {
    const dir = this.Path.join(
      this.Path.tempDir,
      "pl-zotero-html-convert-" + Date.now() + "-" + Math.floor(Math.random() * 1e6)
    );
    await this.IO.makeDirectory(dir, { createAncestors: true });
    return dir;
  }

  async exists(path) {
    try {
      return await this.IO.exists(path);
    }
    catch (e) {
      return false;
    }
  }

  // Externes Programm ausführen, stdout+stderr einsammeln
  async run(command, args, { workdir, timeout = 300000 } = {}) {
    const opts = { command, arguments: args, stderr: "stdout" };
    if (workdir) opts.workdir = workdir;
    const proc = await this.Subprocess.call(opts);
    let output = "";
    const reader = (async () => {
      let chunk;
      while ((chunk = await proc.stdout.readString())) output += chunk;
    })();
    let killed = false;
    const timer = this.setTimeout(() => {
      killed = true;
      try {
        proc.kill();
      }
      catch (e) {}
    }, timeout);
    const { exitCode } = await proc.wait();
    this.clearTimeout(timer);
    try {
      await reader;
    }
    catch (e) {}
    if (killed) throw new Error(`${command} nach ${timeout / 1000}s abgebrochen`);
    return { exitCode, output };
  }

  // ------------------------------------------------------------ Auswahl

  isHTMLAttachment(item) {
    if (!item || !item.isAttachment()) return false;
    if (item.attachmentLinkMode === Zotero.Attachments.LINK_MODE_LINKED_URL) return false;
    const ct = item.attachmentContentType || "";
    const fn = item.attachmentFilename || "";
    return ct === "text/html" || ct === "application/xhtml+xml" || /\.x?html?$/i.test(fn);
  }

  // Nur die markierten Einträge: Anhang = genau dieser, Haupteintrag = seine HTML-Anhänge
  collectHTMLAttachments(items) {
    const out = new Map();
    for (const item of items || []) {
      if (!item) continue;
      if (item.isAttachment()) {
        if (this.isHTMLAttachment(item)) out.set(item.id, item);
      }
      else if (item.isRegularItem()) {
        for (const attID of item.getAttachments()) {
          const att = Zotero.Items.get(attID);
          if (this.isHTMLAttachment(att)) out.set(att.id, att);
        }
      }
    }
    return [...out.values()];
  }

  // ------------------------------------------------------------ Hauptablauf

  async convertItems(items, mode) {
    const wantPDF = mode === "pdf" || mode === "both";
    const wantMD = mode === "md" || mode === "both";
    const attachments = this.collectHTMLAttachments(items);

    const pw = new Zotero.ProgressWindow({ closeOnClick: true });
    pw.changeHeadline("PL Zotero HTML Convert");
    pw.show();

    if (!attachments.length) {
      pw.addDescription("In der Auswahl wurde kein HTML-Snapshot gefunden.");
      pw.startCloseTimer(5000);
      return;
    }

    let pandoc = null;
    if (wantMD) {
      const prep = new pw.ItemProgress("attachmentSnapshot", "Pandoc prüfen ...");
      try {
        pandoc = await this.getPandoc((msg) => prep.setText(msg));
        prep.setText("Pandoc bereit");
        prep.setProgress(100);
      }
      catch (e) {
        Zotero.logError(e);
        prep.setError();
        prep.setText("Pandoc nicht verfügbar - " + e.message);
        if (!wantPDF) {
          pw.startCloseTimer(10000);
          return;
        }
      }
    }

    let ok = 0;
    let skipped = 0;
    let failed = 0;
    const errors = [];

    for (const att of attachments) {
      const parent = att.parentItem;
      const title = (parent && parent.getField("title")) || att.getField("title") || att.attachmentFilename;
      const line = new pw.ItemProgress("attachmentSnapshot", title);
      try {
        const htmlPath = await att.getFilePathAsync();
        if (!htmlPath) throw new Error("Snapshot-Datei fehlt auf der Festplatte");

        if (wantPDF) {
          line.setText(title + " - PDF ...");
          const r = await this.convertOne(att, htmlPath, title, "pdf");
          r === "skipped" ? skipped++ : ok++;
        }
        if (wantMD && pandoc) {
          line.setText(title + " - Markdown ...");
          const r = await this.convertOne(att, htmlPath, title, "md", pandoc);
          r === "skipped" ? skipped++ : ok++;
        }
        line.setText(title);
        line.setProgress(100);
      }
      catch (e) {
        failed++;
        errors.push(title + "\n   " + e.message);
        Zotero.logError(e);
        line.setError();
        line.setText(title + " - Fehler - " + e.message);
      }
    }

    pw.addDescription(`Fertig - ${ok} erstellt, ${skipped} übersprungen, ${failed} Fehler`);
    pw.startCloseTimer(failed ? 15000 : 6000);

    // Fehler gut sichtbar melden (das Fortschrittsfenster schließt sich)
    if (errors.length) {
      Services.prompt.alert(
        null,
        "PL Zotero HTML Convert - " + errors.length + " Fehler",
        errors.slice(0, 10).join("\n\n") + (errors.length > 10 ? "\n\n..." : "")
      );
    }
  }

  // Exportordner auflösen
  async getExportDir() {
    let dir = (this.pref("exportDir") || "").trim();
    if (!dir) {
      dir = this.Path.join(Services.dirsvc.get("Home", Ci.nsIFile).path, "Documents", "PL-Zotero-HTML-Export");
    }
    else if (dir.startsWith("~")) {
      dir = Services.dirsvc.get("Home", Ci.nsIFile).path + dir.slice(1);
    }
    await this.IO.makeDirectory(dir, { createAncestors: true });
    return dir;
  }

  // Anhang-Titel aus Vorlage, z. B. "{title} ({type})"
  resultTitle(kind, title) {
    const type = kind === "pdf" ? "PDF" : "Markdown";
    const tpl = this.pref("attachmentTitle") || "{title} ({type})";
    return tpl.replace(/\{title\}/g, String(title || "").trim()).replace(/\{type\}/g, type).trim();
  }

  hasExistingResult(att, kind, title) {
    const parent = att.parentItem;
    if (!parent) return false;
    const wanted = [this.resultTitle(kind, title)];
    return parent.getAttachments()
      .map(id => Zotero.Items.get(id))
      .some(a => a && wanted.includes(a.getField("title")));
  }

  // Eine Datei konvertieren und ausliefern. Rückgabe "done" oder "skipped"
  async convertOne(att, htmlPath, title, kind, pandoc) {
    const mode = this.pref("outputMode") || "attach";
    const toAttach = mode === "attach" || mode === "both";
    const toFolder = mode === "folder" || mode === "both";
    const skipExisting = this.pref("skipExisting");
    const ext = kind === "pdf" ? ".pdf" : ".md";

    const base = this.safeName(title);
    const mediaName = this.asciiName(base) + "_media";

    let doAttach = toAttach && !(skipExisting && this.hasExistingResult(att, kind, title));
    let doFolder = false;
    let exportDir = null;
    if (toFolder) {
      exportDir = await this.getExportDir();
      doFolder = !(skipExisting && await this.exists(this.Path.join(exportDir, base + ext)));
    }
    if (!doAttach && !doFolder) return "skipped";

    const tmp = await this.makeTempDir();
    try {
      const outPath = this.Path.join(tmp, base + ext);
      if (kind === "pdf") {
        await this.htmlToPDF(htmlPath, outPath);
      }
      else {
        await this.htmlToMarkdown(pandoc, htmlPath, tmp, base + ext, mediaName, att, title);
      }
      if (!await this.exists(outPath)) throw new Error("Ausgabedatei wurde nicht erzeugt");

      const mediaSrc = this.Path.join(tmp, mediaName);
      const hasMedia = kind === "md" && await this.exists(mediaSrc);

      if (doAttach) {
        const parent = att.parentItem;
        const newAtt = await Zotero.Attachments.importFromFile({
          file: outPath,
          parentItemID: parent ? parent.id : undefined,
          collections: parent ? undefined : att.getCollections(),
          title: this.resultTitle(kind, title),
          contentType: kind === "pdf" ? "application/pdf" : "text/markdown",
        });
        if (hasMedia) {
          const storageDir = this.Path.parent(newAtt.getFilePath());
          await this.IO.copy(mediaSrc, this.Path.join(storageDir, mediaName), { recursive: true });
        }
      }

      if (doFolder) {
        const dest = this.Path.join(exportDir, base + ext);
        await this.IO.copy(outPath, dest);
        if (hasMedia) {
          const mediaDest = this.Path.join(exportDir, mediaName);
          if (await this.exists(mediaDest)) await this.IO.remove(mediaDest, { recursive: true });
          await this.IO.copy(mediaSrc, mediaDest, { recursive: true });
        }
      }
      return "done";
    }
    finally {
      try {
        await this.IO.remove(tmp, { recursive: true, ignoreAbsent: true });
      }
      catch (e) {}
    }
  }

  // ------------------------------------------------------------------ PDF

  // Reihenfolge je nach Einstellung, bei "auto" Gecko > Typst > Chrome
  async htmlToPDF(htmlPath, outPath) {
    const engine = this.pref("pdfEngine") || "auto";
    const order = {
      gecko: ["gecko"],
      typst: ["typst"],
      chrome: ["chrome"],
      auto: ["gecko", "typst", "chrome"],
    }[engine] || ["gecko", "typst", "chrome"];

    const errors = [];
    for (const name of order) {
      try {
        await this.IO.remove(outPath, { ignoreAbsent: true });
        if (name === "gecko") await this.pdfViaGecko(htmlPath, outPath);
        else if (name === "typst") await this.pdfViaTypst(htmlPath, outPath);
        else await this.pdfViaChrome(htmlPath, outPath);

        const info = await this.IO.stat(outPath);
        if (!info.size) throw new Error("leeres PDF");
        this.log(`PDF via ${name} erstellt - ${outPath}`);
        return name;
      }
      catch (e) {
        this.log(`PDF via ${name} fehlgeschlagen - ${e}`);
        errors.push(`${name}: ${e.message}`);
      }
    }
    throw new Error("PDF nicht erstellt - " + errors.join(" | "));
  }

  // Promise mit Zeitlimit (verhindert stilles Hängen)
  withTimeout(promise, ms, what) {
    let timer;
    const t = new Promise((resolve, reject) => {
      timer = this.setTimeout(() => reject(new Error(what + " - Zeitlimit überschritten")), ms);
    });
    return Promise.race([promise, t]).finally(() => this.clearTimeout(timer));
  }

  async waitForLoad(browser, timeout) {
    const start = Date.now();
    await this.delay(150);
    while (Date.now() - start < timeout) {
      try {
        const doc = browser.contentDocument;
        if (doc && doc.readyState === "complete"
            && doc.location && doc.location.href !== "about:blank") {
          return;
        }
      }
      catch (e) {}
      await this.delay(200);
    }
    throw new Error("Seite lädt nicht (Timeout)");
  }

  // Druck-Korrektur, wird an eine Kopie des Snapshots angehängt.
  // Getestet an zwei echten Snapshots in Zotero 10.0.10:
  //  1. BUas - body mit "display:flex; height:100vh; overflow-x:hidden"
  //     druckte nur 1 Seite. Mit Korrektur 7 Seiten.
  //  2. JAMA - body wird per CSS-Animation von opacity 0 eingeblendet. Im
  //     unsichtbaren Browser läuft die Animation nie ab, die Seite blieb
  //     durchsichtig (21 leere Seiten mit Kopfleiste). "!important" schlägt
  //     jede Animation. Mit Korrektur vollständiger Artikel.
  //  3. Fest positionierte Kopfleisten (position fixed) wiederholt Gecko auf
  //     jeder Druckseite. Das Skript macht sie absolute (nur oben auf Seite 1),
  //     sticky wird relative. Läuft nur, wenn der Snapshot Inline-Skripte
  //     erlaubt (SingleFile tut das), sonst bleibt der Rest der Korrektur wirksam.
  printFixCSS() {
    const css = "html,body{display:block!important;position:static!important;height:auto!important;"
      + "min-height:0!important;max-height:none!important;overflow:visible!important;"
      + "opacity:1!important;visibility:visible!important}"
      + "*,*::before,*::after{animation:none!important;transition:none!important}";
    const js = "(function(){function f(){var a=document.querySelectorAll('body *');"
      + "for(var i=0;i<a.length;i++){var p=getComputedStyle(a[i]).position;"
      + "if(p=='fixed'||p=='sticky')a[i].style.setProperty('position',p=='fixed'?'absolute':'relative','important');}}"
      + "if(document.readyState=='complete')f();else addEventListener('load',f);})();";
    return "\n<style id=\"pl-zotero-html-convert-print-fix\">" + css + "</style>"
      + "\n<script id=\"pl-zotero-html-convert-print-fix-js\">" + js + "</script>\n";
  }

  // Kopie des Snapshots mit Druck-Korrektur erzeugen.
  // Wichtig - SingleFile lässt "</body>" oft weg, deshalb wird das CSS ans
  // Dateiende gehängt (der Parser ordnet es dem body zu). Ein <base> hinter
  // <head> hält relative Pfade älterer Snapshots (Bilder im Storage-Ordner) gültig.
  async makePrintSource(htmlPath, workDir) {
    const bytes = await this.IO.read(htmlPath);
    const enc = new TextEncoder();
    let head = null;
    let text = null;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }
    catch (e) {}
    let out;
    if (text !== null) {
      const baseURL = Services.io.newFileURI(Zotero.File.pathToFile(this.Path.parent(htmlPath))).spec + "/";
      const baseTag = `<base href="${baseURL}">`;
      if (!/<base\s/i.test(text)) {
        const m = text.match(/<head[^>]*>/i);
        if (m) {
          head = m.index + m[0].length;
          text = text.slice(0, head) + baseTag + text.slice(head);
        }
      }
      out = enc.encode(text + this.printFixCSS());
    }
    else {
      // Kein UTF-8 (alte Snapshots) - Bytes unverändert lassen, CSS anhängen
      const css = enc.encode(this.printFixCSS());
      out = new Uint8Array(bytes.length + css.length);
      out.set(bytes, 0);
      out.set(css, bytes.length);
    }
    const target = this.Path.join(workDir, "print_source.html");
    await this.IO.write(target, out);
    return target;
  }

  // Zotero-eigener Druck nach PDF, ohne Zusatzsoftware.
  // Lädt den Snapshot über Zoteros HiddenBrowser (wie beim Volltext-Index),
  // mit useHiddenFrame false, weil nur dieser Modus drucken kann.
  async pdfViaGecko(htmlPath, outPath) {
    const { HiddenBrowser } = ChromeUtils.importESModule("chrome://zotero/content/HiddenBrowser.mjs");
    // Druckfähige Kopie mit Korrektur-CSS neben der Ausgabedatei
    const printSource = await this.makePrintSource(htmlPath, this.Path.parent(outPath));
    // allowJavaScript ist mit useHiddenFrame false nicht erlaubt (Zotero-Fehler)
    const browser = new HiddenBrowser({ useHiddenFrame: false });
    try {
      const loaded = await browser.load(printSource);
      if (loaded === false) throw new Error("Seite lädt nicht");
      await this.withTimeout(browser.waitForDocument(), this.pref("loadTimeout") || 30000, "Seite laden");
      await this.delay(this.pref("renderDelay") || 800);

      const pss = Cc["@mozilla.org/gfx/printsettings-service;1"].getService(Ci.nsIPrintSettingsService);
      const ps = pss.createNewPrintSettings();
      ps.isInitializedFromPrinter = true;
      ps.isInitializedFromPrefs = true;
      // macOS braucht den Gecko-eigenen Pseudo-Drucker, sonst passiert nichts
      ps.printerName = "Mozilla Save to PDF";
      ps.printSilent = true;
      ps.outputFormat = Ci.nsIPrintSettings.kOutputFormatPDF;

      ps.paperSizeUnit = Ci.nsIPrintSettings.kPaperSizeMillimeters;
      if ((this.pref("paperSize") || "a4") === "letter") {
        ps.paperWidth = 215.9;
        ps.paperHeight = 279.4;
      }
      else {
        ps.paperWidth = 210;
        ps.paperHeight = 297;
      }
      ps.orientation = Ci.nsIPrintSettings.kPortraitOrientation;
      ps.scaling = 1;
      ps.shrinkToFit = true;

      const bg = !!this.pref("printBackgrounds");
      ps.printBGColors = bg;
      ps.printBGImages = bg;

      // Ränder in Zoll
      ps.marginTop = 0.5;
      ps.marginBottom = 0.5;
      ps.marginLeft = 0.5;
      ps.marginRight = 0.5;

      ps.headerStrLeft = "";
      ps.headerStrCenter = "";
      ps.headerStrRight = "";
      ps.footerStrLeft = "";
      ps.footerStrCenter = "&P / &PT";
      ps.footerStrRight = "";

      // Versuch 1 - direkt in Datei (wie Firefox "Als PDF speichern")
      ps.outputDestination = Ci.nsIPrintSettings.kOutputDestinationFile;
      ps.toFileName = outPath;
      let ok = false;
      try {
        await this.withTimeout(browser.browsingContext.print(ps), 120000, "Gecko-Druck");
        ok = await this.exists(outPath) && (await this.IO.stat(outPath)).size > 0;
      }
      catch (e) {
        this.log("Gecko Datei-Ausgabe fehlgeschlagen - " + e);
      }

      // Versuch 2 - als Stream (wie Marionette)
      if (!ok) {
        const file = Zotero.File.pathToFile(outPath);
        const stream = Cc["@mozilla.org/network/file-output-stream;1"].createInstance(Ci.nsIFileOutputStream);
        stream.init(file, -1, 0o644, 0);
        ps.outputDestination = Ci.nsIPrintSettings.kOutputDestinationStream;
        ps.outputStream = stream;
        try {
          await this.withTimeout(browser.browsingContext.print(ps), 120000, "Gecko-Druck (Stream)");
        }
        finally {
          try {
            stream.close();
          }
          catch (e) {}
        }
      }
    }
    finally {
      try {
        browser.destroy();
      }
      catch (e) {}
    }
  }

  // Pandoc + Typst - Inhalt sauber gesetzt (Layout der Webseite geht verloren)
  async pdfViaTypst(htmlPath, outPath) {
    const pandoc = await this.getPandoc();
    const typst = await this.getTypst();
    const work = this.Path.parent(outPath);
    const paper = (this.pref("paperSize") || "a4") === "letter" ? "us-letter" : "a4";
    // Ränder als Map über eine Metadaten-Datei (die Pandoc-Vorlage erwartet
    // margin als Schlüssel-Wert-Paare, -V liefert nur Text)
    const metaPath = this.Path.join(work, "typst_meta.yaml");
    await this.IO.writeUTF8(metaPath, [
      "papersize: " + paper,
      "fontsize: " + (this.pref("typstFontSize") || "11pt"),
      "margin:",
      "  x: 2cm",
      "  y: 2cm",
      "",
    ].join("\n"));
    const args = [
      "-f", "html",
      "-t", "typst",
      "--pdf-engine=" + typst,
      // Typst darf sonst nur unterhalb des eigenen Temp-Ordners lesen,
      // Pandoc legt die Bilder aber in einem anderen Temp-Ordner ab
      "--pdf-engine-opt=--root=" + this.typstRoot(),
      "--metadata-file=" + metaPath,
      "-o", outPath,
      htmlPath,
    ];
    const { exitCode, output } = await this.run(pandoc, args, { workdir: work, timeout: 300000 });
    if (exitCode !== 0) throw new Error("Pandoc/Typst Exit " + exitCode + " - " + output.slice(-400));
  }

  async findChrome() {
    const candidates = [];
    if (Zotero.isMac) {
      candidates.push(
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        "/Applications/Chromium.app/Contents/MacOS/Chromium"
      );
    }
    else if (Zotero.isWin) {
      const roots = ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"]
        .map(v => this.env(v)).filter(Boolean);
      const rel = [
        ["Google", "Chrome", "Application", "chrome.exe"],
        ["Microsoft", "Edge", "Application", "msedge.exe"],
        ["BraveSoftware", "Brave-Browser", "Application", "brave.exe"],
      ];
      for (const r of roots) {
        for (const parts of rel) candidates.push(this.Path.join(r, ...parts));
      }
    }
    else {
      for (const n of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
        "microsoft-edge", "brave-browser"]) {
        const p = await this.pathSearch(n);
        if (p) candidates.push(p);
      }
    }
    for (const c of candidates) {
      if (await this.exists(c)) return c;
    }
    return null;
  }

  async pdfViaChrome(htmlPath, outPath) {
    const chrome = await this.findChrome();
    if (!chrome) throw new Error("Kein Chrome, Edge, Brave oder Chromium gefunden");
    const profile = await this.makeTempDir();
    try {
      const url = Services.io.newFileURI(Zotero.File.pathToFile(htmlPath)).spec;
      const { exitCode, output } = await this.run(chrome, [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "--user-data-dir=" + profile,
        "--no-pdf-header-footer",
        "--print-to-pdf=" + outPath,
        url,
      ], { timeout: 120000 });
      if (exitCode !== 0 && !await this.exists(outPath)) {
        throw new Error("Chrome-PDF fehlgeschlagen - " + output.slice(-300));
      }
    }
    finally {
      try {
        await this.IO.remove(profile, { recursive: true, ignoreAbsent: true });
      }
      catch (e) {}
    }
  }

  // ------------------------------------------------------------- Markdown

  yamlValue(v) {
    return JSON.stringify(String(v == null ? "" : v));
  }

  async htmlToMarkdown(pandoc, htmlPath, workdir, outName, mediaName, att, title) {
    const fmt = (this.pref("markdownFormat") || "gfm-raw_html").trim();
    const args = ["-f", "html", "-t", fmt, "--wrap=none", "-o", outName];
    if ((this.pref("markdownImages") || "extract") === "extract") {
      args.push("--extract-media=" + mediaName);
    }
    args.push(htmlPath);

    const { exitCode, output } = await this.run(pandoc, args, { workdir, timeout: 300000 });
    if (exitCode !== 0) throw new Error("Pandoc Exit " + exitCode + " - " + output.slice(-300));

    if (this.pref("markdownFrontmatter")) {
      const outPath = this.Path.join(workdir, outName);
      const body = await this.IO.readUTF8(outPath);
      const parent = att.parentItem;
      const src = parent || att;
      const key = src.key;
      const libID = src.libraryID;
      const lib = Zotero.Libraries.get(libID);
      const selectLink = (lib && lib.libraryType === "group")
        ? `zotero://select/groups/${lib.groupID}/items/${key}`
        : `zotero://select/library/items/${key}`;
      const url = att.getField("url") || (parent && parent.getField("url")) || "";
      const accessed = att.getField("accessDate") || "";
      const fm = [
        "---",
        "title: " + this.yamlValue(title),
        "source_url: " + this.yamlValue(url),
        "accessed: " + this.yamlValue(accessed),
        "zotero_key: " + this.yamlValue(key),
        "zotero_link: " + this.yamlValue(selectLink),
        "converted: " + this.yamlValue(new Date().toISOString()),
        "converter: " + this.yamlValue("PL Zotero HTML Convert " + this.version + " / pandoc"),
        "---",
        "",
        "",
      ].join("\n");
      await this.IO.writeUTF8(outPath, fm + body);
    }
  }

  // --------------------------------------------------------------- Pandoc

  toolsDir() {
    return this.Path.join(Zotero.DataDirectory.dir, "pl-zotero-html-convert-tools");
  }

  isWorkingPandoc(path) {
    return this.isWorkingTool(path, "pandoc");
  }

  // Pandoc finden oder herunterladen (nur einmal parallel)
  async getPandoc(status = () => {}) {
    const custom = (this.pref("pandocPath") || "").trim();
    if (custom) {
      if (await this.isWorkingPandoc(custom)) return custom;
      throw new Error("Eingestellter Pandoc-Pfad funktioniert nicht - " + custom);
    }
    const managed = Zotero.Prefs.get(this.prefPrefix + "pandocManagedPath", true);
    const candidates = [managed, ...await this.systemCandidates("pandoc")];
    for (const c of candidates) {
      if (c && await this.isWorkingPandoc(c)) return c;
    }
    status("Pandoc wird heruntergeladen ...");
    return this.installPandoc({ force: true });
  }

  // ------------------------------------------------------ Plattform-Helfer

  env(name) {
    try {
      return Services.env.get(name) || "";
    }
    catch (e) {
      try {
        return Cc["@mozilla.org/process/environment;1"].getService(Ci.nsIEnvironment).get(name) || "";
      }
      catch (e2) {
        return "";
      }
    }
  }

  exe(name) {
    return Zotero.isWin ? name + ".exe" : name;
  }

  async pathSearch(name) {
    try {
      return await this.Subprocess.pathSearch(this.exe(name));
    }
    catch (e) {
      return null;
    }
  }

  // Übliche Installationsorte je Betriebssystem plus PATH
  // (Zotero aus dem Dock gestartet kennt den Homebrew-PATH nicht, daher explizit)
  async systemCandidates(name) {
    const list = [];
    const home = this.env("HOME") || this.env("USERPROFILE");
    if (Zotero.isMac) {
      list.push(`/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`);
    }
    else if (Zotero.isWin) {
      const local = this.env("LOCALAPPDATA");
      const pf = this.env("ProgramFiles");
      if (name === "pandoc") {
        if (local) list.push(this.Path.join(local, "Pandoc", "pandoc.exe"));
        if (pf) list.push(this.Path.join(pf, "Pandoc", "pandoc.exe"));
      }
    }
    else {
      list.push(`/usr/bin/${name}`, `/usr/local/bin/${name}`);
      if (home) list.push(this.Path.join(home, ".local", "bin", name));
    }
    const fromPath = await this.pathSearch(name);
    if (fromPath) list.push(fromPath);
    return list;
  }

  // tar ist auf macOS, Linux und Windows 10+ vorhanden (Windows-tar kann auch ZIP)
  async tarCommand() {
    if (Zotero.isWin) {
      const sys = Services.dirsvc.get("SysD", Ci.nsIFile).path;
      return this.Path.join(sys, "tar.exe");
    }
    if (await this.exists("/usr/bin/tar")) return "/usr/bin/tar";
    return (await this.pathSearch("tar")) || "tar";
  }

  // Wurzel, ab der Typst Dateien lesen darf (Laufwerk des Temp-Ordners)
  typstRoot() {
    if (Zotero.isWin) {
      const m = this.Path.tempDir.match(/^[A-Za-z]:\\/);
      return m ? m[0] : "C:\\";
    }
    return "/";
  }

  async findBinary(dir, name, depth = 5) {
    let children = [];
    try {
      children = await this.IO.getChildren(dir);
    }
    catch (e) {
      return null;
    }
    for (const child of children) {
      const info = await this.IO.stat(child);
      if (info.type === "directory") {
        if (depth > 0) {
          const r = await this.findBinary(child, name, depth - 1);
          if (r) return r;
        }
      }
      else if (this.Path.filename(child) === name) {
        return child;
      }
    }
    return null;
  }

  installPandoc(opts = {}) {
    return this.installTool("pandoc", opts);
  }

  installTypst(opts = {}) {
    return this.installTool("typst", opts);
  }

  // Typst finden oder herunterladen
  async getTypst() {
    const custom = (this.pref("typstPath") || "").trim();
    if (custom) {
      if (await this.isWorkingTool(custom, "typst")) return custom;
      throw new Error("Eingestellter Typst-Pfad funktioniert nicht - " + custom);
    }
    const managed = Zotero.Prefs.get(this.prefPrefix + "typstManagedPath", true);
    for (const c of [managed, ...await this.systemCandidates("typst")]) {
      if (c && await this.isWorkingTool(c, "typst")) return c;
    }
    return this.installTypst({ force: true });
  }

  async isWorkingTool(path, word) {
    if (!path || !await this.exists(path)) return false;
    try {
      const { exitCode, output } = await this.run(path, ["--version"], { timeout: 20000 });
      return exitCode === 0 && new RegExp(word, "i").test(output);
    }
    catch (e) {
      return false;
    }
  }

  // Beschreibung der automatisch ladbaren Werkzeuge je Betriebssystem.
  // Dateinamen laut offiziellen GitHub-Releases von jgm/pandoc und typst/typst.
  async toolSpec(name, arm) {
    const tar = await this.tarCommand();
    const viaTar = (archive, target) => [tar, ["-xf", archive, "-C", target]];
    const os = Zotero.isMac ? "mac" : (Zotero.isWin ? "win" : "linux");

    if (name === "pandoc") {
      const match = {
        mac: n => n.endsWith(`${arm ? "arm64" : "x86_64"}-macOS.zip`),
        // Pandoc gibt es für Windows nur als x86_64 (läuft auf ARM per Emulation)
        win: n => n.endsWith("windows-x86_64.zip"),
        linux: n => n.endsWith(`linux-${arm ? "arm64" : "amd64"}.tar.gz`),
      }[os];
      return {
        api: this.pref("pandocReleaseApi") || "https://api.github.com/repos/jgm/pandoc/releases/latest",
        asset: match,
        unpack: os === "mac"
          ? (archive, target) => ["/usr/bin/ditto", ["-x", "-k", archive, target]]
          : viaTar,
        bin: this.exe("pandoc"),
        label: `${os}-${arm ? "arm64" : "x86_64"}`,
      };
    }

    const cpu = arm ? "aarch64" : "x86_64";
    const file = {
      mac: `typst-${cpu}-apple-darwin.tar.xz`,
      win: `typst-${cpu}-pc-windows-msvc.zip`,
      linux: `typst-${cpu}-unknown-linux-musl.tar.xz`,
    }[os];
    return {
      api: this.pref("typstReleaseApi") || "https://api.github.com/repos/typst/typst/releases/latest",
      asset: n => n === file,
      unpack: viaTar,
      bin: this.exe("typst"),
      label: `${os}-${cpu}`,
    };
  }

  installTool(name, opts = {}) {
    this._installs = this._installs || {};
    if (!this._installs[name]) {
      this._installs[name] = this._installTool(name, opts).finally(() => {
        delete this._installs[name];
      });
    }
    return this._installs[name];
  }

  async _installTool(name, { force = false, interactive = false } = {}) {
    const prefKey = this.prefPrefix + name + "ManagedPath";
    try {
      const managed = Zotero.Prefs.get(prefKey, true);
      if (!force && managed && await this.isWorkingTool(managed, name)) return managed;

      const abi = Services.appinfo.XPCOMABI || "";
      const arm = abi.startsWith("aarch64");
      const spec = await this.toolSpec(name, arm);
      const arch = spec.label;

      this.log("Lade Release-Info " + spec.api);
      const relXHR = await Zotero.HTTP.request("GET", spec.api, {
        responseType: "json",
        headers: { Accept: "application/vnd.github+json" },
        timeout: 30000,
      });
      const release = relXHR.response;
      const asset = (release.assets || []).find(a => spec.asset(a.name));
      if (!asset) throw new Error(`Kein ${name}-Paket für ${arch} im Release ${release.tag_name} gefunden`);

      this.log("Lade " + asset.browser_download_url);
      const binXHR = await Zotero.HTTP.request("GET", asset.browser_download_url, {
        responseType: "arraybuffer",
        timeout: 600000,
      });

      const tools = this.toolsDir();
      const target = this.Path.join(tools, name);
      await this.IO.makeDirectory(tools, { createAncestors: true });
      await this.IO.remove(target, { recursive: true, ignoreAbsent: true });
      await this.IO.makeDirectory(target, { createAncestors: true });

      const archive = this.Path.join(tools, asset.name);
      await this.IO.write(archive, new Uint8Array(binXHR.response));

      const [cmd, args] = spec.unpack(archive, target);
      const unz = await this.run(cmd, args, { timeout: 120000 });
      if (unz.exitCode !== 0) throw new Error("Entpacken fehlgeschlagen - " + unz.output);
      await this.IO.remove(archive, { ignoreAbsent: true });

      const bin = await this.findBinary(target, spec.bin);
      if (!bin) throw new Error(`${name}-Binary im Archiv nicht gefunden`);
      if (!Zotero.isWin) {
        try {
          await this.IO.setPermissions(bin, 0o755);
        }
        catch (e) {}
      }
      // macOS - Quarantäne-Flag entfernen, falls gesetzt (sonst blockiert Gatekeeper)
      if (Zotero.isMac) {
        try {
          await this.run("/usr/bin/xattr", ["-dr", "com.apple.quarantine", target], { timeout: 30000 });
        }
        catch (e) {}
      }

      if (!await this.isWorkingTool(bin, name)) throw new Error(`Heruntergeladenes ${name} startet nicht`);
      Zotero.Prefs.set(prefKey, bin, true);
      this.log(`${name} ${release.tag_name} installiert - ${bin}`);

      if (interactive) {
        Services.prompt.alert(null, "PL Zotero HTML Convert", `${name} ${release.tag_name} (${arch}) installiert.\n\n${bin}`);
      }
      return bin;
    }
    catch (e) {
      Zotero.logError(e);
      if (interactive) {
        Services.prompt.alert(null, "PL Zotero HTML Convert", `${name}-Installation fehlgeschlagen.\n\n` + e.message);
      }
      throw e;
    }
  }
};
