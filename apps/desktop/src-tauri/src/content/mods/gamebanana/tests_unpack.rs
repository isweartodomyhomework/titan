//! Archives made here, honest and hostile ones.

use std::io::{Cursor, Write};
use std::path::{Path, PathBuf};

use sevenz_rust2::{ArchiveEntry, ArchiveWriter};
use tokio_util::sync::CancellationToken;
use zip::write::SimpleFileOptions;

use super::archive::{self, Unpacked};
use super::layout;
use crate::content::mods::tests::zip;
use crate::custom::detect::build_vpk;
use crate::error::{AppError, AppResult};

fn open_as(name: &str, data: &[u8]) -> (tempfile::TempDir, AppResult<Unpacked>) {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("1.archive");
    std::fs::write(&path, data).expect("write");
    let raw = dir.path().join("raw");
    let unpacked = archive::unpack(&path, name, &raw, &CancellationToken::new(), &|_, _| {});
    (dir, unpacked)
}

fn open(data: &[u8]) -> (tempfile::TempDir, Unpacked) {
    let (dir, unpacked) = open_as("mod.zip", data);
    (dir, unpacked.expect("unpack"))
}

fn refused(data: &[u8]) -> AppError {
    open_as("mod.zip", data).1.expect_err("refused")
}

/// The files that came out and what is in them.
fn files(unpacked: &Unpacked) -> Vec<(String, String)> {
    let read = |path: &PathBuf| String::from_utf8(std::fs::read(path).expect("read")).expect("text");
    let mut files: Vec<(String, String)> = unpacked
        .items
        .iter()
        .map(|item| (item.path.clone(), read(&item.raw)))
        .collect();
    files.sort();
    files
}

fn pairs(files: &[(&str, &str)]) -> Vec<(String, String)> {
    files
        .iter()
        .map(|(path, text)| ((*path).to_owned(), (*text).to_owned()))
        .collect()
}

fn sevenz(files: &[(&str, &[u8], u32)]) -> Vec<u8> {
    let mut out = ArchiveWriter::new(Cursor::new(Vec::new())).expect("writer");
    for (name, data, attributes) in files {
        let mut entry = ArchiveEntry::new_file(name);
        entry.has_windows_attributes = *attributes != 0;
        entry.windows_attributes = *attributes;
        out.push_archive_entry(entry, Some(*data)).expect("entry");
    }
    out.finish().expect("finish").into_inner()
}

fn crc32(data: &[u8]) -> u32 {
    !data.iter().fold(!0u32, |crc, byte| {
        (0..8).fold(crc ^ u32::from(*byte), |crc, _| (crc >> 1) ^ (0xedb8_8320 & (crc & 1).wrapping_neg()))
    })
}

fn vint(mut n: usize) -> Vec<u8> {
    let mut out = Vec::new();
    while n >= 0x80 {
        out.push((n as u8 & 0x7f) | 0x80);
        n >>= 7;
    }
    out.push(n as u8);
    out
}

/// A RAR 5 archive with stored files; `link` makes one a Unix link.
fn rar(files: &[(&str, &[u8], Option<&str>)]) -> Vec<u8> {
    let block = |header: Vec<u8>| {
        let sized = [vint(header.len()), header].concat();
        [crc32(&sized).to_le_bytes().to_vec(), sized].concat()
    };
    let mut out = b"Rar!\x1a\x07\x01\x00".to_vec();
    out.extend(block(vec![1, 0, 0]));
    for (name, data, link) in files {
        let extra = link.map_or_else(Vec::new, |to| {
            let record = [vec![5, 1, 0], vint(to.len()), to.as_bytes().to_vec()].concat();
            [vint(record.len()), record].concat()
        });
        let mut header = vec![2, if extra.is_empty() { 2 } else { 3 }];
        if !extra.is_empty() {
            header.extend(vint(extra.len()));
        }
        header.extend(vint(data.len()));
        header.push(4);
        header.extend(vint(data.len()));
        header.extend(vint(0o100_644));
        header.extend(crc32(data).to_le_bytes());
        header.extend([0, 1]);
        header.extend(vint(name.len()));
        header.extend(name.as_bytes());
        header.extend(extra);
        out.extend(block(header));
        out.extend(*data);
    }
    out.extend(block(vec![5, 0, 0]));
    out
}

