//! Launcher settings kept on the player's titan.tf account (issue #668): the
//! theme, auto-update and launch options, the same values the website shows.
//!
//! - `GET /api/core/player-settings` → `{ saved: [key], values: { key: value } }`
//! - `PATCH /api/core/player-settings` with only the keys that change
//!
//! Signed in, the account is the source of truth and `settings.json` holds
//! its copy, for when titan.tf can't be reached. A change made here waits in
//! `settings_pending` until the account has saved it. A choice from before
//! the first sign-in goes to the account only when the account has none, so
//! neither side loses one. Auto-update and launch options can also be kept
//! on this PC only (`this_pc_only`): those are never sent or replaced.

use std::time::{Duration, Instant};

use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::api;
use crate::auth::has_session_for_site;
use crate::error::{AppError, AppResult};
use crate::favorite_sync::{claim, is_refusal, same_session, user_id};
use crate::settings::{validate_launch_options, Settings};
use crate::state::AppState;

pub const EVENT_SETTINGS_CHANGED: &str = "settings://changed";
const PATH: &str = "/core/player-settings";
/// How long the start of the app waits for the account's values.
const READY_WAIT: Duration = Duration::from_secs(8);

/// A setting of `@hype/contracts/player-settings` that the launcher uses.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SettingKey {
    Appearance,
    AutoUpdateContent,
    LaunchOptions,
}

const KEYS: [SettingKey; 3] = [
    SettingKey::Appearance,
    SettingKey::AutoUpdateContent,
    SettingKey::LaunchOptions,
];

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct AccountValues {
    appearance: Option<String>,
    auto_update_content: Option<bool>,
    launch_options: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AccountSettings {
    /// Keys the player chose; the others hold the default.
    saved: Vec<String>,
    values: AccountValues,
}

/// The account's theme is a word the launcher may not know yet (the UI draws
/// those as dark), but never more than a word.
pub fn validate_appearance(raw: &str) -> AppResult<()> {
    if raw.is_empty() || raw.len() > 24 || !raw.bytes().all(|b| b.is_ascii_lowercase() || b == b'-') {
        return Err(AppError::invalid("unknown theme"));
    }
    Ok(())
}

impl SettingKey {
    fn name(self) -> &'static str {
        match self {
            Self::Appearance => "appearance",
            Self::AutoUpdateContent => "autoUpdateContent",
            Self::LaunchOptions => "launchOptions",
        }
    }

    /// Whether a PC may keep its own value next to the account's.
    pub fn can_stay_here(self) -> bool {
        self != Self::Appearance
    }

    /// The value on this PC; none for a theme nobody picked.
    fn here(self, settings: &Settings) -> Option<Value> {
        match self {
            Self::Appearance => settings.appearance.as_ref().map(|v| json!(v)),
            Self::AutoUpdateContent => Some(json!(settings.auto_update_content)),
            Self::LaunchOptions => Some(json!(settings.launch_options)),
        }
    }

    /// True when the value here is one the player must have picked.
    fn chosen_here(self, settings: &Settings) -> bool {
        match self {
            // "system" is what an account without a choice has.
            Self::Appearance => settings.appearance.as_deref().is_some_and(|v| v != "system"),
            Self::AutoUpdateContent => !settings.auto_update_content,
            Self::LaunchOptions => !settings.launch_options.is_empty(),
        }
    }

    fn same(self, settings: &Settings, account: &AccountValues) -> bool {
        match self {
            Self::Appearance => settings.appearance == account.appearance,
            Self::AutoUpdateContent => account.auto_update_content == Some(settings.auto_update_content),
            Self::LaunchOptions => account.launch_options.as_deref().map(str::trim) == Some(&settings.launch_options),
        }
    }

    /// Takes the account's value; one this PC can't use leaves what is here.
    fn take(self, settings: &mut Settings, account: &AccountValues) {
        match self {
            Self::Appearance => {
                if let Some(v) = account.appearance.as_ref().filter(|v| validate_appearance(v).is_ok()) {
                    settings.appearance = Some(v.clone());
                }
            }
            Self::AutoUpdateContent => {
                if let Some(v) = account.auto_update_content {
                    settings.auto_update_content = v;
                }
            }
            Self::LaunchOptions => {
                if let Some(v) = account.launch_options.as_ref().filter(|v| validate_launch_options(v).is_ok()) {
                    settings.launch_options = v.trim().to_owned();
                }
            }
        }
    }
}

/// After a change in the UI: what the account has to hear about. Without an
/// account yet there is nothing to note, its first sync looks at the values.
pub fn note_changes(before: &Settings, next: &mut Settings) {
    for key in KEYS {
        if next.this_pc_only.contains(&key) {
            next.settings_pending.retain(|k| *k != key);
        } else if next.settings_account.is_some()
            && key.here(before) != key.here(next)
            && !next.settings_pending.contains(&key)
        {
            next.settings_pending.push(key);
        }
    }
}

/// True when a change in the UI is worth asking the account at once.
pub fn needs_sync(before: &Settings, next: &Settings) -> bool {
    !next.settings_pending.is_empty()
        || before.this_pc_only != next.this_pc_only
        || before.appearance != next.appearance
}

