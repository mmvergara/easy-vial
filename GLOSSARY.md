# Glossary

**Pad**: The USB macro pad easy-vial listens to, picked by device name. While the Daemon runs, the pad's keys no longer type into other apps. _Avoid_: keyboard, device (when you mean this specific pad).

**Slot**: A key code the Pad sends, paired with the script it runs. On a Vial pad the key code comes from the pad's keymap; otherwise it is Learned. Physical keys that send the same key code share one Slot. _Avoid_: binding, macro, key (when you mean the whole pairing).

**Layout**: The Pad's physical arrangement of keys and knobs, plus the keymap of what each sends, read from Vial firmware. _Avoid_: grid, matrix.

**Daemon**: The always-running background listener that runs a Slot's script when its key is pressed. It keeps running after the window is closed. _Avoid_: service, listener.

**Learn**: Adding a key by pressing it on the Pad, for pads whose Layout can't be read. Pressing a key also finds it on a drawn Layout. _Avoid_: record, bind.

**Lighting**: The Pad's built-in LEDs, controlled through its firmware. Turning Lighting off is saved on the Pad itself, so it stays off after unplugging or on another computer. _Avoid_: RGB, backlight, LEDs.

**Config**: Everything Easy Vial remembers: which Pad to use, every Slot, and the Pad's display and Lighting settings. It saves automatically. _Avoid_: profile, preset, backup, settings.

**Export**: Copying the whole Config as text, to keep or move to another computer. _Avoid_: backup, save.

**Import**: Replacing the whole Config with one pasted in, after checking it and its scripts. It never merges with the current Config. _Avoid_: restore, load, merge.
