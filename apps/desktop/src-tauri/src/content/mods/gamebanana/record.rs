//! What Titan remembers about an installed GameBanana mod, in a small file in
//! the mod's own folder: so it moves, is turned off and is deleted with it.

use std::path::Path;

use serde::{Deserialize, Serialize};

use super::api::{IMAGE_PREFIX, PAGE_PREFIX};
use crate::content::manifest::LocalFile;

pub const RECORD_FILE: &str = ".gamebanana.json";
pub const FOLDER_PREFIX: &str = "gamebanana-";
const MAX_RECORD: u64 = 16 * 1024 * 1024;

/// Its folder in `tf/custom`, and its key for jobs and progress.
pub fn key_of(id: u64) -> String {
    format!("{FOLDER_PREFIX}{id}")
}

/// The mod a folder or key belongs to by its name.
pub fn id_of(name: &str) -> Option<u64> {
    let name = name.to_ascii_lowercase();
    let id = name.strip_prefix(FOLDER_PREFIX)?.parse().ok()?;
    (id > 0 && key_of(id) == name).then_some(id)
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Record {
    pub id: u64,
    pub name: String,
    pub author: String,
    #[serde(default)]
    pub picture: Option<String>,
    #[serde(default)]
    pub licence: String,
    #[serde(default)]
    pub version: String,
    pub file_id: u64,
    pub file_name: String,
    pub md5: String,
    /// The parts of the archive the player took, and whether with configs.
    #[serde(default)]
    pub parts: Vec<String>,
    #[serde(default)]
    pub configs: bool,
    /// When the newest file on the mod's page was added, as of this install:
    /// a newer one is an update.
    #[serde(default)]
    pub newest: i64,
    pub installed_at: u64,
    pub files: Vec<LocalFile>,
}

/// Where an installed mod comes from, for the Installations page.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    pub id: u64,
    pub name: String,
    pub author: String,
    pub picture: Option<String>,
    pub url: String,
    pub version: String,
    pub licence: String,
    pub file_id: u64,
}

impl From<Record> for Source {
    fn from(r: Record) -> Self {
        Self {
            url: format!("{PAGE_PREFIX}{}", r.id),
            // The file is in the player's folder: anything could be in it.
            picture: r.picture.filter(|p| p.starts_with(IMAGE_PREFIX)),
            id: r.id,
            name: r.name,
            author: r.author,
            version: r.version,
            licence: r.licence,
            file_id: r.file_id,
        }
    }
}

/// The record in `dir`, when it belongs to the mod the folder is named after.
pub fn read(dir: &Path) -> Option<Record> {
    let id = id_of(&dir.file_name()?.to_string_lossy())?;
    let path = dir.join(RECORD_FILE);
    if std::fs::metadata(&path).ok()?.len() > MAX_RECORD {
        return None;
    }
    let record: Record = serde_json::from_slice(&std::fs::read(path).ok()?).ok()?;
    (record.id == id && !record.name.is_empty()).then_some(record)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folders_belong_to_mods_by_their_exact_name() {
        assert_eq!(id_of("gamebanana-25900"), Some(25900));
        assert_eq!(id_of("GameBanana-25900"), Some(25900));
        for name in ["gamebanana-", "gamebanana-0", "gamebanana-007", "gamebanana-1 copy", "titan-1", "25900"] {
            assert_eq!(id_of(name), None, "{name}");
        }
    }

    #[test]
    fn a_record_is_read_back_and_never_trusted() {
        let dir = tempfile::tempdir().expect("tempdir");
        let folder = dir.path().join("gamebanana-5");
        std::fs::create_dir_all(&folder).expect("mkdir");
        assert_eq!(read(&folder), None);
        let mut record = Record {
            id: 5,
            name: "Mod".into(),
            author: "A".into(),
            picture: Some(format!("{IMAGE_PREFIX}img/a.jpg")),
            licence: String::new(),
            version: "1".into(),
            file_id: 9,
            file_name: "a.zip".into(),
            md5: "x".into(),
            parts: vec![String::new()],
            configs: false,
            newest: 3,
            installed_at: 1,
            files: Vec::new(),
        };
        let write = |record: &Record| {
            std::fs::write(folder.join(RECORD_FILE), serde_json::to_vec(record).expect("json")).expect("write");
        };
        write(&record);
        assert_eq!(read(&folder), Some(record.clone()));
        let source = Source::from(record.clone());
        assert_eq!(source.url, "https://gamebanana.com/mods/5");
        assert!(source.picture.is_some());

        record.picture = Some("https://example.com/track.png".into());
        assert_eq!(Source::from(record.clone()).picture, None);
        record.id = 6;
        write(&record);
        assert_eq!(read(&folder), None, "another mod's record");
        std::fs::write(folder.join(RECORD_FILE), "{").expect("write");
        assert_eq!(read(&folder), None);
    }
}