/// A version 1 VPK whose files are in numbered parts or, with 0x7fff, after
/// the list: (ext, dir, name, part, offset, length).
fn vpk(files: &[(&str, &str, &str, u16, u32, u32)], after: &[u8]) -> Vec<u8> {
    let mut tree = Vec::new();
    for (ext, dir, name, part, offset, len) in files {
        for text in [ext, dir, name] {
            tree.extend(text.as_bytes());
            tree.push(0);
        }
        tree.extend([0u8; 6]);
        tree.extend(part.to_le_bytes());
        tree.extend(offset.to_le_bytes());
        tree.extend(len.to_le_bytes());
        tree.extend(0xffffu16.to_le_bytes());
        tree.extend([0, 0]);
    }
    tree.push(0);
    let mut out = 0x55aa_1234u32.to_le_bytes().to_vec();
    out.extend(1u32.to_le_bytes());
    out.extend((tree.len() as u32).to_le_bytes());
    out.extend(tree);
    out.extend(after);
    out
}

#[test]
fn zip_7z_and_rar_give_the_same_files_and_no_programs() {
    let want = pairs(&[("Mod/materials/a.vtf", "aaa"), ("Mod/readme.txt", "hi")]);
    let data: [(&str, &[u8]); 5] = [
        ("Mod/materials/a.vtf", b"aaa"),
        ("Mod/setup.exe", b"MZ"),
        ("Mod/addons/x.dll", b"MZ"),
        ("Mod/.hidden/a.vtf", b"x"),
        ("Mod/readme.txt", b"hi"),
    ];
    let archives = [
        zip(&data),
        sevenz(&data.map(|(name, data)| (name, data, 0))),
        rar(&data.map(|(name, data)| (name, data, None))),
    ];
    for (i, archive) in archives.iter().enumerate() {
        let (dir, unpacked) = open(archive);
        assert_eq!(files(&unpacked), want, "archive {i}");
        assert!(unpacked.programs && !unpacked.nested, "archive {i}");
        let raw = std::fs::read_dir(dir.path().join("raw")).expect("raw").count();
        assert_eq!(raw, 2, "archive {i}");
    }
}

#[test]
fn a_path_that_leaves_the_folder_refuses_the_archive() {
    for name in ["../evil.cfg", "a/../../evil.cfg", "/evil.cfg", "C:/evil.cfg", "..\\evil.cfg", "\\\\host\\evil.cfg"] {
        let data: [(&str, &[u8]); 2] = [("materials/a.vtf", b"a"), (name, b"x")];
        for (kind, archive) in [
            ("7z", sevenz(&data.map(|(name, data)| (name, data, 0)))),
            ("rar", rar(&data.map(|(name, data)| (name, data, None)))),
            ("zip", zip(&data)),
        ] {
            let (dir, unpacked) = open_as("mod.zip", &archive);
            // A reader may clean the name itself; then it stays inside.
            let safe = match unpacked {
                Err(AppError::UnsafePath(_)) => true,
                Err(e) => e.code() == "MOD_DAMAGED",
                Ok(unpacked) => unpacked.items.iter().all(|item| archive::clean_name(&item.path).is_ok()),
            };
            assert!(safe, "{kind} {name}");
            assert!(!dir.path().join("evil.cfg").exists(), "{kind} {name}");
        }
        assert!(matches!(archive::clean_name(name), Err(AppError::UnsafePath(_))), "{name}");
    }
    assert!(matches!(refused(&zip(&[("../evil.cfg", b"x")])), AppError::UnsafePath(_)));
}

#[test]
fn links_are_left_out() {
    let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
    writer
        .add_symlink("cfg/a.cfg", "/etc/passwd", SimpleFileOptions::default())
        .expect("link");
    writer
        .start_file("cfg/b.cfg", SimpleFileOptions::default())
        .expect("start");
    writer.write_all(b"b").expect("write");
    let linked = [
        writer.finish().expect("finish").into_inner(),
        sevenz(&[("cfg/a.cfg", b"/etc/passwd", 0xa1ff_8000), ("cfg/b.cfg", b"b", 0)]),
        rar(&[("cfg/a.cfg", b"", Some("/etc/passwd")), ("cfg/b.cfg", b"b", None)]),
    ];
    for (i, archive) in linked.iter().enumerate() {
        assert_eq!(files(&open(archive).1), pairs(&[("cfg/b.cfg", "b")]), "archive {i}");
    }
}

