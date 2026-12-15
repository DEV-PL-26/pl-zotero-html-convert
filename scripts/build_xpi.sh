#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
#
# ==============================================================================
# ZWECK: Baut aus dem Quellordner src/ das installierbare Zotero-Plugin (XPI)
#        und die passende updates.json für die automatischen Updates.
#        Die Platzhalter in src/manifest.json (__PLUGIN_ID__ usw.) werden
#        dabei mit den Werten aus scripts/.env ersetzt. So stehen alle
#        persönlichen und variablen Angaben an genau einer Stelle.
#        Dasselbe Skript nutzt die GitHub Action beim Release.
#
# AUFRUF: ./scripts/build_xpi.sh            (aus dem Repository-Ordner)
#         ./scripts/build_xpi.sh --strict   (bricht ab, wenn Platzhalter wie
#                                            DEIN-GITHUB-NAME noch drinstehen)
#
# OPTIONEN:
#   --strict   Abbruch bei nicht angepassten Beispielwerten (für Releases)
#   --help     Diese Hilfe anzeigen
#
# Variablen (aus scripts/.env):
#   PLUGIN_NAME, PLUGIN_SLUG, PLUGIN_VERSION, PLUGIN_ID, PLUGIN_AUTHOR,
#   GITHUB_USER, GITHUB_REPO, ZOTERO_MIN_VERSION, ZOTERO_MAX_VERSION,
#   SRC_DIR, DIST_DIR, BUILD_DIR
#
# ERGEBNIS:
#   dist/<PLUGIN_SLUG>-<PLUGIN_VERSION>.xpi
#   dist/updates.json
#
# Abhängigkeiten: bash, zip, sed, shasum (macOS) oder sha256sum (Linux)
#
# Version: 2026-12-15-2235 / 1.0.0
# ==============================================================================

set -euo pipefail

STRICT=0
for arg in "$@"; do
    case "$arg" in
        --strict) STRICT=1 ;;
        --help|-h) sed -n '4,34p' "$0"; exit 0 ;;
        *) echo "Unbekannte Option: $arg" >&2; exit 2 ;;
    esac
done

# In den Repository-Ordner wechseln (eine Ebene über scripts/)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_DIR"

# Lade Variablen aus der .env Datei
if [ -f "$SCRIPT_DIR/.env" ]; then
    set -a
    # shellcheck disable=SC1091
    . "$SCRIPT_DIR/.env"
    set +a
else
    echo "Fehler: .env Datei nicht gefunden ($SCRIPT_DIR/.env)" >&2
    exit 1
fi

# Pflichtwerte prüfen
for v in PLUGIN_NAME PLUGIN_SLUG PLUGIN_VERSION PLUGIN_ID PLUGIN_AUTHOR \
         GITHUB_USER GITHUB_REPO ZOTERO_MIN_VERSION ZOTERO_MAX_VERSION \
         SRC_DIR DIST_DIR BUILD_DIR; do
    if [ -z "${!v:-}" ]; then
        echo "Fehler: $v ist in .env nicht gesetzt" >&2
        exit 1
    fi
done

# Beispielwerte erkennen
PLACEHOLDER_HITS=""
case "$PLUGIN_ID" in *example.com*) PLACEHOLDER_HITS="$PLACEHOLDER_HITS PLUGIN_ID" ;; esac
case "$GITHUB_USER" in DEIN-GITHUB-NAME) PLACEHOLDER_HITS="$PLACEHOLDER_HITS GITHUB_USER" ;; esac
if [ -n "$PLACEHOLDER_HITS" ]; then
    if [ "$STRICT" -eq 1 ]; then
        echo "Fehler: Beispielwerte in .env nicht angepasst:$PLACEHOLDER_HITS" >&2
        exit 1
    fi
    echo "Warnung: Beispielwerte in .env nicht angepasst:$PLACEHOLDER_HITS (für Tests ok)"
fi

HOMEPAGE_URL="https://github.com/${GITHUB_USER}/${GITHUB_REPO}"
UPDATE_URL="${HOMEPAGE_URL}/releases/latest/download/updates.json"
XPI_NAME="${PLUGIN_SLUG}-${PLUGIN_VERSION}.xpi"
XPI_URL="${HOMEPAGE_URL}/releases/download/v${PLUGIN_VERSION}/${XPI_NAME}"

# Werte für sed maskieren (\ | & haben in sed eine Sonderbedeutung)
esc() { printf '%s' "$1" | sed -e 's/[\\|&]/\\&/g'; }

echo "Baue ${PLUGIN_NAME} ${PLUGIN_VERSION} ..."

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR" "$DIST_DIR"
cp -R "$SRC_DIR/." "$BUILD_DIR/"
find "$BUILD_DIR" -name '.DS_Store' -delete

# Platzhalter im Manifest ersetzen (ohne sed -i, damit es auf macOS und Linux gleich läuft)
sed \
    -e "s|__PLUGIN_NAME__|$(esc "$PLUGIN_NAME")|g" \
    -e "s|__PLUGIN_VERSION__|$(esc "$PLUGIN_VERSION")|g" \
    -e "s|__PLUGIN_AUTHOR__|$(esc "$PLUGIN_AUTHOR")|g" \
    -e "s|__PLUGIN_ID__|$(esc "$PLUGIN_ID")|g" \
    -e "s|__HOMEPAGE_URL__|$(esc "$HOMEPAGE_URL")|g" \
    -e "s|__UPDATE_URL__|$(esc "$UPDATE_URL")|g" \
    -e "s|__ZOTERO_MIN_VERSION__|$(esc "$ZOTERO_MIN_VERSION")|g" \
    -e "s|__ZOTERO_MAX_VERSION__|$(esc "$ZOTERO_MAX_VERSION")|g" \
    "$SRC_DIR/manifest.json" > "$BUILD_DIR/manifest.json"

if grep -q '__[A-Z_]*__' "$BUILD_DIR/manifest.json"; then
    echo "Fehler: Nicht ersetzte Platzhalter in manifest.json" >&2
    grep -n '__[A-Z_]*__' "$BUILD_DIR/manifest.json" >&2
    exit 1
fi

# XPI packen (ist ein ZIP mit manifest.json auf oberster Ebene)
rm -f "$DIST_DIR/$XPI_NAME"
( cd "$BUILD_DIR" && zip -q -r -X "$REPO_DIR/$DIST_DIR/$XPI_NAME" . )

# Prüfsumme für updates.json
if command -v shasum >/dev/null 2>&1; then
    HASH="$(shasum -a 256 "$DIST_DIR/$XPI_NAME" | cut -d' ' -f1)"
else
    HASH="$(sha256sum "$DIST_DIR/$XPI_NAME" | cut -d' ' -f1)"
fi

# updates.json für die automatischen Updates in Zotero
cat > "$DIST_DIR/updates.json" <<EOF
{
  "addons": {
    "${PLUGIN_ID}": {
      "updates": [
        {
          "version": "${PLUGIN_VERSION}",
          "update_link": "${XPI_URL}",
          "update_hash": "sha256:${HASH}",
          "applications": {
            "zotero": {
              "strict_min_version": "${ZOTERO_MIN_VERSION}",
              "strict_max_version": "${ZOTERO_MAX_VERSION}"
            }
          }
        }
      ]
    }
  }
}
EOF

rm -rf "$BUILD_DIR"

echo "Fertig:"
echo "  $DIST_DIR/$XPI_NAME"
echo "  $DIST_DIR/updates.json"
echo "  SHA-256 $HASH"
