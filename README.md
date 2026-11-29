<div align="center">

<img src="./assets/logo-mark.svg" width="120" alt="Easy Vial logo" />

# Easy Vial

**Map each key of a USB macro pad to a bash script on Linux.**<br />
Press a key, a script runs. Easy Vial draws your Vial/QMK pad, lets you pick a script per key, and runs it from a small background daemon.

[![Latest release](https://img.shields.io/github/v/release/mmvergara/easy-vial?label=release&color=0e9f6e)](https://github.com/mmvergara/easy-vial/releases/latest)
[![Release build](https://github.com/mmvergara/easy-vial/actions/workflows/release.yml/badge.svg)](https://github.com/mmvergara/easy-vial/actions/workflows/release.yml)
[![Downloads](https://img.shields.io/github/downloads/mmvergara/easy-vial/total?color=0e9f6e)](https://github.com/mmvergara/easy-vial/releases)
[![License: MIT](https://img.shields.io/github/license/mmvergara/easy-vial?color=0e9f6e)](./LICENSE)
[![Stars](https://img.shields.io/github/stars/mmvergara/easy-vial?style=flat&color=0e9f6e)](https://github.com/mmvergara/easy-vial/stargazers)

![Linux](https://img.shields.io/badge/Linux-supported-FCC624?logo=linux&logoColor=black)
![Vial](https://img.shields.io/badge/Vial-layout%20drawn-1D6FE0)
![QMK](https://img.shields.io/badge/QMK-works-1D6FE0?logo=qmk&logoColor=white)
![Tauri](https://img.shields.io/badge/Tauri-2-24C8D8?logo=tauri&logoColor=white)

<img src="./assets/screenshot.png" width="840" alt="Easy Vial window showing a 3x3 macro pad, each key labeled with the bash script it runs, and the selected key's script panel on the right" />

[Website](https://mmvergara.github.io/easy-vial/) · [Install](#install) · [Quick start](#quick-start) · [Export and import](#export-and-import) · [Limitations](#limitations) · [FAQ](#faq)

</div>

---

## Why

Cheap USB macro pads are great extra keys, but on Linux there's no easy way to say "this key runs that script". You end up remapping keys to F13–F24, wiring each one to a desktop shortcut, and hoping the pad's keys don't also type into whatever window has focus.

**Easy Vial** cuts that down to one job: **one key, one bash script**. Pick a key on a picture of your pad, choose a script, and you're done. A background daemon grabs the pad so its keys only run scripts, and it keeps running after you close the window.

It isn't a key remapper, a macro recorder, or a full Stream Deck replacement. It launches scripts, and your scripts can do anything.

## Features

- **Your pad, drawn as it is.** On pads running [Vial](https://get.vial.today/) firmware, Easy Vial reads the real layout (key positions, sizes, rotations and knobs) straight from the pad.
- **Works with any keyboard-like device.** Pads without Vial (plain QMK, generic USB macro pads, even a spare keyboard) get a key list instead: click **Add key** and press it.
- **Find a key by pressing it.** Not sure which cap is which? Press it and Easy Vial selects it.
- **Test before you trust it.** Run any key's script from the window with **Test**.
- **Exclusive grab.** While the daemon runs, the pad's keys stop typing into other apps. They only run scripts.
- **Live reload.** Config changes are picked up by the daemon within half a second, with no restart.
- **Start on login.** One switch adds the daemon to `~/.config/autostart`.
- **Knobs.** Each turn direction of a Vial encoder is its own key, so volume-down and volume-up can run different scripts.
- **Lighting on/off** for pads with VialRGB. The setting is saved on the pad, and turning it back on restores your previous effect.
- **One-click access.** **Grant access** installs a udev rule through a password prompt, so you never run the app with `sudo`.
- **Export and import.** Copy your whole setup as JSON and paste it on another computer. Every script is checked before anything is replaced. See [Export and import](#export-and-import).
- **Undo** for removed keys, and a warning (with a one-click `chmod +x`) for scripts that aren't executable.

## How it works

```mermaid
flowchart LR
    Pad["USB macro pad"] -- "key press (evdev)" --> Daemon["easy-vial --daemon"]
    Daemon -- "looks up key code" --> Config[("~/.config/easy-vial/config.json")]
    Daemon -- "setsid -f" --> Script["your-script.sh"]
    Window["Easy Vial window"] -- "saves" --> Config
    Window -- "reads layout (raw HID)" --> Pad
```

1. **Window**: reads your pad's layout over Vial's raw HID interface and saves which key code runs which script.
2. **Daemon**: the same binary started as `easy-vial --daemon`. It grabs the pad's input device and runs the matching script on every key press, detached from itself.
3. **Config**: a single JSON file shared by both. The daemon watches it and reloads on change.

## Install

Download the latest `.deb` or AppImage from [Releases](https://github.com/mmvergara/easy-vial/releases/latest).

<details open>
<summary><b>Debian, Ubuntu, Pop!_OS, Mint (.deb)</b></summary>

```sh
sudo apt install ./easy-vial_*_amd64.deb
```

</details>

<details>
<summary><b>Any other distro (AppImage)</b></summary>

```sh
chmod +x easy-vial_*_amd64.AppImage
./easy-vial_*_amd64.AppImage
```

</details>

Releases are built on Ubuntu 22.04, so they run on most distros from that era onward.

## Quick start

1. **Plug in your pad** and open Easy Vial. Pick your pad from the device dropdown (it defaults to the "Pabile P9v2 Macro Pad").
2. **Grant access** if the pad shows "No access". This installs `/etc/udev/rules.d/70-easy-vial.rules` through a password prompt so the pad and its Lighting are usable without `sudo`.
3. **Pick a key**: click it on the drawn pad, or use **Find a key by pressing it**. On pads without Vial, click **Add key** and press it.
4. **Choose script** and pick a file. Hit **Test** to try it.
5. **Start the daemon** in the top right, and turn on **Start on login** so it's always there.

Changes save automatically.

## Export and import

Your whole setup (the pad you use, every key-to-script mapping, and the pad settings) is one **Config**. You can copy it out and paste it back in, to keep a copy or to move your setup to another computer.

**Export**: click **Copy config** in the bottom right. The Config is copied to your clipboard as JSON.

**Import**:

1. Click **Import…** in the bottom right and paste the JSON.
2. Read the report under the text box. Easy Vial checks the Config and every script in it before anything changes, and tells you how to fix each problem.
3. Click **Import**. It **replaces** your current Config; it doesn't merge with it. Changed your mind? Click **Undo** on the toast that follows.

What the report checks:

| Problem | What happens | How to fix it |
| --- | --- | --- |
| Not valid JSON, or not a Config | Import is disabled | Paste the whole text from **Copy config** |
| A key with no key code | Import is disabled | Add its `code`, or remove the entry |
| Script doesn't exist | Won't run | Create it, or fix the path (another computer often has a different `/home/<name>`) |
| Path isn't a full path, or is a folder | Won't run | Use a full path to a file, starting with `/` |
| Script isn't readable | Won't run | `chmod u+r <script>` |
| Script isn't executable | Runs with `bash` | `chmod +x <script>`, or click **Make executable** |
| Script has no `#!` line | Runs with `sh` | Add `#!/usr/bin/env bash` as its first line |
| A key listed twice | The first one wins | Remove the extra entry |
| Pad isn't plugged in | Daemon waits for it | Plug it in, or pick your pad from the device list |

Paths starting with `~/` are expanded to your home folder for you. Script problems don't block Import, so you can import first and fix the scripts after: click **Check again** to refresh the report.

## Limitations

Easy Vial deliberately does one thing. Things it does **not** do today:

- **Linux only.** It reads input through evdev and udev. There's no Windows or macOS build.
- **Key press only.** A script runs on key down. There's no hold, release, double tap, or key-combo trigger, and the script gets no arguments.
- **One script per key code.** Keys are told apart by the code they send, so two keys that send the same code (for example two knobs both set to Volume up) share one script. Give them different keycodes in Vial to split them.
- **Base layer only.** The drawn layout uses the pad's base layer. Layer keys and firmware macros can't be assigned a script.
- **One pad at a time.** The daemon listens to one device name (every interface of it).
- **Unmapped keys do nothing.** The daemon grabs the whole pad, so keys without a script won't type anything while it runs. Stop the daemon to use the pad as a normal keyboard.
- **No terminal.** Scripts run in the background. Open a terminal from the script if you need one.
- **Lighting is on/off.** Effects, colors and brightness are left to Vial itself.
- **x86_64 builds only** in Releases. Other architectures need a build from source.

## FAQ

<details>
<summary><b>Does my pad need Vial firmware?</b></summary>

No. Vial lets Easy Vial draw your pad's real layout and control Lighting. Without it you get a list of keys that you add by pressing them, and everything else works the same.
</details>

<details>
<summary><b>Does it work on Wayland?</b></summary>

Yes. The daemon reads the pad below the display server (evdev), so it works the same on Wayland and X11. What your *scripts* can do (screenshots, window focus) depends on your desktop.
</details>

<details>
<summary><b>Why do my pad's keys stop typing?</b></summary>

That's the exclusive grab: while the daemon runs, the pad belongs to Easy Vial so a key press doesn't also type into your editor. Click **Stop** to give the pad back.
</details>

<details>
<summary><b>Do I need to keep the window open?</b></summary>

No. The daemon is a separate process and keeps running after you close the window. Turn on **Start on login** to start it with your session.
</details>

<details>
<summary><b>What does "Grant access" change on my system?</b></summary>

It writes one udev rule, `/etc/udev/rules.d/70-easy-vial.rules`, that gives the logged-in user access to this pad's input and raw HID nodes (matched by USB vendor and product ID), then reloads udev. Delete the file to undo it.
</details>

<details>
<summary><b>A script doesn't run. Where do I look?</b></summary>

Check the daemon log at `~/.cache/easy-vial/daemon.log`. It records every key press, which script it ran, and any errors. **Test** in the window runs the script the same way the daemon does.
</details>

## Files

| Path | What's in it |
| --- | --- |
| `~/.config/easy-vial/config.json` | Device name, key-to-script mappings, saved Lighting effect |
| `~/.cache/easy-vial/daemon.log` | Daemon log, including script output |
| `~/.config/autostart/easy-vial.desktop` | Created by **Start on login** |
| `/etc/udev/rules.d/70-easy-vial.rules` | Created by **Grant access** |

## Development

Built with [Tauri 2](https://tauri.app/) (Rust) and React. You'll need Node, pnpm, Rust and the [Tauri Linux prerequisites](https://tauri.app/start/prerequisites/#linux).

```sh
git clone https://github.com/mmvergara/easy-vial.git
cd easy-vial
make install
make dev
```

| Command | What it does |
| --- | --- |
| `make install` | `pnpm install` |
| `make dev` | Runs the app (closes any open window first; the daemon keeps running) |
| `make dev-mcp` | Same, plus a `tauri-plugin-mcp` socket so AI agents can drive the window (see `.mcp.json`). Needs `libpipewire-0.3-dev libclang-dev libgbm-dev` |
| `make build` | Bumps the patch version, builds the `.deb` and installs it locally |
| `make release` | Bumps the patch version, commits, tags and pushes; CI publishes the release |

> [!NOTE]
> `make dev-mcp` is a **development tool only**. The MCP plugin sits behind an optional Cargo feature (`mcp`) and debug builds, and the frontend only loads it in the Vite dev server. Release builds (`make build`, `make release`, CI) never include it, so the app you install has no MCP socket.

Terms used across the code (Pad, Slot, Layout, Daemon, Learn, Lighting, Config, Export, Import) are defined in [GLOSSARY.md](./GLOSSARY.md).

## License

[MIT](./LICENSE)