/// Brings the copy here in line with `user`'s account and returns what the
/// account still has to save.
fn reconcile(settings: &mut Settings, account: &AccountSettings, user: &str) -> Map<String, Value> {
    let owner = settings.settings_account.replace(user.to_owned());
    let first = owner.is_none();
    // Someone else signed in: the copy here was not theirs.
    let other = owner.is_some_and(|o| o != user);
    if other {
        settings.settings_pending.clear();
    }
    for key in KEYS {
        if settings.this_pc_only.contains(&key) || settings.settings_pending.contains(&key) {
            continue;
        }
        let saved = account.saved.iter().any(|k| k == key.name());
        let chosen = key.chosen_here(settings);
        if saved && first && chosen && key.can_stay_here() && !key.same(settings, &account.values) {
            // Picked on both sides before they met: this PC keeps its own.
            settings.this_pc_only.push(key);
        } else if saved || other {
            key.take(settings, &account.values);
        } else if chosen {
            settings.settings_pending.push(key);
        }
    }
    settings
        .settings_pending
        .iter()
        .filter_map(|key| key.here(settings).map(|v| (key.name().to_owned(), v)))
        .collect()
}

/// `sent` is settled: those keys no longer wait, unless changed again since.
/// A refused value goes back to the account's.
fn settle(settings: &mut Settings, sent: &Map<String, Value>, refused: Option<&AccountSettings>) {
    for key in KEYS {
        let current = sent.get(key.name()).is_some_and(|v| Some(v) == key.here(settings).as_ref());
        if !current || !settings.settings_pending.contains(&key) {
            continue;
        }
        settings.settings_pending.retain(|k| *k != key);
        if let Some(account) = refused {
            key.take(settings, &account.values);
        }
    }
}

/// Changes the settings under their lock; writes the file only when needed.
async fn update<T>(state: &AppState, change: impl FnOnce(&mut Settings) -> T) -> AppResult<T> {
    let mut settings = state.settings.write().await;
    let before = settings.clone();
    let result = change(&mut settings);
    if *settings != before {
        settings.save(&state.settings_path).await?;
    }
    Ok(result)
}

/// Does nothing signed out. With `now` it waits for a running sync and always
/// asks, else it may skip.
async fn sync_state(state: &AppState, now: bool) -> AppResult<()> {
    if !has_session_for_site(state).await {
        return Ok(());
    }
    let Some(mut slot) = claim(&state.settings_sync, now).await else {
        return Ok(());
    };
    slot.last = Some(Instant::now());
    let user = user_id(state, &mut slot).await?;
    let account: AccountSettings = api::get_json_limited(state, PATH, api::MAX_JSON_BYTES).await?;
    // Signed out or someone else meanwhile: that answer is not theirs.
    if !same_session(state, &slot).await {
        return Ok(());
    }
    let changes = update(state, |s| reconcile(s, &account, &user)).await?;
    if changes.is_empty() {
        return Ok(());
    }
    let body = Value::Object(changes.clone());
    match api::send(state, Method::PATCH, PATH, Some(&body), &api::new_idempotency_key()).await {
        Ok(()) => update(state, |s| settle(s, &changes, None)).await,
        Err(e) => {
            if is_refusal(&e) {
                update(state, |s| settle(s, &changes, Some(&account))).await?;
            }
            Err(e)
        }
    }
}

/// [`sync_state`], then the UI when something it shows changed.
async fn sync(app: &AppHandle, state: &AppState, now: bool) {
    let seen = |s: &Settings| {
        (
            s.appearance.clone(),
            s.auto_update_content,
            s.launch_options.clone(),
            s.this_pc_only.clone(),
        )
    };
    let before = seen(&*state.settings.read().await);
    if let Err(e) = sync_state(state, now).await {
        log::info!("settings not synced: {e}");
    }
    let settings = state.settings().await;
    if seen(&settings) != before {
        let _ = app.emit(EVENT_SETTINGS_CHANGED, &settings);
    }
}

/// Syncs in the background; a failure is only logged (the next one retries).
pub fn spawn(app: &AppHandle, now: bool) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        sync(&app, &app.state::<AppState>(), now).await;
    });
}

/// The first sync after the saved session is back; [`settings_ready`] waits
/// for it.
pub fn spawn_first(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let state = app.state::<AppState>();
        sync(&app, &state, true).await;
        state.settings_ready.send_replace(true);
    });
}

/// The settings once the account was asked, so that the start of the app
/// follows a switch turned on titan.tf. Offline it answers with the copy here.
#[tauri::command]
pub async fn settings_ready(state: State<'_, AppState>) -> AppResult<Settings> {
    let mut ready = state.settings_ready.subscribe();
    let wait = async {
        while !*ready.borrow_and_update() {
            if ready.changed().await.is_err() {
                break;
            }
        }
    };
    if tokio::time::timeout(READY_WAIT, wait).await.is_err() {
        log::info!("the account's settings take too long; using the ones on this PC");
    }
    Ok(state.settings().await)
}

#[cfg(test)]
mod tests;
