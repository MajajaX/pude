<p align="center">
  <img src="apps/web/public/pude-logo.png" alt="pude logo" width="96" height="96">
</p>

<h1 align="center">pude</h1>

<p align="center">
  <strong>pure code editor</strong> — a fast, local-first desktop code editor for focused work.
</p>

<p align="center">
  <a href="https://github.com/MajajaX/pude/releases/latest">Download</a> ·
  <a href="docs/plugin-api-v2.md">Plugin API</a> ·
  <a href="docs/product-spec.md">Product spec</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3ddc97" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/platforms-Windows%2011%20%7C%20macOS%2014%2B-555" alt="Windows 11 and macOS 14+">
  <img src="https://img.shields.io/badge/built%20with-Tauri%202%20%2B%20Rust-555" alt="Built with Tauri 2 and Rust">
</p>

![pude editor window](apps/web/public/shots/editor.webp)

## Why pude

pude opens a folder and gets out of your way. It starts fast, stays light and keeps
everything on your machine: no account, no cloud sync, no telemetry and no background
indexing. Features load only when you use them.

## pude vs VS Code

Measured side by side with Visual Studio Code on the same Mac, opening the same folder.

| | pude | VS Code 1.140.0 | |
| --- | ---: | ---: | --- |
| Installer download · macOS Apple Silicon | 5.6 MB | 317.9 MB | 57× smaller |
| Installer download · Windows x64 | 4.4 MB | 244.4 MB | 56× smaller |
| Size on disk (macOS) | 10.5 MB | 911.6 MB | 87× smaller |
| Launch until ready | 0.60 s | 1.11 s | 1.8× faster |
| Memory with a folder open | 103 MB | 1,074 MB | 10× less |
| Processes with a folder open | 6 | 12 | |

Installer sizes are the official pude 0.1.8 and VS Code downloads. Size on disk,
launch time and memory were measured with pude 0.1.2 on 2026-10-15 on an Apple M5 Max
with 64 GB of memory and macOS 27.0.1, and have not been re-measured since. Both
editors open this repository; VS Code uses a fresh profile with no extensions added.
Launch time runs from launch until the window stops changing, and memory is the
physical footprint of the app and all of its helper processes 15 seconds after
launch, each the median of 7 runs. Quit pude, then reproduce the launch and memory
numbers on your Mac with
`node scripts/benchmark/compare-vscode.mjs` (the terminal needs the Screen Recording
permission).

## Features

- **Project tabs** — open several folders in one window. Each project keeps its own
  files, unsaved edits, undo history, Git view and terminals.
  Use the mouse wheel over either the project or file tab bar to scroll sideways, and
  drag a project tab down out of the row to move it to its own window.
- **Workspaces** — show several folders in one project tab with **File > Add folder
  to workspace…**, and save them as a `.pdw` workspace file to reopen later. A new tab
  lists recent folders and recent workspaces separately; right-click pude in the
  macOS Dock or the Windows taskbar for a new window or a recent item, which opens as
  a new tab in the window you used last.
- **Editor** — CodeMirror 6 with syntax highlighting including `.env` / `.env.*`, find and
  replace with a match count, bracket matching, auto-closing brackets, code folding,
  multiple selections, pinned tabs, Save As and a wide, readable Markdown
  source/preview toggle. Optional trim-trailing-whitespace and final-newline on save.
  `.env` files also open as a table of names and values with copy buttons for a name,
  a value or a whole line, random value generation and insertion above or below a row.
  Values stay masked until you choose **Show values**.
- **Command palette** — `⌘⇧P` / `Ctrl+Shift+P` lists 40+ commands with their shortcuts,
  such as sort lines, change case, toggle word wrap and go to file (`⌘P` / `Ctrl+P`),
  with recently used commands first.
- **Readable interface** — bundled open-source Inter and JetBrains Mono fonts,
  larger interface text and high-contrast labels in both dark and light themes, in
  English or Traditional Chinese (**Settings > Language**, follows the system by
  default).
- **Explorer and project search** — an icon activity bar for Explorer, Search and Git,
  optional Git-ignored grouping, file operations including copy and paste across project
  tabs (a name in use becomes `name copy.ext`), **Add to .gitignore** from the context
  menu, and on-demand text or file-path search with `⌘⇧F` / `Ctrl+Shift+F`. Search
  reads saved files, respects Git ignores by default and supports match case. Text
  results are grouped by file; opening one centers and highlights the match.
  Replace changes every match in the project or in one file, skipping files with
  unsaved edits.
- **Safe saves** — atomic writes, preserved LF/CRLF line endings, external change
  detection and crash recovery for unsaved work.
- **Git** — status, staging, commits, branches, stash, push/pull, a commit graph that
  loads older commits as you scroll and refreshes after every Git change, a stash list
  with apply, pop, drop and diffs, full-file diffs and before-and-after previews of
  changed images, using the Git already
  installed on your system. Upstream ahead/behind counts appear beside sync actions.
  Each finished operation shows a one-line notification, and the **LOG** tab keeps
  the command and full response of the latest 50 operations per project in memory.
