//! Keeps settings and caches next to the program, so the whole player can be
//! moved or deleted as one folder.

use std::{fs, path::{Path, PathBuf}};

/// `None` means the folder is read-only; the system's default location is used then.
pub fn data_dir() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    writable(&exe.parent()?.join("Kassettenkind-Data"))
}

fn writable(dir: &Path) -> Option<PathBuf> {
    fs::create_dir_all(dir).ok()?;
    let probe = dir.join(".write-test");
    fs::write(&probe, b"").ok()?;
    fs::remove_file(&probe).ok()?;
    Some(dir.to_path_buf())
}

#[cfg(test)]
mod tests {
    use super::writable;

    #[test]
    fn creates_folder_or_reports_failure() {
        let base = std::env::temp_dir().join(format!("kk-test-{}", std::process::id()));
        let dir = base.join("data");
        assert_eq!(writable(&dir), Some(dir.clone()));
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);
        // A file in place of a folder cannot be used.
        std::fs::write(base.join("file"), b"").unwrap();
        assert_eq!(writable(&base.join("file").join("data")), None);
        std::fs::remove_dir_all(base).unwrap();
    }
}
