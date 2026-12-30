//! Access to the music folder. Everything is read-only, and the page can only
//! reach files inside the folder the user has chosen.

use serde::Serialize;
use std::{
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    path::{Component, Path, PathBuf},
    sync::Mutex,
};
use tauri::{ipc::Response, AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

const EXTENSIONS: [&str; 12] = [
    "mp3", "m4a", "m4b", "aac", "flac", "ogg", "oga", "opus", "wav", "jpg", "jpeg", "png",
];
const MAX_READ: u64 = 64 * 1024 * 1024;

#[derive(Default)]
pub struct Library(Mutex<Option<PathBuf>>);

#[derive(Serialize)]
pub struct Entry {
    path: String,
    size: u64,
}

#[derive(Serialize)]
pub struct Listing {
    name: String,
    files: Vec<Entry>,
}

fn wanted(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase)
        .is_some_and(|e| EXTENSIONS.contains(&e.as_str()) || e == "webp")
}

fn list(root: &Path) -> Vec<Entry> {
    let mut files = Vec::new();
    let mut folders = vec![root.to_path_buf()];
    while let Some(folder) = folders.pop() {
        // Folders without permission are skipped, they must not stop the search.
        for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
            let path = entry.path();
            // Links are not followed: they could lead in circles or out of the library.
            let Ok(kind) = entry.file_type() else { continue };
            if kind.is_dir() {
                folders.push(path);
            } else if kind.is_file() && wanted(&path) {
                let (Ok(relative), Ok(meta)) = (path.strip_prefix(root), entry.metadata()) else {
                    continue;
                };
                let parts: Vec<_> = relative.iter().map(|p| p.to_string_lossy()).collect();
                files.push(Entry { path: parts.join("/"), size: meta.len() });
            }
        }
    }
    files.sort_by(|a, b| a.path.cmp(&b.path));
    files
}

fn resolve(root: &Path, relative: &str) -> Option<PathBuf> {
    let relative = Path::new(relative);
    let inside = relative.components().all(|c| matches!(c, Component::Normal(_)));
    (inside && wanted(relative)).then(|| root.join(relative))
}

fn read_range(path: &Path, start: u64, end: u64) -> std::io::Result<Vec<u8>> {
    let mut data = Vec::new();
    let mut file = File::open(path)?;
    file.seek(SeekFrom::Start(start))?;
    file.take(end.saturating_sub(start).min(MAX_READ)).read_to_end(&mut data)?;
    Ok(data)
}

/// The chosen folder is remembered next to the program, like all other data.
fn memory(app: &AppHandle) -> Option<PathBuf> {
    crate::portable::data_dir()
        .or_else(|| app.path().app_local_data_dir().ok())
        .map(|d| d.join("library.txt"))
}

fn open(app: &AppHandle, root: PathBuf) -> Option<Listing> {
    if !root.is_dir() {
        return None;
    }
    let listing = Listing {
        name: root.file_name().unwrap_or(root.as_os_str()).to_string_lossy().into_owned(),
        files: list(&root),
    };
    *app.state::<Library>().0.lock().unwrap() = Some(root);
    Some(listing)
}

#[tauri::command(async)]
pub fn choose_library(app: AppHandle) -> Option<Listing> {
    let root = app.dialog().file().blocking_pick_folder()?.into_path().ok()?;
    if let Some(file) = memory(&app) {
        if let Some(folder) = file.parent() {
            let _ = fs::create_dir_all(folder);
        }
        let _ = fs::write(file, root.to_string_lossy().as_bytes());
    }
    open(&app, root)
}

#[tauri::command(async)]
pub fn last_library(app: AppHandle) -> Option<Listing> {
    let root = fs::read_to_string(memory(&app)?).ok()?;
    open(&app, PathBuf::from(root))
}

#[tauri::command(async)]
pub fn read_file(library: State<Library>, path: String, start: u64, end: u64) -> Result<Response, String> {
    let root = library.0.lock().unwrap().clone().ok_or("no library")?;
    let file = resolve(&root, &path).ok_or("outside the library")?;
    read_range(&file, start, end).map(Response::new).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_and_reads_only_the_library() {
        let root = std::env::temp_dir().join(format!("kk-lib-{}", std::process::id()));
        fs::create_dir_all(root.join("Künstler/CD1")).unwrap();
        fs::write(root.join("Künstler/CD1/01.MP3"), b"0123456789").unwrap();
        fs::write(root.join("notes.txt"), b"x").unwrap();

        let files = list(&root);
        assert_eq!(files.len(), 1);
        assert_eq!((files[0].path.as_str(), files[0].size), ("Künstler/CD1/01.MP3", 10));

        let path = resolve(&root, &files[0].path).unwrap();
        assert_eq!(read_range(&path, 2, 5).unwrap(), b"234");
        assert_eq!(read_range(&path, 8, 99).unwrap(), b"89");
        assert!(resolve(&root, "../secret.mp3").is_none());
        assert!(resolve(&root, "/etc/secret.mp3").is_none());
        assert!(resolve(&root, "notes.txt").is_none());
        fs::remove_dir_all(root).unwrap();
    }
}