- **Terminals** — multiple on-demand terminal sessions per project that keep running
  while you switch projects. Right-click a file or folder in Explorer and choose
  **Open in Integrated Terminal** to start a new tab in that folder or the file's
  parent directory, or **Open in System Terminal** to open it in Terminal on macOS or
  the default terminal app on Windows. Tabs show their shell and starting directory and can be renamed by double-clicking.
  Search terminal output, or use the context menu to copy, paste, select all and clear.
  Drag the panel's top edge to resize it; the height and terminal font size are remembered.
  Ctrl+C interrupts the running program, such as a dev server, and returns to the
  prompt in the same shell, as in the operating system's own terminal. Windows uses
  PowerShell 7 when installed, otherwise Windows PowerShell. A Python virtual
  environment (`.venv`, `venv` or `env`) in the terminal's folder or a parent folder
  in the project is activated in both the integrated and the system terminal, unless
  **Activate Python virtual environments** is off in Settings.
- **Plugins** — install a plugin from a local folder and review its permissions one by
  one; there is no marketplace yet. See the
  [Plugin API 2 guide](docs/plugin-api-v2.md) and the
  [examples](examples/plugins).

pude deliberately leaves out project-wide indexing, a debugger, AI services and silent
automatic updates.

## Install

Download the installer for your platform from
[GitHub Releases](https://github.com/MajajaX/pude/releases/latest):

| Platform | File |
| --- | --- |
| macOS 14+ (Apple Silicon) | [`pude-macos-arm64.dmg`](https://github.com/MajajaX/pude/releases/latest/download/pude-macos-arm64.dmg) |
| Windows 11 x64 | [`pude-windows-x64-setup.exe`](https://github.com/MajajaX/pude/releases/latest/download/pude-windows-x64-setup.exe) (unsigned) |
| Windows 11 x64, portable | [`pude-windows-x64-portable.zip`](https://github.com/MajajaX/pude/releases/latest/download/pude-windows-x64-portable.zip): unzip anywhere and run `pude.exe` |

Each release includes `SHA256SUMS.txt` so you can verify your download. pude never
installs an update by itself. When an update is available, click **Update [version]**
beside the branch name at the lower left to download it, then **Restart and update**.
The portable version opens the release page instead, since it cannot replace itself,
and it has no Explorer **Open with pude** entries. **Help > Release Notes** lists what
changed in each version, in English or Traditional Chinese to match the interface,
and it opens by itself the first time pude starts after an update.
The installers add **Open with pude** for folders and Markdown files: in the Windows
Explorer context menu, and in Finder's **Open With** menu for `.md` files on macOS.
Linux builds are planned — until then you can [build from source](#build-from-source).

The [website download section](https://pude.dev/#download) recommends an installer
using the OS, version and CPU details your browser provides. If those details are
hidden, confirm the system requirements before installing. Both platform downloads
are always available manually; Intel Macs, Windows ARM and mobile devices have no
native installer in this release.

## Build from source

You need [Node.js](https://nodejs.org/) 22.12+ (24 recommended) with npm 10.9+,
[Rust](https://rustup.rs/) through rustup (it installs the version pinned in
`rust-toolchain.toml`), Git on your `PATH`, and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.

```bash
git clone https://github.com/MajajaX/pude.git
cd pude
npm ci
npm run tauri:dev
```

| Command | What it does |
| --- | --- |
| `npm run tauri:dev` | Run the desktop app in development mode, as pude Dev with its own settings, so an installed pude can stay open |
| `npm run tauri:build` | Build an installer for the current platform |
| `npm run dev` | Run the UI in a browser with an in-memory demo workspace |
| `npm run web:dev` | Run the project website |
| `npm run check` | Run tests, type checks and production builds |

See [CONTRIBUTING.md](CONTRIBUTING.md) for platform notes and the full workflow.

## Project layout

```text
apps/desktop/src/          SolidJS UI, editor and frontend logic
apps/desktop/src-tauri/    Rust backend: filesystem, Git, terminal, plugins
apps/web/                  Project website
shared/                    Release validation used by the desktop app and website
examples/plugins/          Example plugins
docs/                      Product specification, plugin API and release guides
scripts/                   Build and release tooling
```

## Privacy and security

Your files stay where they are. Settings, sessions and recovery data are stored
locally. pude itself only goes online to look for updates: shortly after startup and
then once a day while it stays open (turn both off in Settings), and when you click
**Check for updates** in the About dialog. Updates are downloaded from GitHub Releases, verified against a signature, and
installed only after you choose **Restart and update**. Git, terminal commands and
plugins you grant network access can reach the network on their own.

The terminal and plugins run with your user account's permissions, so install only
plugins you trust. Please report vulnerabilities privately as described in
[SECURITY.md](SECURITY.md).

## Contributing

Bug reports, ideas and pull requests are welcome. Read
[CONTRIBUTING.md](CONTRIBUTING.md) before you start.

## License

pude is released under the [MIT License](LICENSE). Third-party licenses are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md). The app bundle carries the same
license texts and the license of each package in a shorter `THIRD_PARTY_LICENSES.md`
without the verification inventory (archive links and digests); the complete file is
in this repository and attached to every release.
