//! Reads a Vial pad's physical layout and keymap over raw HID, so the window can draw the
//! pad as it is and know which key code each physical key sends without Learning it.

use crate::device;
use crate::rawhid::{REPORT_LEN, request};
use serde::Serialize;
use serde_json::Value;
use std::fs::File;

const VIA_GET_KEYBOARD_VALUE: u8 = 0x02;
const VIA_LAYOUT_OPTIONS: u8 = 0x02;
const VIA_GET_KEYCODE: u8 = 0x04;
const VIAL_PREFIX: u8 = 0xFE;
const VIAL_GET_SIZE: u8 = 0x01;
const VIAL_GET_DEFINITION: u8 = 0x02;
const VIAL_GET_ENCODER: u8 = 0x03;
/// Definitions are a few KB; anything far larger means a confused reply.
const MAX_DEFINITION: usize = 1 << 20;

/// Where a key sits on the pad (in key units, as in the Vial definition) and what it sends.
#[derive(Serialize, Debug)]
pub struct PadKey {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    /// Rotation in degrees around (rx, ry).
    pub r: f32,
    pub rx: f32,
    pub ry: f32,
    #[serde(flatten)]
    pub position: Position,
    /// QMK keycode on the base layer.
    pub keycode: u16,
    /// evdev key code the pad sends for it; None when it isn't a plain key (layer key, macro…).
    pub code: Option<u16>,
    pub name: Option<String>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Position {
    Key { row: u8, col: u8 },
    /// One turning direction of a knob (encoder).
    Knob { index: u8, clockwise: bool },
}

#[derive(Serialize, Debug)]
pub struct Layout {
    pub name: String,
    pub keys: Vec<PadKey>,
}

/// Reads the layout from a pad running Vial firmware.
pub fn read(file: &mut File) -> Result<Layout, String> {
    let definition = definition(file)?;
    let options = request(file, &[VIA_GET_KEYBOARD_VALUE, VIA_LAYOUT_OPTIONS])
        .map(|r| u32::from_be_bytes([r[2], r[3], r[4], r[5]]))
        .unwrap_or(0);
    let mut keys = parse_layout(&definition, options)?;
    for key in &mut keys {
        key.keycode = match key.position {
            Position::Key { row, col } => {
                let r = request(file, &[VIA_GET_KEYCODE, 0, row, col])?;
                u16::from_be_bytes([r[4], r[5]])
            }
            Position::Knob { index, clockwise } => {
                let r = request(file, &[VIAL_PREFIX, VIAL_GET_ENCODER, 0, index])?;
                let i = if clockwise { 2 } else { 0 };
                u16::from_be_bytes([r[i], r[i + 1]])
            }
        };
        key.code = evdev_code(key.keycode);
        key.name = key.code.map(device::key_name);
    }
    Ok(Layout {
        name: definition["name"].as_str().unwrap_or("Pad").into(),
        keys,
    })
}

/// Downloads and unpacks the pad's Vial definition (an xz-compressed vial.json).
fn definition(file: &mut File) -> Result<Value, String> {
    let reply = request(file, &[VIAL_PREFIX, VIAL_GET_SIZE])?;
    let size = u32::from_le_bytes([reply[0], reply[1], reply[2], reply[3]]) as usize;
    if size == 0 || size > MAX_DEFINITION {
        return Err("This pad has no Vial layout".into());
    }
    let mut data = Vec::with_capacity(size + REPORT_LEN);
    let mut block: u32 = 0;
    while data.len() < size {
        let mut cmd = vec![VIAL_PREFIX, VIAL_GET_DEFINITION];
        cmd.extend(block.to_le_bytes());
        data.extend(request(file, &cmd)?);
        block += 1;
    }
    data.truncate(size);
    let mut json = Vec::new();
    let unpacked = if data.starts_with(b"\xFD7zXZ") {
        lzma_rs::xz_decompress(&mut data.as_slice(), &mut json)
    } else {
        lzma_rs::lzma_decompress(&mut data.as_slice(), &mut json)
    };
    unpacked.map_err(|e| format!("Could not unpack the pad's layout: {e}"))?;
    serde_json::from_slice(&json).map_err(|e| format!("Could not read the pad's layout: {e}"))
}

/// KLE legend order per alignment ("a"): raw legend index -> legend position.
const LABEL_MAP: [[i8; 12]; 8] = [
    [0, 6, 2, 8, 9, 11, 3, 5, 1, 4, 7, 10],
    [1, 7, -1, -1, 9, 11, 4, -1, -1, -1, -1, 10],
    [3, -1, 5, -1, 9, 11, -1, -1, 4, -1, -1, 10],
    [4, -1, -1, -1, 9, 11, -1, -1, -1, -1, -1, 10],
    [0, 6, 2, 8, 10, -1, 3, 5, 1, 4, 7, -1],
    [1, 7, -1, -1, 10, -1, 4, -1, -1, -1, -1, -1],
    [3, -1, 5, -1, 10, -1, -1, -1, 4, -1, -1, -1],
    [4, -1, -1, -1, 10, -1, -1, -1, -1, -1, -1, -1],
];

fn pair(label: &str) -> Option<(u8, u8)> {
    let (a, b) = label.split_once(',')?;
    Some((a.trim().parse().ok()?, b.trim().parse().ok()?))
}

/// The selected choice of each layout option, decoded from VIA's packed value.
fn option_choices(labels: &[Value], packed: u32) -> Vec<u32> {
    let mut choices = vec![0; labels.len()];
    let mut shift = 0;
    // The last option sits in the lowest bits.
    for (i, label) in labels.iter().enumerate().rev() {
        let bits = match label.as_array() {
            // [title, choice, choice, …]
            Some(list) => (list.len().saturating_sub(1) as u32).next_power_of_two().trailing_zeros(),
            None => 1,
        };
        if shift < 32 {
            choices[i] = (packed >> shift) & ((1u32 << bits) - 1);
        }
        shift += bits;
    }
    choices
}

/// Walks the definition's KLE keymap into positioned keys (keycodes not filled in yet).
fn parse_layout(definition: &Value, options: u32) -> Result<Vec<PadKey>, String> {
    let layouts = &definition["layouts"];
    let rows = layouts["keymap"].as_array().ok_or("The pad's layout has no keymap")?;
    let choices = option_choices(layouts["labels"].as_array().map_or(&[], |v| v), options);

    let (mut x, mut y, mut w, mut h) = (0f32, 0f32, 1f32, 1f32);
    let (mut r, mut rx, mut ry) = (0f32, 0f32, 0f32);
    let mut align = 4usize;
    let mut decal = false;
    let mut keys = Vec::new();

    for row in rows.iter().filter_map(Value::as_array) {
        for item in row {
            if let Some(props) = item.as_object() {
                let num = |k: &str| props.get(k).and_then(Value::as_f64).map(|v| v as f32);
                if let Some(v) = num("r") {
                    r = v;
                }
                if let Some(v) = num("rx") {
                    rx = v;
                    (x, y) = (rx, ry);
                }
                if let Some(v) = num("ry") {
                    ry = v;
                    (x, y) = (rx, ry);
                }
                x += num("x").unwrap_or(0.0);
                y += num("y").unwrap_or(0.0);
                w = num("w").unwrap_or(w);
                h = num("h").unwrap_or(h);
                if let Some(v) = num("a") {
                    align = (v as usize).min(7);
                }
                decal = props.get("d").and_then(Value::as_bool).unwrap_or(false);
                continue;
            }
            let Some(text) = item.as_str() else { continue };
            let mut labels: [&str; 12] = [""; 12];
            for (raw, label) in text.split('\n').take(12).enumerate() {
                if let Ok(pos) = usize::try_from(LABEL_MAP[align][raw]) {
                    labels[pos] = label;
                }
            }
            let visible = pair(labels[8])
                .is_none_or(|(group, choice)| choices.get(group as usize).copied().unwrap_or(0) == choice as u32);
            if let (false, true, Some((a, b))) = (decal, visible, pair(labels[0])) {
                let position = if labels[4] == "e" {
                    Position::Knob { index: a, clockwise: b == 1 }
                } else {
                    Position::Key { row: a, col: b }
                };
                keys.push(PadKey { x, y, w, h, r, rx, ry, position, keycode: 0, code: None, name: None });
            }
            x += w;
            (w, h, decal) = (1.0, 1.0, false);
        }
        y += 1.0;
        x = rx;
    }
    Ok(normalize(keys))
}

/// Shifts keys so the layout starts at (0, 0); hidden layout options can leave a gap.
fn normalize(mut keys: Vec<PadKey>) -> Vec<PadKey> {
    let unrotated = || keys.iter().filter(|k| k.r == 0.0);
    let min_x = unrotated().map(|k| k.x).fold(f32::INFINITY, f32::min);
    let min_y = unrotated().map(|k| k.y).fold(f32::INFINITY, f32::min);
    if min_x.is_finite() && min_y.is_finite() {
        for k in &mut keys {
            k.x -= min_x;
            k.y -= min_y;
            k.rx -= min_x;
            k.ry -= min_y;
        }
    }
    keys
}

/// HID keyboard usage -> Linux key code (from the kernel's hid-input.c); 0 means none.
#[rustfmt::skip]
const HID_KEYBOARD: [u16; 256] = [
      0,  0,  0,  0, 30, 48, 46, 32, 18, 33, 34, 35, 23, 36, 37, 38,
     50, 49, 24, 25, 16, 19, 31, 20, 22, 47, 17, 45, 21, 44,  2,  3,
      4,  5,  6,  7,  8,  9, 10, 11, 28,  1, 14, 15, 57, 12, 13, 26,
     27, 43, 43, 39, 40, 41, 51, 52, 53, 58, 59, 60, 61, 62, 63, 64,
     65, 66, 67, 68, 87, 88, 99, 70,119,110,102,104,111,107,109,106,
    105,108,103, 69, 98, 55, 74, 78, 96, 79, 80, 81, 75, 76, 77, 71,
     72, 73, 82, 83, 86,127,116,117,183,184,185,186,187,188,189,190,
    191,192,193,194,134,138,130,132,128,129,131,137,133,135,136,113,
    115,114,  0,  0,  0,121,  0, 89, 93,124, 92, 94, 95,  0,  0,  0,
    122,123, 90, 91, 85,  0,  0,  0,  0,  0,  0,  0,111,  0,  0,  0,
      0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,
      0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,
      0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,
      0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,
     29, 42, 56,125, 97, 54,100,126,  0,  0,  0,  0,  0,  0,  0,  0,
      0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,
];

/// QMK system and media keycodes 0xA5..=0xBE -> Linux key code.
#[rustfmt::skip]
const QMK_MEDIA: [u16; 26] = [
    116, 142, 143,                     // power, sleep, wake
    113, 115, 114,                     // mute, volume up, volume down
    163, 165, 166, 164, 171, 161,      // next, previous, stop, play/pause, media select, eject
    155, 140, 144,                     // mail, calculator, my computer
    217, 172, 158, 159, 128, 173, 156, // browser search, home, back, forward, stop, refresh, favorites
    208, 168,                          // fast forward, rewind
    225, 224,                          // brightness up, down
];

/// The evdev key code a QMK keycode makes the pad send, when it's a plain (or modded) key.
pub fn evdev_code(keycode: u16) -> Option<u16> {
    let basic = match keycode {
        0x0000..=0x00FF => keycode,
        // Modifier + key (e.g. Ctrl+C): the key's own code is what reaches the daemon.
        0x0100..=0x1FFF => keycode & 0xFF,
        _ => return None,
    } as usize;
    let code = match basic {
        0xA5..=0xBE => QMK_MEDIA[basic - 0xA5],
        0x04..=0xA4 | 0xE0..=0xE7 => HID_KEYBOARD[basic],
        _ => 0,
    };
    (code != 0).then_some(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_keycodes() {
        assert_eq!(evdev_code(0x04), Some(30)); // A
        assert_eq!(evdev_code(0x61), Some(73)); // KP9
        assert_eq!(evdev_code(0xA9), Some(115)); // volume up
        assert_eq!(evdev_code(0x0106), Some(46)); // Ctrl+C -> C
        assert_eq!(evdev_code(0x0000), None);
        assert_eq!(evdev_code(0x0001), None);
        assert_eq!(evdev_code(0x5220), None); // layer key
    }

    #[test]
    fn parses_knobs_and_keys() {
        // The P9v2's layout: three knobs above a 3x3 grid.
        let def: Value = serde_json::from_str(r#"{"layouts": {"labels": ["Encoder 1", "Encoder 2", "Encoder 3"], "keymap": [
            ["0,0\n\n\n0,0\n\n\n\n\n\ne", "0,1\n\n\n0,0\n\n\n\n\n\ne", {"x": 0.25}, "1,0\n\n\n1,0\n\n\n\n\n\ne", "1,1\n\n\n1,0\n\n\n\n\n\ne", {"x": 0.25}, "2,0\n\n\n2,0\n\n\n\n\n\ne", "2,1\n\n\n2,0\n\n\n\n\n\ne"],
            [{"y": 0.25, "x": 1.75}, "0,0\n\n\n\n\n\n\n\n\ne0", "0,1\n\n\n\n\n\n\n\n\ne1", "0,2\n\n\n\n\n\n\n\n\ne2"],
            [{"x": 1.75}, "1,0", "1,1", "1,2"],
            [{"x": 1.75}, "2,0", "2,1", "2,2"]]}}"#).unwrap();
        let keys = parse_layout(&def, 0).unwrap();
        assert_eq!(keys.len(), 15);
        assert_eq!(keys[1].position, Position::Knob { index: 0, clockwise: true });
        assert_eq!((keys[2].x, keys[2].y), (2.25, 0.0));
        assert_eq!(keys[6].position, Position::Key { row: 0, col: 0 });
        assert_eq!((keys[6].x, keys[6].y), (1.75, 1.25));
        assert_eq!((keys[14].x, keys[14].y), (3.75, 3.25));
        // Turning "Encoder 1" on (lowest-but-two bit is its choice) hides its choice-0 keys.
        assert_eq!(parse_layout(&def, 0b100).unwrap().len(), 13);
    }
}
