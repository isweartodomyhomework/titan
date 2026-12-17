//! "Are you 16 or older", the question titan.tf asks once per account. Until
//! it is answered the API refuses everything but the account itself (`403
//! AGE_CONFIRMATION_REQUIRED`), so a new account has to answer it here too.

use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, Emitter, State};

use crate::account::require_session;
use crate::api;
use crate::auth::{forget_session, EVENT_AUTH_CHANGED};
use crate::error::AppResult;
use crate::state::AppState;

/// The account's answers so far, as `/api/core/me` sends them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountAge {
    /// `16plus`, `18plus`, `under18` or `under16`; none before an answer.
    #[serde(default)]
    pub bracket: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgeAnswered {
    /// "Under 16": titan.tf ended every session of the account.
    pub signed_out: bool,
}

const fn answer(sixteen: bool) -> &'static str {
    if sixteen {
        "16plus"
    } else {
        "under16"
    }
}

/// Saves the answer on the account. Confirmed: what was refused until now is
/// read again. Under 16: this device is signed out like all the others.
#[tauri::command]
pub async fn answer_age(app: AppHandle, state: State<'_, AppState>, sixteen: bool) -> AppResult<AgeAnswered> {
    require_session(&state).await?;
    let body = json!({ "answer": answer(sixteen) });
    let key = api::new_idempotency_key();
    let answered: AgeAnswered = api::send_json(&state, reqwest::Method::POST, "/core/age", Some(&body), &key).await?;
    if answered.signed_out {
        forget_session(&app, &state).await?;
    } else {
        let _ = app.emit(EVENT_AUTH_CHANGED, true);
        crate::favorite_sync::spawn(&app, true);
        crate::account_settings::spawn(&app, true);
    }
    Ok(answered)
}

#[cfg(test)]
mod tests {
    use super::{answer, AgeAnswered};
    use crate::auth::Account;

    fn account(age: &str) -> Account {
        let user = r#""user":{"id":"u1","name":"Scout","image":null,"role":"user","steamId":null}"#;
        serde_json::from_str(&format!("{{{user}{age}}}")).expect("account")
    }

    #[test]
    fn an_unanswered_question_differs_from_a_site_without_one() {
        let new = account(r#","age":{"bracket":null,"confirmedAt":null,"adultConfirmedAt":null}"#);
        assert_eq!(new.age.expect("asked").bracket, None);
        let adult = account(r#","age":{"bracket":"18plus","confirmedAt":"2026-12-07T00:00:00.000Z"}"#);
        assert_eq!(adult.age.expect("asked").bracket.as_deref(), Some("18plus"));
        assert!(account("").age.is_none(), "an older site doesn't ask");
    }

    #[test]
    fn the_answers_are_the_ones_the_site_takes() {
        assert_eq!(answer(true), "16plus");
        assert_eq!(answer(false), "under16");
        let reply = r#"{"age":{"bracket":"under16"},"signedOut":true}"#;
        assert!(serde_json::from_str::<AgeAnswered>(reply).expect("reply").signed_out);
    }
}
