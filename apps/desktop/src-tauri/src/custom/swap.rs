//! One HUD out, another one in: all of it, or nothing. The moves are written
//! down before the first one, so a swap that a crash or a power cut stopped
//! halfway is put right the next time the launcher starts or lists the HUDs.
//! Entries only ever move between `tf/custom` and `tf/custom_disabled`;
//! nothing here deletes one.

use std::collections::HashSet;
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::entry_files;
use super::park::entry_job_key;
use crate::error::{AppError, AppResult};
use crate::fsutil;
use crate::state::{AppState, JobGuard, JOB_SWAP};
use crate::steam::running::{check_closed, Running};
use crate::tf2::{is_plain_name, Tf2Install};

/// What takes the place of the entries that are parked.
pub enum Incoming {
    Nothing,
    /// This entry of `tf/custom_disabled`.
    Parked(String),
    /// A download that the caller moves to `tf/custom` under this name.
    Download(String),
}

/// One file or folder that moves.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
struct Step {
    /// Out of `tf/custom`; else into it.
    park: bool,
    from: String,
    to: String,
}

impl Step {
    fn paths(&self, tf2: &Tf2Install) -> (PathBuf, PathBuf) {
        let (custom, disabled) = (&tf2.custom_dir, tf2.disabled_dir());
        if self.park {
            (custom.join(&self.from), disabled.join(&self.to))
        } else {
            (disabled.join(&self.from), custom.join(&self.to))
        }
    }

    fn is_made(&self, tf2: &Tf2Install) -> bool {
        let (from, to) = self.paths(tf2);
        !exists(&from) && exists(&to)
    }
}

/// Links count as they are, also when they lead nowhere.
fn exists(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok()
}

/// The note in `tf/titan_staging`, there only while a swap is going on.
#[derive(Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
struct Journal {
    steps: Vec<Step>,
    /// The download that has to be in `tf/custom` for the swap to be done.
    download: Option<String>,
}

impl Journal {
    fn path(tf2: &Tf2Install) -> PathBuf {
        tf2.staging_dir().join("hud-swap.json")
    }

    fn write(&self, tf2: &Tf2Install) -> AppResult<()> {
        std::fs::create_dir_all(tf2.staging_dir())?;
        let path = Self::path(tf2);
        let tmp = path.with_extension("tmp");
        let mut file = std::fs::File::create(&tmp)?;
        file.write_all(&serde_json::to_vec(self)?)?;
        file.sync_all()?;
        drop(file);
        fsutil::rename_retry(&tmp, &path)
    }

    /// `None` when no swap was cut off.
    fn read(tf2: &Tf2Install) -> AppResult<Option<Self>> {
        let bytes = match std::fs::read(Self::path(tf2)) {
            Ok(bytes) => bytes,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
            Err(e) => return Err(e.into()),
        };
        let journal = serde_json::from_slice::<Self>(&bytes).ok().filter(|j| {
            let mut names = j.steps.iter().flat_map(|s| [&s.from, &s.to]).chain(&j.download);
            names.all(|name| is_plain_name(name))
        });
        if journal.is_none() {
            // Every HUD is still in one of the two folders, and listed.
            log::error!("huds: the note about a swap can't be read, leaving the HUDs as they are");
            Self::remove(tf2)?;
        }
        Ok(journal)
    }

    fn remove(tf2: &Tf2Install) -> AppResult<()> {
        fsutil::remove_file(&Self::path(tf2))
    }

    /// The moves are made in order, so the last one says it. An earlier one
    /// can look open when the HUD that came in has the same name.
    fn is_done(&self, tf2: &Tf2Install) -> bool {
        self.steps.last().is_none_or(|s| s.is_made(tf2))
            && self.download.as_ref().is_none_or(|name| exists(&tf2.custom_dir.join(name)))
    }

    fn make(&self, tf2: &Tf2Install) -> AppResult<()> {
        std::fs::create_dir_all(&tf2.custom_dir)?;
        std::fs::create_dir_all(tf2.disabled_dir())?;
        for step in &self.steps {
            let (from, to) = step.paths(tf2);
            // A rename would put a file over another one.
            if exists(&to) {
                return Err(AppError::AlreadyExists(step.to.clone()));
            }
            fsutil::rename_retry(&from, &to)?;
        }
        Ok(())
    }

    /// Puts everything back. The note stays when something can't be moved
    /// now, so it is tried again later.
    fn undo(&self, tf2: &Tf2Install) -> AppResult<()> {
        let mut failed = None;
        for step in self.steps.iter().rev().filter(|s| s.is_made(tf2)) {
            let (from, to) = step.paths(tf2);
            if let Err(e) = fsutil::rename_retry(&to, &from) {
                log::error!("huds: could not move {} back: {e}", to.display());
                failed = Some(e);
            }
        }
        match failed {
            Some(e) => Err(e),
            None => Self::remove(tf2),
        }
    }
}

