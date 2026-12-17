//! GameBanana answers recorded from apiv11 (trimmed, with a few broken and
//! hidden records added), so no test reaches the network.

use serde_json::{json, Value};

use super::api::{self, Sort};
use super::parse;

fn fixture(name: &str) -> Value {
    let text = match name {
        "categories" => include_str!("fixtures/categories.json"),
        "index" => include_str!("fixtures/index.json"),
        "profile" => include_str!("fixtures/profile-25900.json"),
        _ => unreachable!(),
    };
    serde_json::from_str(text).unwrap()
}

#[test]
fn categories_skip_obsolete_and_broken_ones() {
    let found = parse::categories(&fixture("categories")).unwrap();
    let names: Vec<_> = found.iter().map(|c| (c.id, c.name.as_str(), c.count)).collect();
    assert_eq!(names, [(163, "Castaways", 575), (1644, "GUIs", 2736), (5371, "Maps", 0)]);
}

#[test]
fn categories_that_are_not_a_list_say_gamebanana_changed() {
    let e = parse::categories(&json!({ "_sErrorCode": "x" })).unwrap_err();
    assert_eq!(e.code(), "GAMEBANANA_CHANGED");
}

#[test]
fn a_page_keeps_shown_mods_and_tolerates_odd_fields() {
    let page = parse::page(Some(&fixture("index")), 1).unwrap();
    let ids: Vec<_> = page.mods.iter().map(|m| m.id).collect();
    // Rated, warned, not-a-mod, other game and no-files records are hidden.
    assert_eq!(ids, [26852, 30001]);
    assert!(page.more);
    let eve = &page.mods[0];
    assert_eq!(eve.name, "e.v.e HUD");
    assert_eq!(eve.author, "Someone");
    assert_eq!(eve.category, "GUIs");
    assert_eq!(eve.updated, 1_500_000_000);
    assert_eq!((eve.likes, eve.views), (120, 45_000));
    assert_eq!(
        eve.picture.as_deref(),
        Some("https://images.gamebanana.com/img/ss/mods/220-90_5c7a.jpg")
    );
    let bare = &page.mods[1];
    assert_eq!((bare.picture.as_deref(), bare.author.as_str()), (None, ""));
    assert_eq!(bare.added, 1_600_000_000);
}

#[test]
fn an_empty_answer_is_an_empty_page_and_a_missing_list_is_a_change() {
    let empty = parse::page(None, 3).unwrap();
    assert!(empty.mods.is_empty() && !empty.more);
    assert_eq!(empty.page, 3);
    let e = parse::page(Some(&json!({ "_aMetadata": {} })), 1).unwrap_err();
    assert_eq!(e.code(), "GAMEBANANA_CHANGED");
}

#[test]
fn the_last_page_has_no_more() {
    let v = json!({
        "_aMetadata": { "_nRecordCount": 30, "_bIsComplete": true, "_nPerpage": 15 },
        "_aRecords": [{ "_idRow": 1, "_sName": "A" }],
    });
    assert!(!parse::page(Some(&v), 2).unwrap().more);
    assert!(parse::page(Some(&v), 1).unwrap().more);
}

#[test]
fn mod_25900_reads_with_its_files_pictures_and_licence() {
    let page = parse::mod_page(Some(&fixture("profile")), 25900).unwrap().unwrap();
    assert_eq!(page.name, "smiley class portraits");
    assert_eq!(page.author, "therealdeal594");
    assert_eq!(page.category, "Icons");
    assert_eq!(page.downloads, 753);
    assert_eq!(page.url, "https://gamebanana.com/mods/25900");
    assert_eq!(
        page.licence,
        "This work is licensed under a Creative Commons Attribution-NonCommercial-NoDerivs 4.0 Unported License."
    );
    assert_eq!(page.licence_name, "CC BY-NC-ND 4.0");
    assert!(page.description.starts_with("original post from r/tf2\nif you want"));
    // Only GameBanana's own image host, and plain file names.
    assert_eq!(
        page.pictures,
        [
            "https://images.gamebanana.com/img/ss/mods/530-90_5f33794795de2.jpg",
            "https://images.gamebanana.com/img/ss/mods/5f33767b093a6.jpg",
        ]
    );
    // Files served from elsewhere and archived files are dropped; a file
    // still being scanned is listed but not clean.
    let files: Vec<_> = page.files.iter().map(|f| (f.id, f.clean)).collect();
    assert_eq!(files, [(479947, true), (479948, false)]);
    let zip = &page.files[0];
    assert_eq!(zip.md5, "6ad52c503740be19fa05fa901f00d012");
    assert_eq!(zip.size, 54_965_743);
    assert_eq!(page.files[1].size, 1024);
}

