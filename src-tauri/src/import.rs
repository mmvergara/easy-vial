//! Checks a pasted Config before it replaces the current one.

use crate::config::{self, Config, Slot};
use crate::{daemon, device};
use serde::Serialize;
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{ErrorKind, Read};
use std::path::Path;

#[derive(Serialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    /// The script won't run until this is fixed.
    Error,
    /// The script runs, but maybe not the way you expect.
    Warning,
    /// Something Easy Vial changed or noticed; nothing to fix.
    Info,
}

#[derive(Serialize)]
pub struct Problem {
    level: Level,
    /// Key name the problem belongs to (e.g. "KEY_F13"); None for the Config as a whole.
    key: Option<String>,
    message: String,
    /// How to fix it, in a sentence.
    fix: Option<String>,
    /// A shell command that fixes it, for copying.
    command: Option<String>,
    /// Set when the script only needs `chmod +x`, so the app can do it for you.
    chmod: Option<String>,
}

#[derive(Serialize)]
pub struct Checked {
    /// The Config that Import would save; None when the text can't be imported at all.
    config: Option<Config>,
    problems: Vec<Problem>,
}

fn problem(level: Level, key: Option<&str>, message: impl Into<String>) -> Problem {
    Problem {
        level,
        key: key.map(String::from),
        message: message.into(),
        fix: None,
        command: None,
        chmod: None,
    }
}

impl Problem {
    fn fix(mut self, fix: impl Into<String>) -> Self {
        self.fix = Some(fix.into());
        self
    }
    fn command(mut self, command: String) -> Self {
        self.command = Some(command);
        self
    }
}

fn basename(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or(path)
}

/// Quotes a path for pasting into a shell.
fn quoted(path: &str) -> String {
    format!("'{}'", path.replace('\'', r"'\''"))
}

fn blocked(message: impl Into<String>, fix: &str) -> Checked {
    Checked {
        config: None,
        problems: vec![problem(Level::Error, None, message).fix(fix)],
    }
}

pub fn check(text: &str) -> Checked {
    if text.trim().is_empty() {
        return Checked { config: None, problems: vec![] };
    }
    let mut config: Config = match serde_json::from_str(text) {
        Ok(c) => c,
        Err(e) => {
            return blocked(
                format!("This isn't a valid Config: {e}"),
                "Paste the whole text from Copy config, starting with { and ending with }.",
            )
        }
    };
    if let Some(i) = config.slots.iter().position(|s| s.code.is_none()) {
        return blocked(
            format!("Entry {} in \"slots\" has no key code.", i + 1),
            "Every entry needs a \"code\" number. Remove that entry or add its code.",
        );
    }

    let mut problems = vec![];
    if device::matching_nodes(&config.device).is_empty() {
        problems.push(
            problem(Level::Warning, None, format!("No connected device named \"{}\".", config.device))
                .fix("Plug it in, or pick your pad from the device list after importing."),
        );
    }

    let home = config::home();
    let mut seen = HashSet::new();
    let mut slots: Vec<Slot> = vec![];
    for mut slot in config.slots {
        let code = slot.code.unwrap();
        let key = device::key_name(code);
        let key = Some(key.as_str());
        if !seen.insert(code) {
            let kept = slots.iter().find(|s| s.code == Some(code)).and_then(|s| s.script.as_deref());
            let kept = kept.map(basename).unwrap_or("no script");
            problems.push(
                problem(Level::Warning, key, format!("This key appears more than once; only the first ({kept}) is used."))
                    .fix("Remove the other entries for this key code."),
            );
            continue;
        }
        slot.script = slot.script.filter(|s| !s.trim().is_empty());
        if let Some(rest) = slot.script.as_deref().and_then(|s| s.strip_prefix("~/")) {
            let expanded = home.join(rest).to_string_lossy().into_owned();
            problems.push(problem(Level::Info, key, format!("~ was expanded to {}.", home.display())));
            slot.script = Some(expanded);
        }
        if let Some(script) = &slot.script {
            problems.extend(check_script(script, key));
        }
        slots.push(slot);
    }
    config.slots = slots;
    Checked { config: Some(config), problems }
}

