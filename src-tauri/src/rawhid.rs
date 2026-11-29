//! Vial's raw HID interface: one 32-byte command, one 32-byte reply.

use std::fs::{self, File, OpenOptions};
use std::ops::{Deref, DerefMut};
use std::io::{ErrorKind, Read, Write};
use std::os::fd::AsRawFd;
use std::os::unix::fs::OpenOptionsExt;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

pub const REPORT_LEN: usize = 32;
/// Usage page 0xFF60, usage 0x61: the VIA/Vial raw HID interface.
const RAW_HID_USAGE: [u8; 5] = [0x06, 0x60, 0xff, 0x09, 0x61];
const TIMEOUT: Duration = Duration::from_millis(500);

/// Finds the raw HID node of the USB device with this vendor/product (hex, as in sysfs).
pub fn find(vendor: &str, product: &str) -> Option<PathBuf> {
    // HID_ID looks like "0003:00008085:00008009".
    let id = format!(":0000{}:0000{}", vendor, product).to_uppercase();
    fs::read_dir("/sys/class/hidraw").ok()?.flatten().find_map(|e| {
        let dev = e.path().join("device");
        let uevent = fs::read_to_string(dev.join("uevent")).ok()?;
        let descriptor = fs::read(dev.join("report_descriptor")).ok()?;
        (uevent.lines().any(|l| l.starts_with("HID_ID=") && l.to_uppercase().ends_with(&id))
            && descriptor.starts_with(&RAW_HID_USAGE))
        .then(|| PathBuf::from("/dev").join(e.file_name()))
    })
}

/// The pad sends every reply to all open handles, so two exchanges at once (state polling,
/// layout reads, Lighting) would read each other's replies. Only one Pad is open at a time.
static IN_USE: Mutex<()> = Mutex::new(());

/// An open raw HID node, held exclusively within this process until dropped.
pub struct Pad {
    file: File,
    _lock: MutexGuard<'static, ()>,
}

impl Deref for Pad {
    type Target = File;
    fn deref(&self) -> &File {
        &self.file
    }
}

impl DerefMut for Pad {
    fn deref_mut(&mut self) -> &mut File {
        &mut self.file
    }
}

/// Opens the node, waiting for any other exchange in this process to finish first.
pub fn open(path: &PathBuf) -> std::io::Result<Pad> {
    let lock = IN_USE.lock().unwrap_or_else(|e| e.into_inner());
    let file = OpenOptions::new()
        .read(true)
        .write(true)
        .custom_flags(libc::O_NONBLOCK)
        .open(path)?;
    Ok(Pad { file, _lock: lock })
}

/// Sends one command and waits for the pad's reply.
pub fn request(file: &mut File, cmd: &[u8]) -> Result<[u8; REPORT_LEN], String> {
    // Leading 0 is the report ID.
    let mut out = [0u8; REPORT_LEN + 1];
    out[1..=cmd.len()].copy_from_slice(cmd);
    // Drop replies left over from another program's (or a timed-out) exchange,
    // so the next read is the answer to this command.
    let mut stale = [0u8; REPORT_LEN];
    while file.read(&mut stale).is_ok_and(|n| n > 0) {}
    file.write_all(&out).map_err(|e| e.to_string())?;
    let mut reply = [0u8; REPORT_LEN];
    let deadline = Instant::now() + TIMEOUT;
    loop {
        match file.read(&mut reply) {
            Ok(_) => return Ok(reply),
            Err(e) if e.kind() == ErrorKind::WouldBlock => {}
            Err(e) => return Err(e.to_string()),
        }
        let left = deadline.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return Err("The pad did not answer".into());
        }
        // Sleep until the reply arrives (or the time is up).
        let mut pfd = libc::pollfd { fd: file.as_raw_fd(), events: libc::POLLIN, revents: 0 };
        unsafe { libc::poll(&mut pfd, 1, left.as_millis() as libc::c_int) };
    }
}
