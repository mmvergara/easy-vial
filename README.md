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

## Install

Grab the latest `.deb` or AppImage from [Releases](https://github.com/mmvergara/easy-vial/releases/latest).

```sh
# Debian, Ubuntu, Pop!_OS, Mint
sudo apt install ./easy-vial_*_amd64.deb

# Any other distro
chmod +x easy-vial_*_amd64.AppImage && ./easy-vial_*_amd64.AppImage
```

Built on Ubuntu 22.04, so it runs on most distros from then on.

## Why

[Vial](https://get.vial.today/) is great for configuring a keyboard, but it's a lot of hassle when all you want is "this key runs that script". You remap keys to F13–F24, bind each one to a desktop shortcut, and hope it doesn't also type into the focused window. Easy Vial does just that one job: **one key, one bash script**. It isn't a key remapper, macro recorder or full Stream Deck replacement.

## Features

- **Your pad, drawn as it is**: reads the real layout (keys, rotations, knobs) from [Vial](https://get.vial.today/) firmware.
- **Works without Vial**: QMK, generic USB macro pads, even a spare keyboard. Click **Add key** and press it.
- **Find a key by pressing it**, and **Test** any script from the window.
- **Exclusive grab**: while the daemon runs, the pad only runs scripts and never types into other apps.
- **Live reload** of mappings, and **Start on login**.
- **Knobs**: each turn direction of an encoder is its own key.
- **Lighting on/off** for VialRGB pads.
- **No `sudo`**: **Grant access** installs a udev rule through a password prompt.
- **Export and import** your whole setup as JSON, with every script checked. See [below](#export-and-import).
- **Undo** for removed keys, and a one-click `chmod +x` for scripts that aren't executable.

## Quick start

1. Plug in your pad, open Easy Vial and pick it from the device list.
2. Click **Grant access** if it says "No access".
3. Pick a key (click it, or press it with **Find a key by pressing it**).
4. **Choose script**, then **Test**.
5. **Start** the daemon and turn on **Start on login**.

Changes save automatically.

## Export and import

Your setup (pad, key-to-script mappings, settings) is one **Config**.

- **Export**: **Copy config** puts it on your clipboard as JSON.
- **Import**: **Import…**, paste, read the report, then **Import**. It replaces your Config (no merge), with **Undo** right after.

The report checks every script and says how to fix it:

| Problem | Result | Fix |
| --- | --- | --- |
| Invalid JSON, or a key with no code | Can't import | Paste the full **Copy config** text |
| Script missing, not a full path, or a folder | Won't run | Fix the path (other computers often have a different `/home/<name>`) |
| Not readable | Won't run | `chmod u+r <script>` |
| Not executable | Runs with `bash` | `chmod +x <script>`, or **Make executable** |
| No `#!` line | Runs with `sh` | Add `#!/usr/bin/env bash` |
| Key listed twice | First one wins | Remove the extra |
| Pad not plugged in | Daemon waits | Plug it in, or pick another pad |

`~/` paths are expanded for you. Script problems don't block Import; fix them after and click **Check again**.

## Limitations

- **Linux only** (evdev and udev). No Windows or macOS.
- **Key press only**: no hold, release, double tap, combos or arguments.
- **One script per key code**: keys sending the same code share a script. Give them different keycodes in Vial.
- **Base layer only**: layer keys and firmware macros can't get a script.
- **One pad at a time.**
- **Unmapped keys do nothing** while the daemon runs. Stop it to use the pad as a keyboard.
- **No terminal**: scripts run in the background.
- **Lighting is on/off** only; effects and colors stay in Vial.
- **x86_64 builds only**; build from source for other architectures.

## FAQ

<details>
<summary><b>Does my pad need Vial firmware?</b></summary>

No. Vial adds the drawn layout and Lighting. Without it you add keys by pressing them; everything else works the same.
</details>

<details>
<summary><b>Does it work on Wayland?</b></summary>

Yes. The daemon reads the pad through evdev, below the display server, so Wayland and X11 behave the same.
</details>

<details>
<summary><b>Why do my pad's keys stop typing?</b></summary>

That's the exclusive grab. Click **Stop** to give the pad back.
</details>

<details>
<summary><b>Do I need to keep the window open?</b></summary>

No. The daemon is its own process and keeps running.
</details>

<details>
<summary><b>What does "Grant access" change on my system?</b></summary>

It writes `/etc/udev/rules.d/70-easy-vial.rules`, giving the logged-in user access to this pad only (by USB vendor and product ID). Delete the file to undo it.
</details>

<details>
<summary><b>A script doesn't run. Where do I look?</b></summary>

`~/.cache/easy-vial/daemon.log` logs every key press, the script it ran, its output and errors.
</details>

## Files

| Path | Contents |
| --- | --- |
| `~/.config/easy-vial/config.json` | Config: device, key-to-script mappings, Lighting effect |
| `~/.cache/easy-vial/daemon.log` | Daemon log and script output |
| `~/.config/autostart/easy-vial.desktop` | Created by **Start on login** |
| `/etc/udev/rules.d/70-easy-vial.rules` | Created by **Grant access** |

## Development

[Tauri 2](https://tauri.app/) (Rust) and React. Needs Node, pnpm, Rust and the [Tauri Linux prerequisites](https://tauri.app/start/prerequisites/#linux).

```sh
git clone https://github.com/mmvergara/easy-vial.git && cd easy-vial
make install && make dev
```

| Command | What it does |
| --- | --- |
| `make dev` | Runs the app (the daemon keeps running) |
| `make dev-mcp` | Same, plus an MCP socket so AI agents can drive the window. Needs `libpipewire-0.3-dev libclang-dev libgbm-dev` |
| `make build` | Bumps the patch version, builds and installs the `.deb` |
| `make release` | Bumps the patch version, tags and pushes; CI publishes the release |

> [!NOTE]
> `make dev-mcp` is **development only**. The MCP plugin is behind a Cargo feature and debug builds, so installed releases never include it.

Terms (Pad, Slot, Layout, Daemon, Config…) are defined in [GLOSSARY.md](./GLOSSARY.md).

## License

[MIT](./LICENSE)
