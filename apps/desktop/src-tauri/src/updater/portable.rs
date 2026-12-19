//! Updates of the portable launcher (#961) happen in its own folder: its
//! own feed (`endpoint`, flat `{version, notes, pub_date, url, signature}`)
//! points at the portable zip, the plugin downloads and checks its
//! signature, and the exe from the zip takes the place of this one. The
//! installers' `latest.json` never lists the zip. The running exe can be
//! renamed but not deleted, so it becomes `<name>.exe.old` and goes at the
//! next start (`portable::prepare`).

use std::io::Read;
use std::path::{Path, PathBuf};

use crate::error::{AppError, AppResult};

/// The portable feed when the build sets none (desktop.yml sets
/// `TITAN_PORTABLE_UPDATER_ENDPOINT`; CI exports unset variables as "").
const DEFAULT_ENDPOINT: &str = "https://downloads.titan.tf/launcher/latest-portable.json";

pub fn endpoint() -> &'static str {
    option_env!("TITAN_PORTABLE_UPDATER_ENDPOINT")
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .unwrap_or(DEFAULT_ENDPOINT)
}
/// No launcher exe comes near this; a bigger entry is not ours.
const MAX_EXE: u64 = 256 * 1024 * 1024;

fn invalid(message: impl Into<String>) -> AppError {
    AppError::Updater(message.into())
}

/// The one exe at the top of the zip.
pub fn exe_from_zip(bytes: &[u8]) -> AppResult<Vec<u8>> {
    let mut archive = zip::ZipArchive::new(std::io::Cursor::new(bytes))?;
    let mut found = None;
    for index in 0..archive.len() {
        let entry = archive.by_index(index)?;
        let name = entry.name()?;
        if entry.is_file()
            && !name.contains(['/', '\\'])
            && name.to_ascii_lowercase().ends_with(".exe")
        {
            if found.is_some() {
                return Err(invalid("the update has more than one program in it"));
            }
            found = Some(index);
        }
    }
    let index = found.ok_or_else(|| invalid("the update has no program in it"))?;
    let entry = archive.by_index(index)?;
    if entry.size() > MAX_EXE {
        return Err(invalid("the update's program is too big"));
    }
    let mut exe = Vec::with_capacity(entry.size() as usize);
    entry.take(MAX_EXE).read_to_end(&mut exe)?;
    if !exe.starts_with(b"MZ") {
        return Err(invalid("the update's program is not a Windows program"));
    }
    Ok(exe)
}

fn sibling(exe: &Path, suffix: &str) -> PathBuf {
    let mut name = exe.as_os_str().to_owned();
    name.push(suffix);
    PathBuf::from(name)
}

/// Puts `new_exe` in place of `exe`; on failure the old exe stays.
pub fn swap(exe: &Path, new_exe: &[u8]) -> AppResult<()> {
    let staged = sibling(exe, ".new");
    std::fs::write(&staged, new_exe)?;
    let old = crate::portable::old_exe(exe);
    match std::fs::remove_file(&old) {
        Ok(()) => {}
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
        Err(e) => {
            let _ = std::fs::remove_file(&staged);
            return Err(e.into());
        }
    }
    if let Err(e) = std::fs::rename(exe, &old) {
        let _ = std::fs::remove_file(&staged);
        return Err(e.into());
    }
    if let Err(e) = std::fs::rename(&staged, exe) {
        let _ = std::fs::rename(&old, exe);
        let _ = std::fs::remove_file(&staged);
        return Err(e.into());
    }
    Ok(())
}

/// Replaces the running exe with the one in the downloaded zip.
pub fn install(zip_bytes: &[u8]) -> AppResult<()> {
    let exe = std::env::current_exe()?;
    swap(&exe, &exe_from_zip(zip_bytes)?)
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use super::*;

    fn zip_of(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut out = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        let options = zip::write::SimpleFileOptions::default();
        for (name, data) in files {
            out.start_file(*name, options).expect("file");
            out.write_all(data).expect("write");
        }
        out.finish().expect("finish").into_inner()
    }

    #[test]
    fn takes_the_one_exe_at_the_top() {
        let zip = zip_of(&[
            ("Titan Launcher.exe", b"MZ new"),
            ("portable", b""),
            ("README.txt", b"hi"),
        ]);
        assert_eq!(exe_from_zip(&zip).expect("exe"), b"MZ new");
    }

    #[test]
    fn refuses_zips_that_are_not_the_launcher() {
        assert!(exe_from_zip(b"not a zip").is_err());
        assert!(exe_from_zip(&zip_of(&[("README.txt", b"hi")])).is_err());
        assert!(exe_from_zip(&zip_of(&[("a.exe", b"MZ"), ("b.exe", b"MZ")])).is_err());
        assert!(exe_from_zip(&zip_of(&[("sub/a.exe", b"MZ")])).is_err());
        assert!(exe_from_zip(&zip_of(&[("a.exe", b"#!/bin/sh")])).is_err());
    }

    #[test]
    fn swaps_the_exe_and_keeps_the_old_one_aside() {
        let dir = tempfile::tempdir().expect("tempdir");
        let exe = dir.path().join("Titan Launcher.exe");
        std::fs::write(&exe, b"MZ old").expect("old");
        swap(&exe, b"MZ new").expect("swap");
        assert_eq!(std::fs::read(&exe).expect("exe"), b"MZ new");
        assert_eq!(std::fs::read(crate::portable::old_exe(&exe)).expect("old"), b"MZ old");
        assert!(!sibling(&exe, ".new").exists());
        // The next update replaces the leftover.
        swap(&exe, b"MZ newer").expect("swap again");
        assert_eq!(std::fs::read(&exe).expect("exe"), b"MZ newer");
        assert_eq!(std::fs::read(crate::portable::old_exe(&exe)).expect("old"), b"MZ new");
    }

    #[test]
    fn a_failed_swap_keeps_the_old_exe() {
        let dir = tempfile::tempdir().expect("tempdir");
        let exe = dir.path().join("missing.exe");
        assert!(swap(&exe, b"MZ new").is_err());
        assert!(!exe.exists());
        assert!(!sibling(&exe, ".new").exists());
    }
}
