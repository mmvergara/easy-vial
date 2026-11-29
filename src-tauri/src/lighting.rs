//! Pad Lighting over Vial's raw HID interface (VialRGB).

use crate::rawhid::request;
use serde::{Deserialize, Serialize};
use std::fs::File;

const LIGHTING_SET_VALUE: u8 = 0x07;
const LIGHTING_GET_VALUE: u8 = 0x08;
const LIGHTING_SAVE: u8 = 0x09;
const VIALRGB_GET_INFO: u8 = 0x40;
const VIALRGB_MODE: u8 = 0x41;

const MODE_OFF: u16 = 0;
const MODE_SOLID_COLOR: u16 = 2;

/// A VialRGB effect with its settings.
#[derive(Serialize, Deserialize, Clone, Copy, Debug)]
pub struct Effect {
    pub mode: u16,
    pub speed: u8,
    pub hue: u8,
    pub sat: u8,
    pub val: u8,
}

/// Whether the pad's firmware has VialRGB.
pub fn supported(file: &mut File) -> bool {
    request(file, &[LIGHTING_GET_VALUE, VIALRGB_GET_INFO])
        .is_ok_and(|r| r[..4] == [LIGHTING_GET_VALUE, VIALRGB_GET_INFO, 1, 0])
}

pub fn get(file: &mut File) -> Result<Effect, String> {
    let r = request(file, &[LIGHTING_GET_VALUE, VIALRGB_MODE])?;
    if r[..2] != [LIGHTING_GET_VALUE, VIALRGB_MODE] {
        return Err("Unexpected reply from the pad".into());
    }
    Ok(Effect {
        mode: u16::from_le_bytes([r[2], r[3]]),
        speed: r[4],
        hue: r[5],
        sat: r[6],
        val: r[7],
    })
}

/// Applies the effect and saves it on the pad, so it survives unplugging.
pub fn set(file: &mut File, e: Effect) -> Result<(), String> {
    let [lo, hi] = e.mode.to_le_bytes();
    request(
        file,
        &[LIGHTING_SET_VALUE, VIALRGB_MODE, lo, hi, e.speed, e.hue, e.sat, e.val],
    )?;
    request(file, &[LIGHTING_SAVE])?;
    Ok(())
}

pub fn is_on(e: &Effect) -> bool {
    e.mode != MODE_OFF
}

pub fn off(current: Effect) -> Effect {
    Effect { mode: MODE_OFF, ..current }
}

/// What to turn back on when no previous effect was remembered.
pub fn fallback(current: Effect) -> Effect {
    Effect { mode: MODE_SOLID_COLOR, ..current }
}
