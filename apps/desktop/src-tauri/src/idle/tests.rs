use super::*;

#[test]
fn options_are_valves_own_and_end_in_connect() {
    assert_eq!(
        idle_options("203.0.113.10:27015").expect("ok"),
        "-textmode -novid -nosound -nojoy -nostartupsound -nobrowser +connect 203.0.113.10:27015"
    );
    assert_eq!(
        idle_options(" sea3.titan.tf:27015 ").expect("ok"),
        "-textmode -novid -nosound -nojoy -nostartupsound -nobrowser +connect sea3.titan.tf:27015"
    );
    assert!(idle_options("[2001:db8::1]:27015").is_ok());
    assert!(!IDLE_OPTIONS.contains("insecure"));
}

#[test]
fn nothing_else_rides_along_with_the_address() {
    for bad in [
        "",
        "203.0.113.10:27015 -insecure",
        "203.0.113.10:27015 +exec evil",
        "203.0.113.10:27015;quit",
        "203.0.113.10:27015\n+rcon",
        "titan.tf HK | MvM",
        "+connect",
        "203.0.113.10:0",
    ] {
        assert!(idle_options(bad).is_err(), "{bad:?}");
    }
}

#[test]
fn goes_through_the_steam_link_percent_encoded() {
    let url = launcher::launch_url(&idle_options("203.0.113.10:27015").expect("ok")).expect("url");
    assert_eq!(
        url,
        "steam://rungameid/440//-textmode%20-novid%20-nosound%20-nojoy%20-nostartupsound%20-nobrowser%20%2Bconnect%20203.0.113.10%3A27015"
    );
}

fn server(live: bool, locked: Option<bool>) -> Server {
    let state = locked.map(|locked| serde_json::json!({ "locked": locked }));
    serde_json::from_value(serde_json::json!({
        "id": "#1", "serverId": "a", "alias": "", "address": "203.0.113.10:27015",
        "live": live, "state": state,
    }))
    .expect("server")
}

#[test]
fn every_live_unlocked_server_can_be_picked() {
    assert!(can_idle_on(&server(true, Some(false))));
    assert!(can_idle_on(&server(true, None)));
    assert!(!can_idle_on(&server(true, Some(true))));
    assert!(!can_idle_on(&server(false, Some(false))));
}

#[test]
fn the_idle_client_is_known_until_it_closes() {
    let now = Instant::now();
    let start = Some(Phase::Starting(now));
    // Waiting for Steam, then running, then closed.
    assert_eq!(next(start, false, now + Duration::from_secs(5)), start);
    assert_eq!(next(start, true, now), Some(Phase::Running));
    assert_eq!(next(Some(Phase::Running), true, now), Some(Phase::Running));
    assert_eq!(next(Some(Phase::Running), false, now), None);
    // A start that never ran is forgotten; a TF2 nobody started here is not idle.
    assert_eq!(next(start, false, now + START_WINDOW), None);
    assert_eq!(next(None, true, now), None);
    assert_eq!(shown(start), Some(IdlePhase::Starting));
    assert_eq!(serde_json::to_value(IdlePhase::Running).expect("json"), "running");
}

#[test]
fn only_tf2s_executables_are_stopped() {
    for name in ["tf_win64.exe", "TF.EXE", "tf.exe"] {
        assert!(is_tf2_exe(name), "{name}");
    }
    for name in ["hl2.exe", "tf2.exe", "steam.exe", "tf_win64.exe.bak", ""] {
        assert!(!is_tf2_exe(name), "{name}");
    }
}

/// A fake game: each process has `windows` and closes when asked or not.
#[derive(Default)]
struct Fake {
    processes: Vec<(u32, usize, bool)>,
    denied: bool,
    log: Vec<String>,
}

impl Game for Fake {
    type Process = (u32, usize, bool);

    fn find(&mut self) -> AppResult<Vec<Self::Process>> {
        if self.denied {
            return Err(AppError::invalid("admin"));
        }
        Ok(self.processes.clone())
    }

    fn ask_to_close(&mut self, &(id, windows, _): &Self::Process) -> usize {
        self.log.push(format!("close {id}"));
        windows
    }

    fn exits_within(&mut self, &(id, _, closes): &Self::Process, ms: u32) -> bool {
        self.log.push(format!("wait {id} {ms}"));
        closes
    }

    fn end(&mut self, &(id, ..): &Self::Process) -> AppResult<()> {
        self.log.push(format!("end {id}"));
        Ok(())
    }
}

#[test]
fn stop_asks_first_and_ends_only_a_client_that_ignores_it() {
    let mut polite = Fake { processes: vec![(7, 2, true)], ..Fake::default() };
    assert_eq!(stop_with(&mut polite).expect("stop"), Stopped::Closed);
    assert_eq!(polite.log, ["close 7", "wait 7 10000"]);

    let mut stubborn = Fake { processes: vec![(7, 1, false)], ..Fake::default() };
    assert_eq!(stop_with(&mut stubborn).expect("stop"), Stopped::Ended);
    assert_eq!(stubborn.log, ["close 7", "wait 7 10000", "end 7"]);
}

#[test]
fn a_client_with_no_window_is_ended_without_waiting() {
    let mut headless = Fake { processes: vec![(9, 0, false)], ..Fake::default() };
    assert_eq!(stop_with(&mut headless).expect("stop"), Stopped::Ended);
    assert_eq!(headless.log, ["close 9", "end 9"]);
}

#[test]
fn stop_without_a_process_or_access_ends_nothing() {
    let mut none = Fake::default();
    assert_eq!(stop_with(&mut none).expect("stop"), Stopped::NotFound);
    assert!(none.log.is_empty());
    let mut admin = Fake { processes: vec![(7, 1, false)], denied: true, ..Fake::default() };
    assert!(stop_with(&mut admin).is_err());
    assert!(admin.log.is_empty());
}
