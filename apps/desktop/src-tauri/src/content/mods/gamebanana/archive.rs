//! Opens a file from GameBanana. Anybody can upload there, so nothing about
//! it is trusted: its kind comes from its first bytes, only game content
//! comes out, never links or programs, and every size and count has a limit.
//!
//! Files are written under a number (`raw/0`, `raw/1`…), never under the name
//! the archive gives them; [`super::layout`] decides where each one belongs.

use std::collections::HashMap;
use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};

use sevenz_rust2::{ArchiveReader, Password};
use sha2::{Digest, Sha256};
use tokio_util::sync::CancellationToken;

use super::refused;
use crate::content::{available_space, DISK_MARGIN};
use crate::custom::detect::{is_chunk_of, is_vpk_chunk, read_tree, vpk_dir_stem, vpk_entries};
use crate::error::{AppError, AppResult};

/// What TF2 reads from a mod. Programs, plugins, scripts that run
/// (`nut`, `lua`) and installers are left out by not being here.
const GAME_FILES: [&str; 35] = [
    "res", "txt", "vtf", "vmt", "wav", "mp3", "vdf", "png", "ttf", "otf", "dat", "rc", "cfg", "md", "pcf", "mdl",
    "vvd", "vtx", "phy", "ani", "bsp", "nav", "vcd", "image", "webm", "bik", "jpg", "tga", "ogg", "raw", "pop", "vfe",
    "lst", "vfont", "ain",
];
const ARCHIVES: [&str; 3] = ["zip", "rar", "7z"];
const PROGRAMS: [&str; 9] = ["exe", "msi", "dll", "so", "bat", "jar", "smx", "sp", "nut"];

const MAX_ENTRIES: usize = 100_000;
const MAX_FILES: usize = 20_000;
const MAX_UNPACKED: u64 = 2 * 1024 * 1024 * 1024;
/// Memory a rar or 7z may ask for.
const MAX_MEMORY: u64 = 512 * 1024 * 1024;

/// A file that came out.
#[derive(Debug, Clone)]
pub struct Item {
    /// Its name in the archive, `/`-separated. Files of a VPK have the VPK's
    /// name in front: `My Skin.vpk/materials/a.vtf`.
    pub path: String,
    /// How much of `path` is the VPK's name.
    pub vpk: Option<usize>,
    pub size: u64,
    pub sha256: String,
    pub raw: PathBuf,
}

#[derive(Debug, Default)]
pub struct Unpacked {
    pub items: Vec<Item>,
    /// It holds another archive, which stays closed.
    pub nested: bool,
    /// It holds programs or server plugins, which are left out.
    pub programs: bool,
}

pub fn damaged(e: impl std::fmt::Display) -> AppError {
    log::warn!("gamebanana: archive refused: {e}");
    refused("MOD_DAMAGED", format!("This file could not be unpacked: {e}."))
}

fn too_large() -> AppError {
    refused("MOD_TOO_LARGE", "This file is too large to install here.")
}

fn locked() -> AppError {
    refused("MOD_LOCKED", "This file has a password, so it can't be installed here.")
}

fn extension(path: &str) -> Option<String> {
    let (_, ext) = path.rsplit('/').next()?.rsplit_once('.')?;
    Some(ext.to_ascii_lowercase())
}

/// The name with `/` only. A name that would leave the folder refuses the
/// whole archive: no honest mod has one.
pub fn clean_name(name: &str) -> AppResult<String> {
    let path = name.replace('\\', "/");
    let path = path.trim_start_matches("./");
    let drive = path.as_bytes().get(1) == Some(&b':');
    if path.starts_with('/') || drive || path.contains('\0') || path.split('/').any(|part| part == "..") {
        return Err(AppError::UnsafePath(name.chars().take(200).collect()));
    }
    Ok(path.to_owned())
}

/// Writes one file: hashes it, and stops at the size limit or a cancel.
struct Sink<'a> {
    out: BufWriter<File>,
    hash: Sha256,
    size: u64,
    left: u64,
    cancel: &'a CancellationToken,
    stopped: Option<AppError>,
}

impl Sink<'_> {
    fn stop(&mut self, e: AppError) -> std::io::Error {
        self.stopped = Some(e);
        std::io::Error::other("stopped")
    }
}