#[test]
fn other_files_locked_ones_and_nested_archives_say_so() {
    assert_eq!(refused(b"<html>not found</html>").code(), "MOD_UNUSABLE");
    assert_eq!(refused(b"").code(), "MOD_UNUSABLE");
    let whole = zip(&[("materials/a.vtf", b"aaaa")]);
    assert_eq!(refused(&whole[..whole.len() / 2]).code(), "MOD_DAMAGED");

    let (_dir, unpacked) = open(&zip(&[("inner.zip", &whole), ("readme.txt", b"hi")]));
    assert!(unpacked.nested);
    assert_eq!(files(&unpacked), pairs(&[("readme.txt", "hi")]));

    // The flag that says "encrypted", in both headers of the first file.
    let mut locked = whole;
    let second = locked
        .windows(4)
        .position(|w| w == b"PK\x01\x02")
        .expect("central header");
    locked[6] |= 1;
    locked[second + 8] |= 1;
    assert_eq!(refused(&locked).code(), "MOD_LOCKED");
}

#[test]
fn an_archive_with_too_many_files_is_refused() {
    let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
    for i in 0..20_001 {
        writer
            .start_file(format!("materials/{i}.vmt"), SimpleFileOptions::default())
            .expect("start");
    }
    assert_eq!(refused(&writer.finish().expect("finish").into_inner()).code(), "MOD_TOO_LARGE");
}

#[test]
fn a_cancel_stops_unpacking() {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("a");
    std::fs::write(&path, zip(&[("materials/a.vtf", b"a")])).expect("write");
    let cancel = CancellationToken::new();
    cancel.cancel();
    let result = archive::unpack(&path, "a.zip", &dir.path().join("raw"), &cancel, &|_, _| {});
    assert!(matches!(result, Err(AppError::Cancelled)), "{result:?}");
}

#[test]
fn vpks_are_opened_also_in_parts() {
    let parts = [
        ("vtf", "materials/x", "a", 0, 0, 3),
        ("vtf", "materials/x", "b", 1, 2, 2),
        ("wav", "sound", "c", 0x7fff, 1, 2),
    ];
    let files_of = |list: &[(&str, &[u8])]| files(&open(&zip(list)).1);
    let dir = vpk(&parts, b"-cc-");
    let found = files_of(&[("Skin_dir.vpk", &dir), ("Skin_000.vpk", b"aaa"), ("skin_001.vpk", b"..bb..")]);
    let want = pairs(&[
        ("Skin_dir.vpk/materials/x/a.vtf", "aaa"),
        ("Skin_dir.vpk/materials/x/b.vtf", "bb"),
        ("Skin_dir.vpk/sound/c.wav", "cc"),
    ]);
    assert_eq!(found, want);

    // A missing or short part is a broken file, not a half mod.
    assert_eq!(refused(&zip(&[("Skin_dir.vpk", &dir), ("Skin_000.vpk", b"aaa")])).code(), "MOD_DAMAGED");
    let short: [(&str, &[u8]); 3] = [("Skin_dir.vpk", &dir), ("Skin_000.vpk", b"a"), ("Skin_001.vpk", b"..bb")];
    assert_eq!(refused(&zip(&short)).code(), "MOD_DAMAGED");

    // Programs, and paths that leave, are refused in a VPK too.
    let bad = build_vpk(1, &[("exe", "bin", "a"), ("vtf", "materials", "a")]);
    let (_dir, unpacked) = open(&zip(&[("a.vpk", &bad)]));
    assert_eq!(files(&unpacked), pairs(&[("a.vpk/materials/a.vtf", "pp")]));
    let bad = build_vpk(1, &[("cfg", "../../cfg", "autoexec")]);
    assert!(matches!(refused(&zip(&[("a.vpk", &bad)])), AppError::UnsafePath(_)));
}

#[test]
fn a_bare_vpk_or_map_is_a_mod_by_itself() {
    let data = build_vpk(2, &[("vtf", "materials", "a")]);
    let (_dir, unpacked) = open_as("My Skin.vpk", &data);
    let unpacked = unpacked.expect("vpk");
    let parts = layout::parts(&unpacked.items, "My Skin.vpk");
    assert_eq!((parts.len(), parts[0].name.as_str()), (1, "My Skin"));
    assert_eq!(parts[0].files[0].path, "materials/a.vtf");

    let (_dir, unpacked) = open_as("koth_x.bsp", b"VBSP and a map");
    let parts = layout::parts(&unpacked.expect("map").items, "koth_x.bsp");
    assert_eq!(parts[0].files[0].path, "maps/koth_x.bsp");
}

