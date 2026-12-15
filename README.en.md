# PL Zotero HTML Convert

[Deutsch](README.md) | **English**

Zotero plugin that converts saved HTML snapshots of the **selected** items to **PDF** or **Markdown**. Free and open source under the GPL-3.0.

- **PDF in the original web layout** - using Zotero's built-in print engine (Gecko). No extra software needed.
- **Markdown** - using [Pandoc](https://pandoc.org), with YAML front matter (title, source URL, access date, Zotero link) and extracted images. Great for Obsidian and other second-brain tools.
- **Downloads its own tools** - Pandoc and Typst are fetched automatically from their official GitHub releases when needed.

## Installation

1. Download the latest `pl-zotero-html-convert-x.y.z.xpi` from [Releases](../../releases/latest)
2. In Zotero - **Tools > Plugins > gear icon > Install Plugin From File...**
3. Select the XPI file

Updates are delivered automatically through Zotero afterwards.

## Usage

1. Select one or more items
   - Parent item selected - all HTML snapshots of that item are converted
   - Single attachment selected - only that one is converted
2. Right-click > **PL Convert HTML snapshot** > **To PDF**, **To Markdown** or **To PDF and Markdown**

The result is added as a new attachment, for example "What AI can teach us … (PDF)". Optionally it is also (or instead) written to an export folder.

If anything fails, a dialog at the end lists all reasons.

## PDF engines

| Engine | Result | Extra software |
|---|---|---|
| Zotero print (Gecko) | Layout like the web page, with images and page numbers | none |
| Pandoc + Typst | Cleanly typeset reading text, web layout is not kept | downloaded automatically |
| Headless Chrome, Edge, Brave | Layout like the web page | only if already installed |

With "Automatic" the plugin tries them in this order.

Web pages are not built for printing. The plugin therefore prints a copy of the snapshot with a small print fix. The original snapshot is never modified. The fix handles three common problems:

- Only one page printed because `body` uses `display:flex` with `height:100vh`
- Blank pages because the page fades in from invisible via CSS animation (e.g. JAMA)
- Fixed headers that would otherwise repeat on every printed page

## Settings

Zotero > Settings > **PL Zotero HTML Convert**

| Setting | Default | Meaning |
|---|---|---|
| Target | Attachment | Attachment, export folder or both |
| Export folder | `~/Documents/PL-Zotero-HTML-Export` | Only for "folder" or "both" |
| Attachment title | `{title} ({type})` | `{title}` = headline, `{type}` = PDF or Markdown |
| Skip existing | on | Avoids duplicates |
| PDF engine | Automatic | Zotero, Pandoc + Typst, Chrome |
| Paper | A4 | A4 or US Letter |
| Print backgrounds | on | Colors and background images |
| Pandoc format | `gfm-raw_html` | Any Pandoc Markdown flavor, e.g. `markdown` |
| Images | Extract | Into subfolder `<name>_media` or embedded as data URI |
| YAML front matter | on | Metadata at the top of the Markdown file |
| Pandoc path, Typst path | empty | Empty = search automatically or download |

The settings page has buttons to (re)download Pandoc and Typst.

The user interface of the settings page is currently German only. The context menu is available in German and English.

## Platforms

| System | Status |
|---|---|
| macOS (Apple Silicon and Intel) | Tested with Zotero 10.0.10 on macOS 26 |
| Windows 10 and 11 | Supported, not yet tested - feedback welcome |
| Linux | Supported, not yet tested - feedback welcome |

Requires Zotero 8 or newer. On Linux, unpacking Typst needs a `tar` with xz support (available on almost every distribution).

## Where the tools are stored

Downloaded tools live in the Zotero data directory under `pl-zotero-html-convert-tools/`. Delete that folder to remove them.

## Troubleshooting

Help > Debug Output Logging. All plugin messages start with `PL Zotero HTML Convert:`. Please report problems as an [issue](../../issues) with Zotero version, operating system and the text of the error dialog.

## Building

```sh
./scripts/build_xpi.sh
```

The script reads all project values from `scripts/.env`, fills them into `src/manifest.json` and creates `dist/pl-zotero-html-convert-<version>.xpi` plus `dist/updates.json`. See [docs/RELEASE.md](docs/RELEASE.md) (German) for publishing.

## Note on AI use and development

**Prompt-Driven Development (PDD)** - Development is steered by the author's detailed instructions, while AI does the plain typing and translation work. This project was conceived, planned and tested by a human.

- **Idea and concept** - The underlying idea and all functional requirements come entirely from the author.
- **Implementation (code generator / execution engine)** - Artificial intelligence (AI) was used as a supporting tool to speed up writing the code.
- **Documentation** - Content and instructions for the texts come from the author, AI did the wording. Final editorial control rested entirely with the author.
- **Quality assurance**
  - The code was reviewed by AI.
  - Testing and acceptance were done by a human.

## License

Copyright (C) 2026 Paul

This program is free software. You can redistribute and/or modify it under the terms of the **GNU General Public License version 3** or (at your option) any later version. Modified versions must be released under the same license. See [LICENSE](LICENSE) for the full text.

### Third-party tools

The plugin does not bundle third-party software. It downloads on demand:

| Tool | License | Source |
|---|---|---|
| Pandoc | GPL-2.0-or-later | https://github.com/jgm/pandoc |
| Typst | Apache-2.0 | https://github.com/typst/typst |

This plugin is an independent project and is not officially affiliated with Zotero or the Zotero team.
