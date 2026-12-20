//! Files an interrupted install already staged: which ones can be reused,
//! hashed with progress and stopped on cancel (see [`super`]).

use std::path::Path;
use std::time::Instant;

use tauri::{AppHandle, Runtime};
use tokio_util::sync::CancellationToken;

use super::manifest::{self, join_safe};
use super::{download, emit, Phase, ProgressEvent, TICK};
use crate::error::{AppError, AppResult};

/// Runs `work` until it ends or `cancel` fires, whichever is first (network
/// calls that have no cancel of their own).
pub(super) async fn until_cancelled<T>(
    cancel: &CancellationToken,
    work: impl std::future::Future<Output = AppResult<T>>,
) -> AppResult<T> {
    tokio::select! {
        result = work => result,
        () = cancel.cancelled() => Err(AppError::Cancelled),
    }
}

/// True when `dst` already holds exactly `file` (size + sha256). Hashing
/// stops with `Cancelled` as soon as `cancel` fires.
pub(super) async fn is_staged(dst: &Path, file: &manifest::ManifestFile, cancel: &CancellationToken) -> AppResult<bool> {
    match tokio::fs::metadata(dst).await {
        Ok(meta) if meta.len() == file.size => match download::hash_file(dst.to_path_buf(), cancel).await {
            Ok((sha, _)) => Ok(sha == file.sha256),
            Err(AppError::Cancelled) => Err(AppError::Cancelled),
            Err(_) => Ok(false),
        },
        _ => Ok(false),
    }
}

/// The files of `files` that `staging` doesn't already hold from an
/// interrupted run. Re-hashing those can take a while (a cancelled 1.4 GB
/// pack), so this reports progress as Comparing and stops on cancel.
pub(super) async fn not_staged<R: Runtime>(
    app: &AppHandle<R>,
    key: &str,
    files: &[manifest::ManifestFile],
    staging: &Path,
    cancel: &CancellationToken,
) -> AppResult<Vec<manifest::ManifestFile>> {
    let files_total = files.len() as u64;
    let mut pending = Vec::new();
    let mut last = Instant::now();
    for (i, file) in files.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(AppError::Cancelled);
        }
        if !is_staged(&join_safe(staging, &file.path)?, file, cancel).await? {
            pending.push(file.clone());
        }
        let files_done = i as u64 + 1;
        if last.elapsed() >= TICK || files_done == files_total {
            emit(app, ProgressEvent { files_done, files_total, ..ProgressEvent::new(key, Phase::Planning) });
            last = Instant::now();
        }
    }
    Ok(pending)
}