/// (name, files) of each part found in a zip with these files.
fn parts_of(paths: &[&str]) -> Vec<(String, Vec<String>)> {
    let list: Vec<(&str, &[u8])> = paths.iter().map(|path| (*path, path.as_bytes())).collect();
    let (_dir, unpacked) = open(&zip(&list));
    layout::parts(&unpacked.items, "My Mod.zip")
        .into_iter()
        .map(|part| (part.name, part.files.into_iter().map(|f| f.path).collect()))
        .collect()
}

fn part(name: &str, files: &[&str]) -> (String, Vec<String>) {
    (name.to_owned(), files.iter().map(|f| (*f).to_owned()).collect())
}

#[test]
fn the_mod_is_found_wherever_the_author_put_it() {
    // At the top, with notes next to it.
    assert_eq!(
        parts_of(&["readme.txt", "Materials/a.vtf", "sound/b.wav"]),
        [part("My Mod", &["materials/a.vtf", "sound/b.wav"])]
    );
    // In folders, one of them called like a game folder.
    assert_eq!(
        parts_of(&["Sounds/x/sound/b.wav"]),
        [part("Sounds / x", &["sound/b.wav"])]
    );
    assert_eq!(
        parts_of(&["tf/custom/Skin/materials/a.vtf", "tf/custom/Skin/models/b.mdl"]),
        [part("tf / custom / Skin", &["materials/a.vtf", "models/b.mdl"])]
    );
    // Bare maps and hit sounds go where TF2 looks for them.
    assert_eq!(parts_of(&["koth_x.bsp"]), [part("My Mod", &["maps/koth_x.bsp"])]);
    assert_eq!(parts_of(&["HitSound.wav"]), [part("My Mod", &["sound/ui/hitsound.wav"])]);
    // Nothing of TF2's, and server plugins.
    assert!(parts_of(&["readme.txt", "picture.png"]).is_empty());
    assert!(parts_of(&["addons/sourcemod/scripts/a.txt", "addons/sourcemod/configs/b.cfg"]).is_empty());
}

#[test]
fn the_two_looks_of_mod_25900_are_two_parts() {
    let of = |look: &str| format!("{look}/materials/vgui/class_portraits/demo.vtf");
    let (one, two) = (of("smiley_class_portraits"), of("transparent_smiley_class_portraits"));
    let file = ["materials/vgui/class_portraits/demo.vtf"];
    assert_eq!(
        parts_of(&["readme.md", &one, &two]),
        [part("smiley_class_portraits", &file), part("transparent_smiley_class_portraits", &file)]
    );
}

#[test]
fn a_hud_is_its_whole_folder() {
    let found = parts_of(&[
        "hud-main/info.vdf",
        "hud-main/resource/clientscheme.res",
        "hud-main/#customizations/big/resource/ui/a.res",
        "hud-main/cfg/hud.cfg",
        "Other skin/materials/a.vtf",
    ]);
    assert_eq!(
        found,
        [
            part(
                "hud-main",
                &["info.vdf", "resource/clientscheme.res", "#customizations/big/resource/ui/a.res", "cfg/hud.cfg"]
            ),
            part("Other skin", &["materials/a.vtf"]),
        ]
    );
}

#[test]
fn names_windows_cannot_hold_are_left_out() {
    let found = parts_of(&["materials/con.vtf", "materials/a?.vtf", "materials/ok.vtf"]);
    assert_eq!(found, [part("My Mod", &["materials/ok.vtf"])]);
}

/// The real archive of mod 25900, when the path to it is given.
#[test]
#[ignore = "needs GAMEBANANA_ARCHIVE"]
fn a_real_archive_is_read() {
    let path = std::env::var("GAMEBANANA_ARCHIVE").expect("GAMEBANANA_ARCHIVE");
    let path = Path::new(&path);
    let dir = tempfile::tempdir().expect("tempdir");
    let name = path.file_name().expect("name").to_string_lossy();
    let unpacked = archive::unpack(path, &name, &dir.path().join("raw"), &CancellationToken::new(), &|_, _| {});
    for part in layout::parts(&unpacked.expect("unpack").items, &name) {
        println!("{}: {} files, first {:?}", part.name, part.files.len(), part.files.first());
    }
}
