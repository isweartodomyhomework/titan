//! macOS: the app folder takes the new name after an update (issue #723).
//!
//! The launcher was called Titan Desktop until 0.2.5. The updater swaps the
//! bundle in place, so an updated Mac still has `Titan Desktop.app`, and the
//! Dock, Finder and Spotlight go by that name. Before the window opens, the
//! bundle moves next to itself as `Titan Launcher.app` and starts from there.
//! The identifier stays the same, so settings, sign-in and Dock icons do too.
//! When the move isn't possible (no write access, a Mac that runs the app from
//! a read-only copy, or a second copy with the new name), it keeps the old one.

#[cfg(any(target_os = "macos", test))]
use std::path::{Path, PathBuf};

#[cfg(any(target_os = "macos", test))]
const OLD_BUNDLE: &str = "Titan Desktop.app";
#[cfg(any(target_os = "macos", test))]
const NEW_BUNDLE: &str = "Titan Launcher.app";

/// The bundle `exe` runs from and its new place, when it has the old name.
#[cfg(any(target_os = "macos", test))]
fn renamed(exe: &Path) -> Option<(PathBuf, PathBuf)> {
    let contents = exe.parent().filter(|dir| dir.ends_with("Contents/MacOS"))?;
    let bundle = contents.parent()?.parent()?;
    if bundle.file_name()? != OLD_BUNDLE {
        return None;
    }
    Some((bundle.to_path_buf(), bundle.with_file_name(NEW_BUNDLE)))
}

/// Moves the bundle and starts it with `start`; true when the new one runs.
/// Puts the old name back when it doesn't start.
#[cfg(any(target_os = "macos", test))]
fn adopt(exe: &Path, start: impl FnOnce(&Path) -> bool) -> bool {
    let Some((old, new)) = renamed(exe) else {
        return false;
    };
    if new.symlink_metadata().is_ok() || std::fs::rename(&old, &new).is_err() {
        return false;
    }
    if start(&new) {
        return true;
    }
    let _ = std::fs::rename(&new, &old);
    false
}

/// Call before anything else starts: on true this process must end.
#[cfg(target_os = "macos")]
pub fn moved_to_new_name() -> bool {
    let Ok(exe) = tauri::utils::platform::current_exe() else {
        return false;
    };
    adopt(&exe, |bundle| {
        std::process::Command::new("/usr/bin/open")
            .arg("-n")
            .arg(bundle)
            .arg("--args")
            .args(std::env::args_os().skip(1))
            .status()
            .is_ok_and(|status| status.success())
    })
}

#[cfg(not(target_os = "macos"))]
pub fn moved_to_new_name() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(dir: &Path, name: &str) -> PathBuf {
        let macos = dir.join(name).join("Contents/MacOS");
        std::fs::create_dir_all(&macos).unwrap();
        let exe = macos.join("titan-desktop");
        std::fs::write(&exe, name).unwrap();
        exe
    }

    #[test]
    fn an_updated_app_moves_to_the_new_name() {
        let tmp = tempfile::tempdir().unwrap();
        let exe = app(tmp.path(), OLD_BUNDLE);
        let new = tmp.path().join(NEW_BUNDLE);
        assert!(adopt(&exe, |bundle| bundle == new));
        assert!(new.join("Contents/MacOS/titan-desktop").is_file());
        assert!(!tmp.path().join(OLD_BUNDLE).exists());
    }

    #[test]
    fn the_old_name_comes_back_when_the_new_one_does_not_start() {
        let tmp = tempfile::tempdir().unwrap();
        let exe = app(tmp.path(), OLD_BUNDLE);
        assert!(!adopt(&exe, |_| false));
        assert!(exe.is_file());
        assert!(!tmp.path().join(NEW_BUNDLE).exists());
    }

    #[test]
    fn a_second_copy_with_the_new_name_is_left_alone() {
        let tmp = tempfile::tempdir().unwrap();
        let exe = app(tmp.path(), OLD_BUNDLE);
        let other = app(tmp.path(), NEW_BUNDLE);
        assert!(!adopt(&exe, |_| panic!("must not start")));
        assert!(exe.is_file());
        assert_eq!(std::fs::read_to_string(other).unwrap(), NEW_BUNDLE);
    }

    #[test]
    fn other_names_and_places_are_not_touched() {
        let tmp = tempfile::tempdir().unwrap();
        for name in [NEW_BUNDLE, "My Titan.app"] {
            assert_eq!(renamed(&app(tmp.path(), name)), None);
        }
        assert_eq!(renamed(&tmp.path().join(OLD_BUNDLE).join("titan-desktop")), None);
    }
}