impl Write for Sink<'_> {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        if self.cancel.is_cancelled() {
            return Err(self.stop(AppError::Cancelled));
        }
        let size = self.size + buf.len() as u64;
        if size > self.left {
            return Err(self.stop(too_large()));
        }
        if let Err(e) = self.out.write_all(buf) {
            return Err(self.stop(e.into()));
        }
        self.hash.update(buf);
        self.size = size;
        Ok(buf.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        self.out.flush()
    }
}

struct Unpacker<'a> {
    dir: &'a Path,
    cancel: &'a CancellationToken,
    progress: &'a dyn Fn(u64, u64),
    out: Unpacked,
    written: u64,
    /// For progress: files written, and files known to come.
    done: u64,
    total: u64,
}

impl Unpacker<'_> {
    /// The cleaned name of a file worth unpacking.
    fn wants(&mut self, name: &str, in_vpk: bool) -> AppResult<Option<String>> {
        let path = clean_name(name)?;
        if path.split('/').any(|part| part.starts_with('.') || part == "__MACOSX") {
            return Ok(None);
        }
        let Some(ext) = extension(&path) else { return Ok(None) };
        let ext = ext.as_str();
        self.out.nested |= ARCHIVES.contains(&ext);
        self.out.programs |= PROGRAMS.contains(&ext);
        Ok((GAME_FILES.contains(&ext) || (ext == "vpk" && !in_vpk)).then_some(path))
    }

    /// Checks what is about to be unpacked against the limits and the disk.
    fn expect(&mut self, files: usize, bytes: u64) -> AppResult<()> {
        if self.out.items.len() + files > MAX_FILES {
            return Err(refused("MOD_TOO_LARGE", "This file holds too many files to install here."));
        }
        if self.written.saturating_add(bytes) > MAX_UNPACKED {
            return Err(too_large());
        }
        let (needed, available) = (bytes.saturating_add(DISK_MARGIN), available_space(self.dir)?);
        if available < needed {
            return Err(AppError::DiskSpace { needed, available });
        }
        self.total += files as u64;
        Ok(())
    }

    /// Writes one file with what `fill` gives.
    fn add(&mut self, path: String, vpk: Option<usize>, fill: impl FnOnce(&mut Sink) -> Result<(), String>) -> AppResult<()> {
        if self.out.items.len() >= MAX_FILES {
            return Err(refused("MOD_TOO_LARGE", "This file holds too many files to install here."));
        }
        let raw = self.dir.join(self.done.to_string());
        let mut sink = Sink {
            out: BufWriter::new(File::create(&raw)?),
            hash: Sha256::new(),
            size: 0,
            left: MAX_UNPACKED.saturating_sub(self.written),
            cancel: self.cancel,
            stopped: None,
        };
        let filled = fill(&mut sink);
        if let Some(e) = sink.stopped.take() {
            return Err(e);
        }
        filled.map_err(damaged)?;
        sink.flush()?;
        self.written += sink.size;
        self.out.items.push(Item {
            path,
            vpk,
            size: sink.size,
            sha256: hex::encode(sink.hash.finalize()),
            raw,
        });
        self.done += 1;
        (self.progress)(self.done, self.total.max(self.done));
        Ok(())
    }

    fn copy(&mut self, path: String, vpk: Option<usize>, from: &mut dyn Read) -> AppResult<()> {
        self.add(path, vpk, |sink| {
            std::io::copy(from, sink).map(|_| ()).map_err(|e| e.to_string())
        })
    }

    fn zip(&mut self, archive: impl Read + Seek) -> AppResult<()> {
        let mut zip = zip::ZipArchive::new(archive).map_err(damaged)?;
        if zip.len() > MAX_ENTRIES {
            return Err(too_large());
        }
        let mut wanted = Vec::new();
        let mut bytes = 0u64;
        for i in 0..zip.len() {
            let file = zip.by_index_raw(i).map_err(damaged)?;
            let name = String::from_utf8_lossy(file.name_raw()).into_owned();
            let name = file.name().map_or(name, std::borrow::Cow::into_owned);
            if !file.is_file() || file.is_symlink() {
                clean_name(&name)?;
                continue;
            }
            if let Some(path) = self.wants(&name, false)? {
                if file.encrypted() {
                    return Err(locked());
                }
                bytes = bytes.saturating_add(file.size());
                wanted.push((i, path));
            }
        }
        self.expect(wanted.len(), bytes)?;
        for (i, path) in wanted {
            let mut file = zip.by_index(i).map_err(damaged)?;
            self.copy(path, None, &mut file)?;
        }
        Ok(())
    }

    fn rar(&mut self, archive: impl Read + Seek) -> AppResult<()> {
        let mut limits = rar_reader::Limits::default();
        limits.max_memory = MAX_MEMORY;
        limits.max_entry_size = MAX_UNPACKED;
        limits.max_total_size = MAX_UNPACKED;
        limits.max_entries = MAX_ENTRIES as u32;
        limits.max_volumes = 1;
        limits.sfx_search = 0;
        let mut rar = rar_reader::Archive::with_limits(archive, limits).map_err(damaged)?;
        let mut wanted = Vec::new();
        let mut bytes = 0u64;
        for (i, entry) in rar.entries().iter().enumerate() {
            if !entry.is_file() {
                clean_name(&entry.name)?;
                continue;
            }
            if let Some(path) = self.wants(&entry.name, false)? {
                if entry.encrypted {
                    return Err(locked());
                }
                bytes = bytes.saturating_add(entry.size);
                wanted.push((i, path));
            }
        }
        self.expect(wanted.len(), bytes)?;
        for (i, path) in wanted {
            self.add(path, None, |sink| rar.extract(i, sink).map(|_| ()).map_err(|e| e.to_string()))?;
        }
        Ok(())
    }

    fn sevenz(&mut self, archive: impl Read + Seek) -> AppResult<()> {
        let failed = |e: sevenz_rust2::Error| match e {
            sevenz_rust2::Error::PasswordRequired => locked(),
            e => damaged(e),
        };
        let memory = (MAX_MEMORY / 1024) as usize;
        let mut sevenz = ArchiveReader::new_with_memory_limit(archive, Password::empty(), memory).map_err(failed)?;
        let mut wanted = HashMap::new();
        let (mut bytes, mut all) = (0u64, 0u64);
        let entries = &sevenz.archive().files;
        if entries.len() > MAX_ENTRIES {
            return Err(too_large());
        }
        for entry in entries {
            all = all.saturating_add(entry.size);
            if entry.is_directory || entry.is_anti_item || is_link(entry) {
                clean_name(&entry.name)?;
                continue;
            }
            if let Some(path) = self.wants(&entry.name, false)? {
                bytes = bytes.saturating_add(entry.size);
                wanted.insert(entry.name.clone(), path);
            }
        }
        // Files are packed together, so the ones left out are decoded too.
        if all > MAX_UNPACKED {
            return Err(too_large());
        }
        self.expect(wanted.len(), bytes)?;
        let mut stopped = None;
        let read = sevenz.for_each_entries(|entry, data| {
            let Some(path) = wanted.remove(&entry.name) else {
                return Ok(true);
            };
            match self.copy(path, None, data) {
                Ok(()) => Ok(true),
                Err(e) => {
                    stopped = Some(e);
                    Err(std::io::Error::other("stopped").into())
                }
            }
        });
        match stopped {
            Some(e) => Err(e),
            None => read.map_err(failed),
        }
    }

    /// Replaces the VPKs by the files in them: TF2 does not load a VPK from
    /// inside a folder of `tf/custom`.
    fn open_vpks(&mut self) -> AppResult<()> {
        let (vpks, items): (Vec<Item>, Vec<Item>) = std::mem::take(&mut self.out.items)
            .into_iter()
            .partition(|item| extension(&item.path).as_deref() == Some("vpk"));
        self.out.items = items;
        for vpk in &vpks {
            if !is_chunk(vpk, &vpks) {
                self.vpk(vpk, &vpks)?;
            }
        }
        for vpk in vpks {
            std::fs::remove_file(vpk.raw)?;
        }
        Ok(())
    }

    fn vpk(&mut self, vpk: &Item, all: &[Item]) -> AppResult<()> {
        let tree = read_tree(&vpk.raw).map_err(|e| damaged(format!("{} is not a VPK ({e:?})", vpk.path)))?;
        let entries = vpk_entries(&tree).map_err(|e| damaged(format!("{} is broken ({e:?})", vpk.path)))?;
        if entries.len() > MAX_ENTRIES {
            return Err(too_large());
        }
        let mut wanted = Vec::new();
        for entry in entries {
            if let Some(path) = self.wants(&entry.path, true)? {
                wanted.push((path, entry));
            }
        }
        let bytes = wanted.iter().fold(0u64, |sum, (_, e)| sum.saturating_add(e.size));
        self.expect(wanted.len(), bytes)?;
        let mut own = File::open(&vpk.raw)?;
        let mut chunks: HashMap<u16, File> = HashMap::new();
        for (path, entry) in wanted {
            let preload = tree.get(entry.preload.clone()).ok_or_else(|| damaged("a file in a VPK is cut off"))?;
            let (file, at, len) = match (&entry.data, &entry.chunk) {
                (Some(range), _) => (&mut own, range.start as u64, range.len() as u64),
                (None, Some((number, range))) => {
                    if !chunks.contains_key(number) {
                        chunks.insert(*number, open_chunk(vpk, all, *number)?);
                    }
                    let Some(file) = chunks.get_mut(number) else { continue };
                    (file, range.start, range.end - range.start)
                }
                (None, None) => continue,
            };
            file.seek(SeekFrom::Start(at))?;
            let mut data = preload.chain(file.take(len));
            self.copy(format!("{}/{path}", vpk.path), Some(vpk.path.len()), &mut data)?;
            let got = self.out.items.last().map_or(0, |item| item.size);
            if got != entry.size {
                return Err(damaged("a file in a VPK is cut off"));
            }
        }
        Ok(())
    }
}