/// The moves for a swap, with no name used twice. A parked entry gets a
/// number in front when its name is taken in `tf/custom_disabled`.
fn plan(tf2: &Tf2Install, park: &[String], incoming: &Incoming) -> AppResult<Journal> {
    let disabled = tf2.disabled_dir();
    let names = |dir: &Path, entry: &str| -> AppResult<Vec<String>> {
        let files = entry_files(dir, entry)?;
        let names = files.iter().filter_map(|f| f.file_name());
        Ok(names.map(|n| n.to_string_lossy().into_owned()).collect())
    };
    let mut journal = Journal::default();
    let mut claimed = HashSet::new();
    for entry in park {
        let files = names(&tf2.custom_dir, entry)?;
        let free = |prefix: &String| {
            files.iter().all(|name| {
                let name = format!("{prefix}{name}");
                !claimed.contains(&name.to_lowercase()) && !exists(&disabled.join(name))
            })
        };
        let prefix = std::iter::once(String::new())
            .chain((2..100).map(|n| format!("{n} ")))
            .find(free)
            .ok_or_else(|| AppError::AlreadyExists(entry.clone()))?;
        for from in files {
            let to = format!("{prefix}{from}");
            claimed.insert(to.to_lowercase());
            journal.steps.push(Step { park: true, from, to });
        }
    }
    match incoming {
        Incoming::Nothing => {}
        Incoming::Download(name) => journal.download = Some(name.clone()),
        Incoming::Parked(entry) => {
            for name in names(&disabled, entry)? {
                let leaves = |s: &Step| s.park && s.from.to_lowercase() == name.to_lowercase();
                if exists(&tf2.custom_dir.join(&name)) && !journal.steps.iter().any(leaves) {
                    return Err(AppError::AlreadyExists(name));
                }
                journal.steps.push(Step { park: false, from: name.clone(), to: name });
            }
        }
    }
    Ok(journal)
}

/// A swap whose moves are made. [`Swap::finish`] keeps it, [`Swap::undo`]
/// takes it back; a launcher that dies in between leaves it to [`recover`].
pub struct Swap<'a> {
    tf2: Tf2Install,
    journal: Journal,
    _guards: Vec<JobGuard<'a>>,
}

impl<'a> Swap<'a> {
    /// Refuses while TF2 runs. On an error nothing has changed.
    pub async fn start(
        state: &'a AppState,
        tf2: &Tf2Install,
        running: Running,
        park: &[String],
        incoming: Incoming,
    ) -> AppResult<Swap<'a>> {
        let mut guards = vec![state.begin_job(JOB_SWAP)?];
        // A set: an older copy with the same name may be the one coming back.
        let mut keys: HashSet<String> = park.iter().map(|name| entry_job_key(name)).collect();
        if let Incoming::Parked(name) = &incoming {
            keys.insert(entry_job_key(name));
        }
        for key in keys {
            guards.push(state.begin_job(&key)?);
        }
        let (tf2, park) = (tf2.clone(), park.to_vec());
        tokio::task::spawn_blocking(move || -> AppResult<(Tf2Install, Journal)> {
            check_closed(running)?;
            put_right(&tf2)?;
            let journal = plan(&tf2, &park, &incoming)?;
            journal.write(&tf2)?;
            if let Err(e) = journal.make(&tf2) {
                if let Err(undo) = journal.undo(&tf2) {
                    log::error!("huds: a failed swap is not put back yet: {undo}");
                }
                return Err(e);
            }
            Ok((tf2, journal))
        })
        .await?
        .map(|(tf2, journal)| Swap {
            tf2,
            journal,
            _guards: guards,
        })
    }

    pub async fn finish(self) {
        // Left behind, the note says "done" the next time it is read.
        if let Err(e) = Journal::remove(&self.tf2) {
            log::warn!("huds: {e}");
        }
    }

    pub async fn undo(self) {
        let (journal, tf2) = (self.journal, self.tf2);
        match tokio::task::spawn_blocking(move || journal.undo(&tf2)).await {
            Ok(Ok(())) => {}
            Ok(Err(e)) => log::error!("huds: a swap is not put back yet: {e}"),
            Err(e) => log::error!("huds: a swap is not put back yet: {e}"),
        }
    }
}

/// Finishes or undoes a swap that was cut off.
fn put_right(tf2: &Tf2Install) -> AppResult<()> {
    let Some(journal) = Journal::read(tf2)? else {
        return Ok(());
    };
    if journal.is_done(tf2) {
        return Journal::remove(tf2);
    }
    log::warn!("huds: putting back a swap that was cut off: {:?}", journal.steps);
    journal.undo(tf2)
}

/// [`put_right`], unless a swap is going on or TF2 is running.
pub async fn recover(state: &AppState, tf2: &Tf2Install, running: Running) -> AppResult<()> {
    if !exists(&Journal::path(tf2)) {
        return Ok(());
    }
    let _guard = state.begin_job(JOB_SWAP)?;
    check_closed(running)?;
    let tf2 = tf2.clone();
    tokio::task::spawn_blocking(move || put_right(&tf2)).await?
}

#[cfg(test)]
mod tests;
