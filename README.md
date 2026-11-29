<p align="center"><img src="assets/logo-mark.svg" alt="Easy Vial logo" width="112"></p>

# Easy Vial

Run a script from each key of a USB macro pad on Linux.

Easy Vial is a small Tauri app with two parts:

- **Window**: your pad drawn as it really is (keys and knobs, read from its Vial firmware). Click a key, pick a script, test it. Pads without Vial get a list of keys you add by pressing them.
- **Daemon** (`easy-vial --daemon`): runs in the background, grabs the pad exclusively (its keys stop typing into other apps) and runs the matching script on each key press. It keeps running after you close the window and picks up config changes live.

Defaults to the "Pabile P9v2 Macro Pad"; pick any other input device from the dropdown.

## Install

Download the latest `.deb` or AppImage from [Releases](https://github.com/mmvergara/easy-vial/releases).

```sh
sudo apt install ./easy-vial_*_amd64.deb
```

## Setup

1. **Access**: if the pad shows "No access", click **Grant access**. It installs udev rules (`/etc/udev/rules.d/70-easy-vial.rules`) through a password prompt so the pad and its Lighting are usable without sudo.
2. **Daemon**: click **Start daemon**, and turn on **Start on login** to add it to `~/.config/autostart`.
3. **Keys**: click a key on the drawn pad (or **Find a key by pressing it**), then **Choose script**. On pads without Vial, click **Add key** and press it first. Keys that send the same key code (e.g. two knobs both set to Volume up) share a script; give them different keys in Vial to tell them apart. Non-executable scripts run with `bash` (or let easy-vial `chmod +x` them).
4. **Lighting** (Vial pads with VialRGB): flip the **Lighting** switch next to the device dropdown. It is saved on the pad, so it stays off after unplugging; turning it back on restores the previous effect.

Config: `~/.config/easy-vial/config.json`. Daemon log: `~/.cache/easy-vial/daemon.log`.

## Develop

Needs Node, pnpm, Rust and the [Tauri Linux prerequisites](https://tauri.app/start/prerequisites/#linux).

```sh
make install   # pnpm install
make dev       # run the app (closes any running window; the daemon keeps running)
make dev-mcp   # same, plus a tauri-plugin-mcp socket so AI agents can drive the window (see .mcp.json);
               # needs: sudo apt install libpipewire-0.3-dev libclang-dev libgbm-dev
make build     # bump patch version, build the .deb and install it locally
make release   # bump patch version, commit, tag, push; CI publishes the release
```

## License

MIT