/// What's wrong with a script path, if anything.
fn check_script(path: &str, key: Option<&str>) -> Option<Problem> {
    let name = basename(path);
    if !Path::new(path).is_absolute() {
        return Some(
            problem(Level::Error, key, format!("{path} is not a full path, so it won't run."))
                .fix("Use a full path that starts with /, like /home/you/scripts/script.sh."),
        );
    }
    let meta = match fs::metadata(path) {
        Ok(m) => m,
        Err(e) if e.kind() == ErrorKind::NotFound => {
            return Some(
                problem(Level::Error, key, format!("{path} doesn't exist."))
                    .fix("Create it, or fix the path. Paths from another computer often have a different /home/<name>."),
            )
        }
        Err(e) => {
            return Some(
                problem(Level::Error, key, format!("Can't reach {path}: {e}."))
                    .fix("Check that you can open the folders it's in."),
            )
        }
    };
    if meta.is_dir() {
        return Some(
            problem(Level::Error, key, format!("{path} is a folder, not a script."))
                .fix("Point it at a script file inside that folder."),
        );
    }
    let mut start = [0u8; 2];
    let Ok(read) = File::open(path).and_then(|mut f| f.read(&mut start)) else {
        return Some(
            problem(Level::Error, key, format!("You can't read {name}."))
                .fix("Give yourself read permission:")
                .command(format!("chmod u+r {}", quoted(path))),
        );
    };
    if !daemon::is_executable(path) {
        let mut p = problem(Level::Warning, key, format!("{name} isn't executable, so it runs with bash."))
            .fix("Make it executable so it runs with its own #! line:")
            .command(format!("chmod +x {}", quoted(path)));
        p.chmod = Some(path.into());
        return Some(p);
    }
    if read < 2 || &start != b"#!" {
        return Some(
            problem(Level::Warning, key, format!("{name} has no #! line, so it runs with sh."))
                .fix("Add #!/usr/bin/env bash as its first line."),
        );
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    fn levels(c: &Checked) -> Vec<(Level, String)> {
        c.problems.iter().map(|p| (p.level, p.message.clone())).collect()
    }

    fn config(slots: &str) -> String {
        format!(r#"{{"device":"No such pad","slots":[{slots}]}}"#)
    }

    #[test]
    fn rejects_bad_text_and_missing_codes() {
        assert!(check("not json").config.is_none());
        assert!(check(&config(r#"{"code":null,"script":"/x"}"#)).config.is_none());
        let empty = check("  ");
        assert!(empty.config.is_none() && empty.problems.is_empty());
    }

    #[test]
    fn reports_each_script_problem() {
        let dir = std::env::temp_dir().join(format!("easy-vial-import-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let write = |name: &str, body: &str, mode: u32| {
            let p = dir.join(name);
            fs::write(&p, body).unwrap();
            fs::set_permissions(&p, fs::Permissions::from_mode(mode)).unwrap();
            p.to_string_lossy().into_owned()
        };
        let good = write("good.sh", "#!/bin/sh\n", 0o755);
        let plain = write("plain.sh", "#!/bin/sh\n", 0o644);
        let bare = write("bare.sh", "echo hi\n", 0o755);
        let d = dir.to_string_lossy();
        let text = config(&format!(
            r#"{{"code":183,"script":"{good}"}},{{"code":184,"script":"{plain}"}},{{"code":185,"script":"{bare}"}},
               {{"code":186,"script":"{d}/missing.sh"}},{{"code":187,"script":"{d}"}},{{"code":188,"script":"rel.sh"}},
               {{"code":189,"script":""}},{{"code":183,"script":"{plain}"}}"#
        ));
        let c = check(&text);
        let found = levels(&c);
        let has = |level: Level, part: &str| found.iter().any(|(l, m)| *l == level && m.contains(part));
        assert!(has(Level::Warning, "No connected device"));
        assert!(has(Level::Warning, "plain.sh isn't executable"));
        assert!(has(Level::Warning, "bare.sh has no #! line"));
        assert!(has(Level::Error, "missing.sh doesn't exist"));
        assert!(has(Level::Error, "is a folder"));
        assert!(has(Level::Error, "rel.sh is not a full path"));
        assert!(has(Level::Warning, "only the first (good.sh)"));
        assert!(!found.iter().any(|(_, m)| m.contains("good.sh") && !m.contains("only the first")));
        let config = c.config.unwrap();
        assert_eq!(config.slots.len(), 7);
        assert_eq!(config.slots[6].script, None);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn expands_home() {
        let c = check(&config(r#"{"code":183,"script":"~/nope.sh"}"#));
        let script = c.config.unwrap().slots[0].script.clone().unwrap();
        assert_eq!(script, config::home().join("nope.sh").to_string_lossy());
        assert!(c.problems.iter().any(|p| p.level == Level::Info));
    }
}