#[test]
fn hidden_and_missing_mods_are_not_found() {
    assert_eq!(parse::mod_page(None, 25900).unwrap(), None);
    for (key, value) in [
        ("_bIsWithheld", json!(true)),
        ("_bIsTrashed", json!(true)),
        ("_bIsPrivate", json!(true)),
        ("_bHasContentRatings", json!(true)),
        ("_aContentRatings", json!({ "st": "Sexual Themes" })),
        ("_sInitialVisibility", json!("hide")),
        ("_aGame", json!({ "_idRow": 1 })),
    ] {
        let mut v = fixture("profile");
        v[key] = value;
        assert_eq!(parse::mod_page(Some(&v), 25900).unwrap(), None, "{key}");
    }
    // An empty ratings list (PHP's `[]`) is not a rating.
    let mut v = fixture("profile");
    v["_aContentRatings"] = json!([]);
    assert!(parse::mod_page(Some(&v), 25900).unwrap().is_some());
}

#[test]
fn a_profile_for_another_id_is_a_change() {
    let e = parse::mod_page(Some(&fixture("profile")), 1).unwrap_err();
    assert_eq!(e.code(), "GAMEBANANA_CHANGED");
}

#[test]
fn html_becomes_plain_text() {
    assert_eq!(parse::plain("a<br>b<br /><br><br>c &amp; d&nbsp;&lt;e&gt;"), "a\nb\n\nc & d <e>");
    assert_eq!(parse::plain("<p>one</p><p>two</p><b>bold</b> <broken"), "one\n\ntwo\nbold");
    assert_eq!(parse::plain(""), "");
}

#[test]
fn a_licence_is_named_in_a_few_words() {
    let link = |path: &str| format!("<a rel=\"license\" href=\"https://creativecommons.org/{path}/\">x</a>");
    assert_eq!(parse::licence_name(&link("licenses/by/3.0")), "CC BY 3.0");
    assert_eq!(parse::licence_name(&link("publicdomain/zero/1.0")), "CC0 1.0");
    assert_eq!(parse::licence_name("Do not reupload, even if edited."), "Own terms");
    assert_eq!(parse::licence_name("https://creativecommons.org/licenses/"), "Own terms");
    for none in ["", "N/A", "<p> </p>"] {
        assert_eq!(parse::licence_name(none), "", "{none}");
    }
}

#[test]
fn addresses_are_built_in_one_place() {
    assert!(api::categories_url().ends_with("/Mod/Categories?_idGameRow=297&_sSort=a_to_z&_bShowEmpty=true"));
    assert!(api::index_url(None, Sort::Popular, 2).ends_with(
        "/Mod/Index?_nPage=2&_nPerpage=24&_sSort=Generic_MostDownloaded&_aFilters%5BGeneric_Game%5D=297"
    ));
    assert!(api::index_url(Some(1644), Sort::Newest, 1).ends_with("_sSort=Generic_Newest&_aFilters%5BGeneric_Category%5D=1644"));
    assert!(api::search_url("ma hud&x=1", 1).contains("_sSearchString=ma+hud%26x%3D1&"));
    assert!(api::multi_url(&[1, 2], "_idRow,_aFiles").ends_with("/Mod/Multi?_csvRowIds=1%2C2&_csvProperties=_idRow%2C_aFiles"));
    assert!(api::profile_url(25900).ends_with("/Mod/25900/ProfilePage"));
    assert_eq!(api::download_url(479947), "https://gamebanana.com/dl/479947");
    // Tests never reach GameBanana.
    assert!(api::categories_url().starts_with("http://127.0.0.1:9/"));
}
