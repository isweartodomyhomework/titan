//! What is live on titan.tf for the Home page (#892): the legend awake today,
//! the daily raid and the community goal, from the same feeds as the site's
//! Play page. A feed that fails (a 404 while its flag is off, a network error)
//! is left out; the call itself never fails, so one outage hides one card.

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::api;
use crate::error::AppResult;
use crate::state::AppState;

/// How many top contributors' pictures the goal card shows.
const TOP_CONTRIBUTORS: usize = 3;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveLegend {
    pub name: String,
    /// "I" in "Legend I".
    pub numeral: Option<String>,
    /// The fight's phase when it has a name, e.g. "Last stand".
    pub phase_label: Option<String>,
    pub art: Option<String>,
    pub health: f64,
    pub max_health: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveRaid {
    pub gamemode: String,
    pub day: String,
    pub started_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveGoal {
    pub name: String,
    pub progress: f64,
    pub goal: f64,
    pub percent: f64,
    pub participants: u64,
    pub expires_at: Option<String>,
    /// The top contributors' Steam pictures (https only), at most three.
    pub avatars: Vec<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct LiveEvents {
    pub legend: Option<LiveLegend>,
    pub raid: Option<LiveRaid>,
    pub goal: Option<LiveGoal>,
}

// The feeds as the API sends them (GET /api/legends, /api/events/raids,
// /api/challenges/community). Every field is optional: a missing or null one
// leaves the card out instead of failing the whole feed.

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct HuntWire {
    legends: Vec<LegendWire>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct LegendWire {
    name: Option<String>,
    numeral: Option<String>,
    art: Option<String>,
    health: Option<f64>,
    max_health: Option<f64>,
    status: Option<String>,
    fight: Option<FightWire>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct FightWire {
    phase_label: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct RaidsWire {
    current: Option<RaidWire>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct RaidWire {
    gamemode: Option<String>,
    day: Option<String>,
    started_at: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct CommunityWire {
    current: Option<GoalWire>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct GoalWire {
    challenge_name: Option<String>,
    progress: Option<f64>,
    goal: Option<f64>,
    percent: Option<f64>,
    participants: Option<u64>,
    expires_at: Option<String>,
    status: Option<String>,
    top_contributors: Vec<ContributorWire>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct ContributorWire {
    user: Option<UserWire>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct UserWire {
    avatar: Option<String>,
}

fn filled(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty())
}

/// The legend awake today.
fn legend_of(hunt: HuntWire) -> Option<LiveLegend> {
    let legend = hunt
        .legends
        .into_iter()
        .find(|l| l.status.as_deref() == Some("awake"))?;
    let max_health = legend.max_health.unwrap_or(0.0).max(0.0);
    Some(LiveLegend {
        name: filled(legend.name)?,
        numeral: filled(legend.numeral),
        phase_label: legend.fight.and_then(|f| filled(f.phase_label)),
        art: filled(legend.art),
        health: legend.health.unwrap_or(0.0).clamp(0.0, max_health),
        max_health,
    })
}

/// Today's raid; none between rotations.
fn raid_of(raids: RaidsWire) -> Option<LiveRaid> {
    let raid = raids.current?;
    Some(LiveRaid {
        gamemode: filled(raid.gamemode)?,
        day: filled(raid.day).unwrap_or_default(),
        started_at: filled(raid.started_at),
    })
}

/// The community goal while it runs; a finished or expired one is left out.
fn goal_of(community: CommunityWire) -> Option<LiveGoal> {
    let goal = community.current?;
    if goal.status.as_deref() != Some("active") {
        return None;
    }
    let total = goal.goal.unwrap_or(0.0).max(0.0);
    let avatars = goal
        .top_contributors
        .into_iter()
        .filter_map(|c| filled(c.user?.avatar))
        .filter(|a| a.starts_with("https://"))
        .take(TOP_CONTRIBUTORS)
        .collect();
    Some(LiveGoal {
        name: filled(goal.challenge_name)?,
        progress: goal.progress.unwrap_or(0.0).clamp(0.0, total),
        goal: total,
        percent: goal.percent.unwrap_or(0.0).clamp(0.0, 100.0),
        participants: goal.participants.unwrap_or(0),
        expires_at: filled(goal.expires_at),
        avatars,
    })
}

fn kept<T>(feed: &str, result: AppResult<T>) -> Option<T> {
    match result {
        Ok(value) => Some(value),
        Err(error) => {
            log::debug!("live events: {feed} left out: {error}");
            None
        }
    }
}

/// Today's legend, raid and community goal; each is null when nothing runs.
#[tauri::command]
pub async fn live_events(state: State<'_, AppState>) -> AppResult<LiveEvents> {
    let (hunt, raids, community) = tokio::join!(
        api::get_json::<HuntWire>(&state, "/legends"),
        api::get_json::<RaidsWire>(&state, "/events/raids"),
        api::get_json::<CommunityWire>(&state, "/challenges/community"),
    );
    Ok(LiveEvents {
        legend: kept("legends", hunt).and_then(legend_of),
        raid: kept("raids", raids).and_then(raid_of),
        goal: kept("community goal", community).and_then(goal_of),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse<T: serde::de::DeserializeOwned>(json: &str) -> T {
        serde_json::from_str(json).expect("valid feed")
    }

    #[test]
    fn picks_the_awake_legend() {
        let hunt: HuntWire = parse(
            r#"{"allBeaten":false,"legends":[
                {"name":"Poot Man","numeral":"II","status":"asleep","fight":null},
                {"name":"Jun","numeral":"I","className":"medic",
                 "art":"https://titan.tf/legends/seven/jun.webp",
                 "health":1333575,"maxHealth":5000000,"status":"awake","top":[],
                 "fight":{"phase":"stand","phaseLabel":"Last stand","orders":[]}}
            ]}"#,
        );
        assert_eq!(
            legend_of(hunt),
            Some(LiveLegend {
                name: "Jun".into(),
                numeral: Some("I".into()),
                phase_label: Some("Last stand".into()),
                art: Some("https://titan.tf/legends/seven/jun.webp".into()),
                health: 1_333_575.0,
                max_health: 5_000_000.0,
            })
        );
    }

    #[test]
    fn no_legend_when_all_sleep_or_the_feed_is_empty() {
        let asleep = r#"{"legends":[{"name":"Jun","status":"asleep"}]}"#;
        assert_eq!(legend_of(parse(asleep)), None);
        assert_eq!(legend_of(parse("{}")), None);
        let nameless = r#"{"legends":[{"status":"awake","name":null}]}"#;
        assert_eq!(legend_of(parse(nameless)), None);
    }

    #[test]
    fn a_legend_without_a_phase_name_or_numeral() {
        let hunt = r#"{"legends":[{"name":"Jun","status":"awake","fight":{"phaseLabel":" "}}]}"#;
        let legend = legend_of(parse(hunt)).expect("Jun is awake");
        assert_eq!(legend.numeral, None);
        assert_eq!(legend.phase_label, None);
        assert_eq!(legend.art, None);
    }

    #[test]
    fn raid_of_today_or_none() {
        let raid = raid_of(parse(
            r#"{"current":{"day":"2026-12-19","gamemode":"x1000","id":"a",
                "startedAt":"2026-12-19T00:01:00.085Z"},"history":[],"pool":[]}"#,
        ));
        assert_eq!(
            raid,
            Some(LiveRaid {
                gamemode: "x1000".into(),
                day: "2026-12-19".into(),
                started_at: Some("2026-12-19T00:01:00.085Z".into()),
            })
        );
        assert_eq!(raid_of(parse(r#"{"current":null,"history":[]}"#)), None);
        assert_eq!(raid_of(parse(r#"{"current":{"gamemode":" "}}"#)), None);
    }

    #[test]
    fn goal_only_while_active() {
        let active = r#"{"current":{"challengeName":"Damage Tanks","progress":20561862,
            "goal":100000000,"percent":20.561862,"participants":57,
            "expiresAt":"2026-12-23T00:00:00.000Z","status":"active","topContributors":[
                {"points":9,"user":{"avatar":"https://avatars.steamstatic.com/a.jpg","name":"A"}},
                {"points":8,"user":{"avatar":"http://example.com/b.jpg","name":"B"}},
                {"points":7,"user":{"avatar":null,"name":"C"}},
                {"points":6,"user":{"avatar":"https://avatars.steamstatic.com/d.jpg"}},
                {"points":5,"user":{"avatar":"https://avatars.steamstatic.com/e.jpg"}},
                {"points":4,"user":{"avatar":"https://avatars.steamstatic.com/f.jpg"}}
            ]}}"#;
        assert_eq!(
            goal_of(parse(active)),
            Some(LiveGoal {
                name: "Damage Tanks".into(),
                progress: 20_561_862.0,
                goal: 100_000_000.0,
                percent: 20.561862,
                participants: 57,
                expires_at: Some("2026-12-23T00:00:00.000Z".into()),
                avatars: vec![
                    "https://avatars.steamstatic.com/a.jpg".into(),
                    "https://avatars.steamstatic.com/d.jpg".into(),
                    "https://avatars.steamstatic.com/e.jpg".into(),
                ],
            })
        );
        let done = active.replace("\"active\"", "\"completed\"");
        assert_eq!(goal_of(parse(&done)), None);
        assert_eq!(goal_of(parse(r#"{"current":null}"#)), None);
    }

    #[test]
    fn values_stay_in_range() {
        let goal = goal_of(parse(
            r#"{"current":{"challengeName":"X","percent":140,"progress":12,"goal":10,"status":"active"}}"#,
        ))
        .expect("active");
        assert_eq!((goal.percent, goal.progress), (100.0, 10.0));
        let legend = legend_of(parse(
            r#"{"legends":[{"name":"Jun","status":"awake","health":-5,"maxHealth":10}]}"#,
        ));
        assert_eq!(legend.map(|l| l.health), Some(0.0));
    }

    #[test]
    fn a_failed_feed_is_left_out() {
        let failed: AppResult<RaidsWire> = Err(crate::error::AppError::invalid("404"));
        assert!(kept("raids", failed).is_none());
    }

    #[test]
    fn empty_events_serialize_as_nulls() {
        let json = serde_json::to_value(LiveEvents::default()).expect("serializes");
        assert_eq!(json, serde_json::json!({"legend": null, "raid": null, "goal": null}));
    }
}
