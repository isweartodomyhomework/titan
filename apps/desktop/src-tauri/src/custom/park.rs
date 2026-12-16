//! Moves entries between `tf/custom` and `tf/custom_disabled`.

use std::path::{Path, PathBuf};

use super::{dirs_for, entry_files, entry_job_key, scan_dir};
use crate::error::{AppError, AppResult};
use crate::fsutil;
use crate::state::AppState;
use crate::tf2::Tf2Install;

/// Where a file was and where it is now.
type Move = (PathBuf, PathBuf);

/// Enabled entries with the files they hold (lowercase paths).
pub fn enabled_entries(tf2: &Tf2Install) -> Vec<(String, Vec<String>)> {
    scan_dir(&tf2.custom_dir, true)
        .into_iter()
        .map(|s| (s.entry.name, s.paths))
        .collect()
}

/// Moves `name` (and its VPK chunks) from one folder to the other. With
/// `rename`, a name that is taken there gets a number in front; else that is
/// an error. Returns the moves made.
pub fn move_entry(from: &Path, to: &Path, name: &str, rename: bool) -> AppResult<Vec<Move>> {
    let files: Vec<(PathBuf, String)> = entry_files(from, name)?
        .into_iter()
        .filter_map(|file| {
            let name = file.file_name()?.to_string_lossy().into_owned();
            Some((file, name))
        })
        .collect();
    std::fs::create_dir_all(to)?;
    let taken = |prefix: &str| {
        files
            .iter()
            .find(|(_, name)| to.join(format!("{prefix}{name}")).exists())
    };
    let mut prefix = String::new();
    if let Some((_, name)) = taken("") {
        prefix = (2..100)
            .map(|n| format!("{n} "))
            .find(|p| rename && taken(p).is_none())
            .ok_or_else(|| AppError::AlreadyExists(name.clone()))?;
    }
    let mut done: Vec<Move> = Vec::new();
    for (file, name) in &files {
        let target = to.join(format!("{prefix}{name}"));
        if let Err(e) = fsutil::rename_retry(file, &target) {
            put_back(&done);
            return Err(e);
        }
        done.push((file.clone(), target));
    }
    Ok(done)
}

fn put_back(moves: &[Move]) {
    for (from, to) in moves.iter().rev() {
        if let Err(e) = fsutil::rename_retry(to, from) {
            log::error!("could not move {} back: {e}", to.display());
        }
    }
}

/// Entries that were turned off, so a failed install can turn them on again.
pub struct Parked(Vec<Move>);

impl Parked {
    pub async fn undo(self) {
        if let Err(e) = tokio::task::spawn_blocking(move || put_back(&self.0)).await {
            log::error!("could not turn entries on again: {e}");
        }
    }
}

/// Turns entries off: all of them, or none when one can't be moved.
pub async fn turn_off(state: &AppState, tf2: &Tf2Install, names: &[String]) -> AppResult<Parked> {
    let mut parked = Parked(Vec::new());
    let (from, to) = dirs_for(tf2, true);
    for name in names {
        let moved = match state.begin_job(&entry_job_key(name)) {
            Ok(_guard) => {
                let (from, to, name) = (from.clone(), to.clone(), name.clone());
                tokio::task::spawn_blocking(move || move_entry(&from, &to, &name, true)).await?
            }
            Err(e) => Err(e),
        };
        match moved {
            Ok(moves) => parked.0.extend(moves),
            Err(e) => {
                parked.undo().await;
                return Err(e);
            }
        }
        log::info!("custom: {name} turned off");
    }
    Ok(parked)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_taken_name_gets_a_number_and_chunks_stay_together() {
        let dir = tempfile::tempdir().expect("tempdir");
        let (from, to) = (
            dir.path().join("custom"),
            dir.path().join("custom_disabled"),
        );
        for (root, name) in [
            (&from, "hud_dir.vpk"),
            (&from, "hud_000.vpk"),
            (&to, "hud_000.vpk"),
        ] {
            std::fs::create_dir_all(root).expect("mkdir");
            std::fs::write(root.join(name), name).expect("write");
        }
        assert!(matches!(
            move_entry(&from, &to, "hud_dir.vpk", false),
            Err(AppError::AlreadyExists(_))
        ));
        assert!(from.join("hud_dir.vpk").exists(), "nothing moved");

        let moves = move_entry(&from, &to, "hud_dir.vpk", true).expect("move");
        assert!(to.join("2 hud_dir.vpk").exists() && to.join("2 hud_000.vpk").exists());
        put_back(&moves);
        assert!(from.join("hud_dir.vpk").exists() && from.join("hud_000.vpk").exists());
        assert!(to.join("hud_000.vpk").exists(), "the older copy stays");
    }
}