/// A data part that its `_dir.vpk` is here for.
fn is_chunk(vpk: &Item, all: &[Item]) -> bool {
    let name = vpk.path.to_ascii_lowercase();
    is_vpk_chunk(&name)
        && all.iter().any(|item| {
            let other = item.path.to_ascii_lowercase();
            vpk_dir_stem(&other).is_some_and(|stem| is_chunk_of(stem, &name))
        })
}

/// `<name>_NNN.vpk`, the part of `<name>_dir.vpk` that holds the data.
fn open_chunk(vpk: &Item, all: &[Item], number: u16) -> AppResult<File> {
    let lower = vpk.path.to_ascii_lowercase();
    let end = format!("_{number:03}.vpk");
    let chunk = vpk_dir_stem(&lower).and_then(|stem| {
        all.iter().find(|item| {
            let name = item.path.to_ascii_lowercase();
            name.ends_with(&end) && is_chunk_of(stem, &name)
        })
    });
    match chunk {
        Some(item) => Ok(File::open(&item.raw)?),
        None => Err(damaged(format!("{} needs a part that is not in this file", vpk.path))),
    }
}

/// A Unix or Windows link: the mode is in the upper half of the attributes.
fn is_link(entry: &sevenz_rust2::ArchiveEntry) -> bool {
    const REPARSE_POINT: u32 = 0x400;
    const UNIX_MODE: u32 = 0x8000;
    let attributes = entry.windows_attributes;
    let unix_link = attributes & UNIX_MODE != 0 && (attributes >> 16) & 0o170_000 == 0o120_000;
    entry.has_windows_attributes && (unix_link || attributes & REPARSE_POINT != 0)
}

