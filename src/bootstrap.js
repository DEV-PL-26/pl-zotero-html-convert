/* eslint-disable no-unused-vars */
// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Paul - siehe LICENSE
// ==============================================================================
// ZWECK: Bootstrap des Zotero-Plugins "PL Zotero HTML Convert".
//        Lädt die Konvertierungslogik, registriert das Kontextmenü
//        (Rechtsklick auf markierte Einträge) und die Einstellungsseite.
// AUFRUF: Wird von Zotero beim Start, Aktivieren, Deaktivieren aufgerufen.
// OPTIONEN: keine (Einstellungen siehe prefs.js / Einstellungsseite)
// Abhängigkeiten: Zotero 8 oder neuer (Zotero.MenuManager)
// Version: 2026-12-15-2235 / 1.0.0
// ==============================================================================

var PLZoteroHTMLConvert;
var menuRegID = null;

function log(msg) {
  Zotero.debug("PL Zotero HTML Convert: " + msg);
}

function install() {}
function uninstall() {}

async function startup({ id, version, rootURI }) {
  log("Startup " + version);

  Services.scriptloader.loadSubScript(rootURI + "content/pl_zotero_html_convert.js");
  PLZoteroHTMLConvert = new PLZoteroHTMLConvertCore({ id, version, rootURI });
  Zotero.PLZoteroHTMLConvert = PLZoteroHTMLConvert;

  // Einstellungsseite
  Zotero.PreferencePanes.register({
    pluginID: id,
    src: rootURI + "prefs.xhtml",
    label: "PL Zotero HTML Convert",
  });

  // Kontextmenü an markierten Einträgen
  const run = (mode) => (event, context) => {
    const items = (context && context.items && context.items.length)
      ? context.items
      : Zotero.getActiveZoteroPane().getSelectedItems();
    PLZoteroHTMLConvert.convertItems(items, mode);
  };

  menuRegID = Zotero.MenuManager.registerMenu({
    menuID: "pl-zotero-html-convert-item-menu",
    pluginID: id,
    target: "main/library/item",
    menus: [
      {
        menuType: "submenu",
        l10nID: "pl-zotero-html-convert-menu",
        onShowing: (event, context) => {
          const items = (context && context.items) || [];
          let visible = true;
          try {
            visible = PLZoteroHTMLConvert.collectHTMLAttachments(items).length > 0;
          }
          catch (e) {
            visible = true;
          }
          if (context && context.setVisible) context.setVisible(visible);
        },
        menus: [
          { menuType: "menuitem", l10nID: "pl-zotero-html-convert-to-pdf", onCommand: run("pdf") },
          { menuType: "menuitem", l10nID: "pl-zotero-html-convert-to-md", onCommand: run("md") },
          { menuType: "menuitem", l10nID: "pl-zotero-html-convert-to-both", onCommand: run("both") },
        ],
      },
    ],
  });

  for (const win of Zotero.getMainWindows()) {
    onMainWindowLoad({ window: win });
  }
}

function onMainWindowLoad({ window }) {
  window.MozXULElement.insertFTLIfNeeded("pl-zotero-html-convert.ftl");
}

function onMainWindowUnload({ window }) {
  const link = window.document.querySelector('[href="pl-zotero-html-convert.ftl"]');
  if (link) link.remove();
}

function shutdown() {
  log("Shutdown");
  if (menuRegID) {
    try {
      Zotero.MenuManager.unregisterMenu(menuRegID);
    }
    catch (e) {}
  }
  for (const win of Zotero.getMainWindows()) {
    onMainWindowUnload({ window: win });
  }
  delete Zotero.PLZoteroHTMLConvert;
  PLZoteroHTMLConvert = undefined;
}
