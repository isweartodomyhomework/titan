use std::collections::BTreeMap;

use super::*;
use crate::settings::Settings;

fn closed() -> Option<bool> {
    Some(false)
}

fn open() -> Option<bool> {
    Some(true)
}

struct Player {
    _dir: tempfile::TempDir,
    tf2: Tf2Install,
    state: AppState,
}

impl Player {
    fn new(files: &[&str]) -> Self {
        let dir = tempfile::tempdir().expect("tempdir");
        let tf = dir.path().join("tf");
        for file in files {
            let path = tf.join(file);
            std::fs::create_dir_all(path.parent().expect("parent")).expect("mkdir");
            std::fs::write(path, file).expect("write");
        }
        let tf2 = Tf2Install {
            game_dir: dir.path().to_path_buf(),
            custom_dir: tf.join("custom"),
            tf_dir: tf,
            patch_version: None,
            source: "manual",
        };
        let state = AppState::new(Settings::default(), dir.path().join("settings.json")).expect("state");
        Self { _dir: dir, tf2, state }
    }

    /// Every file in the two folders, and where it came from.
    fn files(&self) -> BTreeMap<String, String> {
        walkdir::WalkDir::new(&self.tf2.tf_dir)
            .into_iter()
            .filter_map(Result::ok)
            .filter(|e| e.file_type().is_file() && !e.path().starts_with(self.tf2.staging_dir()))
            .map(|e| {
                let rel = e.path().strip_prefix(&self.tf2.tf_dir).expect("inside");
                let rel = rel.to_string_lossy().replace('\\', "/");
                (rel, std::fs::read_to_string(e.path()).expect("read"))
            })
            .collect()
    }

    fn has_note(&self) -> bool {
        Journal::path(&self.tf2).exists()
    }

    async fn start(&self, park: &[&str], incoming: Incoming) -> AppResult<Swap<'_>> {
        let park: Vec<String> = park.iter().map(|s| (*s).to_owned()).collect();
        Swap::start(&self.state, &self.tf2, closed, &park, incoming).await
    }

    /// Makes only the first `count` moves, as when the PC loses power.
    fn cut_off_after(&self, journal: &Journal, count: usize) {
        journal.write(&self.tf2).expect("note");
        std::fs::create_dir_all(self.tf2.disabled_dir()).expect("mkdir");
        for step in &journal.steps[..count] {
            let (from, to) = step.paths(&self.tf2);
            std::fs::rename(from, to).expect("rename");
        }
    }

    async fn recover(&self) -> AppResult<()> {
        recover(&self.state, &self.tf2, closed).await
    }
}

const PACKED: [&str; 5] = [
    "custom/toonhud/resource/clientscheme.res",
    "custom/old_dir.vpk",
    "custom/old_000.vpk",
    "custom_disabled/ray_dir.vpk",
    "custom_disabled/ray_000.vpk",
];

#[tokio::test]
async fn a_swap_moves_everything_and_can_be_undone() {
    let player = Player::new(&PACKED);
    let before = player.files();
    let park = ["toonhud", "old_dir.vpk"];
    let swap = player.start(&park, Incoming::Parked("ray_dir.vpk".into())).await.expect("swap");
    assert!(player.has_note(), "still cut off if the launcher dies here");
    swap.undo().await;
    assert_eq!(player.files(), before);
    assert!(!player.has_note());

    let swap = player.start(&park, Incoming::Parked("ray_dir.vpk".into())).await.expect("swap");
    swap.finish().await;
    assert!(!player.has_note());
    let after: Vec<String> = player.files().into_keys().collect();
    assert_eq!(
        after,
        [
            "custom/ray_000.vpk",
            "custom/ray_dir.vpk",
            "custom_disabled/old_000.vpk",
            "custom_disabled/old_dir.vpk",
            "custom_disabled/toonhud/resource/clientscheme.res",
        ]
    );
}

#[tokio::test]
async fn a_swap_cut_off_anywhere_is_put_right() {
    let park = ["toonhud".to_owned(), "old_dir.vpk".to_owned()];
    let moves = 5;
    for cut in 0..=moves {
        let player = Player::new(&PACKED);
        let before = player.files();
        let journal = plan(&player.tf2, &park, &Incoming::Parked("ray_dir.vpk".into())).expect("plan");
        assert_eq!(journal.steps.len(), moves);
        player.cut_off_after(&journal, cut);
        let at_the_cut = player.files();
        player.recover().await.expect("recover");
        let want = if cut == moves { at_the_cut } else { before };
        assert_eq!(player.files(), want, "cut off after {cut} moves");
        assert!(!player.has_note());
        player.recover().await.expect("nothing left to do");
    }
}

#[tokio::test]
async fn a_download_that_never_arrived_brings_the_old_hud_back() {
    for arrived in [false, true] {
        let player = Player::new(&["custom/toonhud/resource/clientscheme.res"]);
        let before = player.files();
        let park = ["toonhud".to_owned()];
        let journal = plan(&player.tf2, &park, &Incoming::Download("titan-mysthud".into())).expect("plan");
        player.cut_off_after(&journal, 1);
        if arrived {
            std::fs::create_dir(player.tf2.custom_dir.join("titan-mysthud")).expect("mkdir");
        }
        player.recover().await.expect("recover");
        assert_eq!(player.files() == before, !arrived);
        assert!(!player.has_note());
    }
}

