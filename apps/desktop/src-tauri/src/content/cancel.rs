//! Cancelling content jobs: one pack, or every pack at once (Cancel all).

use tauri::State;

use super::job_key;
use crate::state::AppState;

/// Job keys of content packs start with this (see [`job_key`]).
const CONTENT_JOBS: &str = "content:";

#[tauri::command]
pub fn cancel_content_operation(state: State<'_, AppState>, key: String) -> bool {
    state.cancel_job(&job_key(&key))
}

/// Cancels every running pack install, repair or verify. Returns how many
/// were running. The UI stops its own queues first, so nothing starts after.
#[tauri::command]
pub fn cancel_all_content_operations(state: State<'_, AppState>) -> usize {
    state.cancel_jobs_with_prefix(CONTENT_JOBS)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pack_job_keys_share_the_cancel_all_prefix() {
        assert!(job_key("maps-cp").starts_with(CONTENT_JOBS));
        assert!(!crate::state::JOB_BACKUP.starts_with(CONTENT_JOBS));
    }
}