/// Unpacks `archive` (called `name` on GameBanana) into `dir`, a new folder.
pub fn unpack(
    archive: &Path,
    name: &str,
    dir: &Path,
    cancel: &CancellationToken,
    progress: &dyn Fn(u64, u64),
) -> AppResult<Unpacked> {
    std::fs::create_dir_all(dir)?;
    let mut magic = [0u8; 8];
    let mut file = File::open(archive)?;
    let read = file.read(&mut magic)?;
    file.seek(SeekFrom::Start(0))?;
    let mut out = Unpacker {
        dir,
        cancel,
        progress,
        out: Unpacked::default(),
        written: 0,
        done: 0,
        total: 0,
    };
    let mut file = BufReader::new(file);
    match &magic[..read] {
        [b'P', b'K', ..] => out.zip(file)?,
        [b'R', b'a', b'r', b'!', ..] => out.rar(file)?,
        [b'7', b'z', 0xbc, 0xaf, 0x27, 0x1c, ..] => out.sevenz(file)?,
        // A VPK or a map that is not in an archive.
        [0x34, 0x12, 0xaa, 0x55, ..] | [b'V', b'B', b'S', b'P', ..] => {
            let vpk = magic[0] == 0x34;
            let stem = name.rsplit('/').next().unwrap_or(name);
            let ending = if vpk { ".vpk" } else { ".bsp" };
            let path = if stem.to_ascii_lowercase().ends_with(ending) { stem.to_owned() } else { format!("{stem}{ending}") };
            out.expect(1, std::fs::metadata(archive)?.len())?;
            out.copy(clean_name(&path)?, None, &mut file)?;
        }
        _ => {
            return Err(refused(
                "MOD_UNUSABLE",
                "This file is not a zip, 7z, rar, VPK or map, so it can't be installed here.",
            ))
        }
    }
    out.open_vpks()?;
    Ok(out.out)
}