#[tokio::test]
async fn nothing_moves_while_tf2_runs() {
    let player = Player::new(&PACKED);
    let before = player.files();
    let park = ["toonhud".to_owned()];
    let refused = Swap::start(&player.state, &player.tf2, open, &park, Incoming::Nothing).await;
    assert!(matches!(refused, Err(AppError::GameRunning)));
    assert!(player.files() == before && !player.has_note());

    // A swap that was cut off waits for TF2 to close too.
    let journal = plan(&player.tf2, &park, &Incoming::Parked("ray_dir.vpk".into())).expect("plan");
    player.cut_off_after(&journal, 1);
    let half = player.files();
    let waits = recover(&player.state, &player.tf2, open).await;
    assert!(matches!(waits, Err(AppError::GameRunning)));
    assert!(player.files() == half && player.has_note());
    player.recover().await.expect("recover");
    assert_eq!(player.files(), before);
}

#[tokio::test]
async fn a_new_swap_first_puts_the_old_one_right() {
    let player = Player::new(&PACKED);
    let park = ["toonhud".to_owned()];
    let journal = plan(&player.tf2, &park, &Incoming::Parked("ray_dir.vpk".into())).expect("plan");
    player.cut_off_after(&journal, 2);
    let swap = player.start(&["old_dir.vpk"], Incoming::Nothing).await.expect("swap");
    swap.finish().await;
    let files = player.files();
    for path in ["custom/toonhud/resource/clientscheme.res", "custom_disabled/ray_000.vpk", "custom_disabled/old_dir.vpk"] {
        assert!(files.contains_key(path), "{path} in {files:?}");
    }
}

#[tokio::test]
async fn names_never_collide_and_no_file_is_overwritten() {
    let player = Player::new(&[
        "custom/hud/a.res",
        "custom/2 hud/a.res",
        "custom_disabled/hud/a.res",
        "custom/taken/a.res",
        "custom_disabled/taken/a.res",
    ]);
    let before = player.files();
    let taken = player.start(&["hud"], Incoming::Parked("taken".into())).await;
    assert!(matches!(taken, Err(AppError::AlreadyExists(_))));
    assert_eq!(player.files(), before);

    let swap = player.start(&["hud", "2 hud"], Incoming::Parked("hud".into())).await.expect("swap");
    swap.finish().await;
    let files = player.files();
    assert_eq!(files["custom/hud/a.res"], "custom_disabled/hud/a.res");
    assert_eq!(files["custom_disabled/2 hud/a.res"], "custom/hud/a.res");
    assert_eq!(files["custom_disabled/2 2 hud/a.res"], "custom/2 hud/a.res");
    assert_eq!(files.len(), before.len());
}

#[tokio::test]
async fn a_swap_of_two_huds_with_one_name_is_put_right_too() {
    for cut in 0..=2 {
        let player = Player::new(&["custom/hud/a.res", "custom_disabled/hud/a.res"]);
        let before = player.files();
        let journal = plan(&player.tf2, &["hud".to_owned()], &Incoming::Parked("hud".into())).expect("plan");
        player.cut_off_after(&journal, cut);
        player.recover().await.expect("recover");
        let files = player.files();
        assert_eq!(files.len(), 2);
        assert_eq!(files == before, cut < 2, "cut off after {cut} moves");
    }
}

#[tokio::test]
async fn what_cannot_go_back_yet_is_tried_again() {
    let player = Player::new(&["custom/toonhud/a.res", "custom_disabled/ray/a.res"]);
    let before = player.files();
    let journal = plan(&player.tf2, &["toonhud".to_owned()], &Incoming::Parked("ray".into())).expect("plan");
    player.cut_off_after(&journal, 1);
    // The folder it belongs in is gone for a moment (a drive that is away).
    let away = player.tf2.tf_dir.join("away");
    std::fs::rename(&player.tf2.custom_dir, &away).expect("rename");
    assert!(player.recover().await.is_err());
    assert!(player.has_note());
    std::fs::rename(&away, &player.tf2.custom_dir).expect("rename");
    player.recover().await.expect("recover");
    assert_eq!(player.files(), before);
}

#[tokio::test]
async fn a_note_that_points_elsewhere_moves_nothing() {
    let player = Player::new(&PACKED);
    let before = player.files();
    std::fs::create_dir_all(player.tf2.staging_dir()).expect("mkdir");
    for note in [
        r#"{"steps":[{"park":true,"from":"../../x","to":"toonhud"}],"download":null}"#,
        "not json",
    ] {
        std::fs::write(Journal::path(&player.tf2), note).expect("write");
        player.recover().await.expect("recover");
        assert!(player.files() == before && !player.has_note());
    }
}
