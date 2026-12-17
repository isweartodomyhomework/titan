use std::sync::{Arc, Mutex};

use tokio::io::{AsyncReadExt, AsyncWriteExt};

use super::*;
use crate::settings::SettingsPatch;
use crate::state::Session;
use SettingKey::{Appearance, AutoUpdateContent, LaunchOptions};

fn account(saved: &[&str], appearance: &str, auto_update: bool, launch_options: &str) -> AccountSettings {
    AccountSettings {
        saved: saved.iter().map(|k| (*k).to_owned()).collect(),
        values: AccountValues {
            appearance: Some(appearance.into()),
            auto_update_content: Some(auto_update),
            launch_options: Some(launch_options.into()),
        },
    }
}

fn nothing_saved() -> AccountSettings {
    account(&[], "system", true, "")
}

fn patch(settings: &mut Settings, json: &str) {
    let before = settings.clone();
    settings.apply(serde_json::from_str::<SettingsPatch>(json).expect("json")).expect("apply");
    note_changes(&before, settings);
}

fn sent(changes: Map<String, Value>) -> Value {
    Value::Object(changes)
}

#[test]
fn the_first_sign_in_sends_choices_the_account_does_not_have() {
    let mut s = Settings::default();
    patch(&mut s, r#"{"localAppearance": "light", "launchOptions": "-novid", "autoUpdateContent": false}"#);
    assert!(s.settings_pending.is_empty(), "no account yet");
    let changes = reconcile(&mut s, &nothing_saved(), "u1");
    assert_eq!(
        sent(changes.clone()),
        json!({ "appearance": "light", "autoUpdateContent": false, "launchOptions": "-novid" })
    );
    settle(&mut s, &changes, None);
    assert!(s.settings_pending.is_empty() && s.this_pc_only.is_empty());
    assert_eq!((s.launch_options.as_str(), s.auto_update_content), ("-novid", false));
}

#[test]
fn untouched_settings_are_not_sent_and_keep_the_launchers_defaults() {
    let mut s = Settings::default();
    assert!(reconcile(&mut s, &nothing_saved(), "u1").is_empty());
    // The site's default is "system", the launcher's is dark: no choice, no change.
    assert_eq!(s.appearance, None);
    assert_eq!(s.settings_account.as_deref(), Some("u1"));
}

#[test]
fn the_first_sign_in_takes_the_accounts_choices() {
    let mut s = Settings::default();
    let site = account(&["appearance", "autoUpdateContent", "launchOptions"], "navy", false, " -console ");
    assert!(reconcile(&mut s, &site, "u1").is_empty());
    assert_eq!(s.appearance.as_deref(), Some("navy"));
    assert_eq!((s.launch_options.as_str(), s.auto_update_content), ("-console", false));
    assert!(s.this_pc_only.is_empty());
}

#[test]
fn choices_on_both_sides_before_they_met_are_both_kept() {
    let mut s = Settings { launch_options: "-novid".into(), ..Settings::default() };
    patch(&mut s, r#"{"localAppearance": "light"}"#);
    let site = account(&["appearance", "launchOptions"], "dark", true, "-console");
    assert!(reconcile(&mut s, &site, "u1").is_empty(), "the account's choices stay");
    assert_eq!(s.launch_options, "-novid");
    assert_eq!(s.this_pc_only, [LaunchOptions]);
    // A theme has no value of its own per PC: the account's counts.
    assert_eq!(s.appearance.as_deref(), Some("dark"));

    // "Use my account's".
    patch(&mut s, r#"{"thisPcOnly": []}"#);
    assert!(reconcile(&mut s, &site, "u1").is_empty());
    assert_eq!(s.launch_options, "-console");
}

#[test]
fn a_change_on_the_website_shows_here_and_one_here_wins_until_it_is_saved() {
    let mut s = Settings { settings_account: Some("u1".into()), ..Settings::default() };
    let site = account(&["appearance", "launchOptions"], "light", true, "-console");
    assert!(reconcile(&mut s, &site, "u1").is_empty());
    assert_eq!((s.appearance.as_deref(), s.launch_options.as_str()), (Some("light"), "-console"));

    // Cleared here while offline: an empty value is a choice too.
    patch(&mut s, r#"{"launchOptions": ""}"#);
    assert_eq!(s.settings_pending, [LaunchOptions]);
    let changes = reconcile(&mut s, &site, "u1");
    assert_eq!(sent(changes.clone()), json!({ "launchOptions": "" }));
    // Changed again while the first change was on its way: that one still waits.
    patch(&mut s, r#"{"launchOptions": "-high"}"#);
    settle(&mut s, &changes, None);
    assert_eq!(s.settings_pending, [LaunchOptions]);
}

#[test]
fn saving_the_same_value_again_sends_nothing() {
    let mut s = Settings {
        appearance: Some("navy".into()),
        settings_account: Some("u1".into()),
        ..Settings::default()
    };
    patch(&mut s, r#"{"autoUpdateContent": true, "concurrency": 8}"#);
    assert!(s.settings_pending.is_empty());
    // Drawn as dark, but only a press on Dark makes it dark.
    patch(&mut s, r#"{"localAppearance": "dark"}"#);
    assert_eq!(s.appearance.as_deref(), Some("navy"));
    patch(&mut s, r#"{"appearance": "dark"}"#);
    assert_eq!(s.settings_pending, [Appearance]);
}

#[test]
fn a_value_kept_on_this_pc_is_neither_sent_nor_replaced() {
    let mut s = Settings { settings_account: Some("u1".into()), ..Settings::default() };
    patch(&mut s, r#"{"autoUpdateContent": false}"#);
    patch(&mut s, r#"{"thisPcOnly": ["autoUpdateContent", "appearance", "autoUpdateContent"]}"#);
    assert_eq!(s.this_pc_only, [AutoUpdateContent], "once, and never the theme");
    assert!(s.settings_pending.is_empty());
    let site = account(&["autoUpdateContent"], "system", true, "");
    assert!(reconcile(&mut s, &site, "u1").is_empty());
    assert!(!s.auto_update_content);
    // The account has none of its own: giving it up shares this PC's value.
    patch(&mut s, r#"{"thisPcOnly": []}"#);
    assert_eq!(sent(reconcile(&mut s, &nothing_saved(), "u1")), json!({ "autoUpdateContent": false }));
}

#[test]
fn another_account_does_not_get_the_last_ones_settings() {
    let mut s = Settings {
        appearance: Some("light".into()),
        launch_options: "-novid".into(),
        settings_account: Some("u1".into()),
        settings_pending: vec![LaunchOptions],
        ..Settings::default()
    };
    assert!(reconcile(&mut s, &nothing_saved(), "u2").is_empty());
    assert_eq!((s.appearance.as_deref(), s.launch_options.as_str()), (Some("system"), ""));
    // Nor at the next sync.
    assert!(reconcile(&mut s, &nothing_saved(), "u2").is_empty());
}

#[test]
fn a_refused_value_goes_back_to_the_accounts() {
    let mut s = Settings { settings_account: Some("u1".into()), ..Settings::default() };
    let site = account(&["launchOptions"], "system", true, "-console");
    patch(&mut s, r#"{"launchOptions": "-bad"}"#);
    let changes = reconcile(&mut s, &site, "u1");
    settle(&mut s, &changes, Some(&site));
    assert!(s.settings_pending.is_empty());
    assert_eq!(s.launch_options, "-console");
}

#[test]
fn values_this_pc_cannot_use_are_left_out() {
    let mut s = Settings { launch_options: "-novid".into(), settings_account: Some("u1".into()), ..Settings::default() };
    let site = account(&["appearance", "launchOptions"], "<b>", true, "-a\n-b");
    assert!(reconcile(&mut s, &site, "u1").is_empty());
    assert_eq!((s.appearance.as_deref(), s.launch_options.as_str()), (None, "-novid"));
    assert!(validate_appearance("lightsout").is_ok());
    for bad in ["", "Dark", "a b", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"] {
        assert!(validate_appearance(bad).is_err(), "{bad}");
    }
}

#[test]
fn reads_the_api_body() {
    let body = r#"{"lockedOptions":{},"lockedSettings":["nameColor"],"saved":["volume","appearance"],"updatedAt":{},"values":{"volume":30,"snow":true,"appearance":"classic","autoUpdateContent":true,"launchOptions":""}}"#;
    let view: AccountSettings = serde_json::from_str(body).expect("parse");
    assert_eq!(view.values.appearance.as_deref(), Some("classic"));
    assert_eq!(view.saved, ["volume", "appearance"]);
    // Keys an older site does not have.
    let view: AccountSettings = serde_json::from_str(r#"{"saved":[],"values":{}}"#).expect("parse");
    assert_eq!(view.values.auto_update_content, None);
}

/// A titan.tf with one player: `values` as the account holds them.
struct Site {
    url: String,
    saved: Arc<Mutex<Map<String, Value>>>,
    patches: Arc<Mutex<Vec<Value>>>,
}

impl Site {
    async fn start() -> Self {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let site = Self {
            url: format!("http://{}", listener.local_addr().expect("addr")),
            saved: Arc::default(),
            patches: Arc::default(),
        };
        let (saved, patches) = (Arc::clone(&site.saved), Arc::clone(&site.patches));
        tokio::spawn(async move {
            while let Ok((mut socket, _)) = listener.accept().await {
                let request = read_request(&mut socket).await;
                let (head, body) = request.split_once("\r\n\r\n").unwrap_or_default();
                let answer = if !head.contains("session=abc") {
                    None
                } else if head.starts_with("GET /api/core/me ") {
                    Some(json!({ "user": { "id": "u1" } }))
                } else if head.contains(" /api/core/player-settings ") {
                    let mut saved = saved.lock().expect("lock");
                    if head.starts_with("PATCH ") {
                        let change: Value = serde_json::from_str(body).expect("json body");
                        saved.extend(change.as_object().expect("object").clone());
                        patches.lock().expect("lock").push(change);
                    }
                    let mut values = json!({ "appearance": "system", "autoUpdateContent": true, "launchOptions": "" });
                    values.as_object_mut().expect("object").extend(saved.clone());
                    Some(json!({ "saved": saved.keys().collect::<Vec<_>>(), "values": values }))
                } else {
                    None
                };
                let status = if answer.is_some() { "200 OK" } else { "401 Unauthorized" };
                let body = answer.unwrap_or_default().to_string();
                let head = format!(
                    "HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
                    body.len()
                );
                let _ = socket.write_all(format!("{head}{body}").as_bytes()).await;
            }
        });
        site
    }

    fn save(&self, key: &str, value: Value) {
        self.saved.lock().expect("lock").insert(key.to_owned(), value);
    }
}

/// Head and body: they can arrive in separate packets.
async fn read_request(socket: &mut tokio::net::TcpStream) -> String {
    let mut text = String::new();
    let mut buf = vec![0u8; 4096];
    loop {
        let read = socket.read(&mut buf).await.unwrap_or(0);
        text.push_str(&String::from_utf8_lossy(&buf[..read]));
        let Some((head, body)) = text.split_once("\r\n\r\n") else {
            if read == 0 {
                return text;
            }
            continue;
        };
        let length = head
            .lines()
            .filter_map(|l| l.split_once(':'))
            .find(|(name, _)| name.eq_ignore_ascii_case("content-length"))
            .and_then(|(_, v)| v.trim().parse::<usize>().ok())
            .unwrap_or(0);
        if read == 0 || body.len() >= length {
            return text;
        }
    }
}

#[tokio::test]
async fn both_directions_with_a_site() {
    let site = Site::start().await;
    let dir = tempfile::tempdir().expect("dir");
    let path = dir.path().join("settings.json");
    let start = Settings {
        launch_options: "-novid".into(),
        site_url: site.url.clone(),
        ..Settings::default()
    };
    let state = AppState::new(start, path.clone()).expect("state");

    // Signed out: nothing is asked.
    sync_state(&state, true).await.expect("signed out");
    assert!(site.patches.lock().expect("lock").is_empty());

    let origin = state.settings().await.site_origin();
    *state.session.write().await = Some(Session { origin, cookie: "session=abc".into() });
    site.save("appearance", json!("light"));
    sync_state(&state, true).await.expect("first sync");
    assert_eq!(*site.patches.lock().expect("lock"), [json!({ "launchOptions": "-novid" })]);
    assert_eq!(state.settings().await.appearance.as_deref(), Some("light"));

    // Changed on the website: here at the next look, and in the file.
    site.save("autoUpdateContent", json!(false));
    sync_state(&state, false).await.expect("too soon");
    assert!(state.settings().await.auto_update_content, "focus asks at most every 15 s");
    sync_state(&state, true).await.expect("pull");
    assert!(!state.settings().await.auto_update_content);
    let saved = Settings::load(&path).await;
    assert!(!saved.auto_update_content && saved.settings_pending.is_empty());
    assert_eq!(saved.settings_account.as_deref(), Some("u1"));

    // Changed here: on the account, once.
    patch(&mut *state.settings.write().await, r#"{"appearance": "dark"}"#);
    sync_state(&state, true).await.expect("push");
    sync_state(&state, true).await.expect("nothing left");
    let patches = site.patches.lock().expect("lock").clone();
    assert_eq!(patches.last(), Some(&json!({ "appearance": "dark" })));
    assert_eq!(patches.len(), 2);
}
