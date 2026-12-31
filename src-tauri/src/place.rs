//! Remembers where the windows were, next to the program like all other data.

use crate::portable;
use std::{fs, path::PathBuf, sync::mpsc, thread, time::Duration};
use tauri::{Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

#[derive(Clone, Copy, Debug, PartialEq)]
struct Place {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

impl Place {
    fn parse(text: &str) -> Option<Self> {
        let mut parts = text.split_whitespace();
        let place = Place {
            x: parts.next()?.parse().ok()?,
            y: parts.next()?.parse().ok()?,
            width: parts.next()?.parse().ok()?,
            height: parts.next()?.parse().ok()?,
        };
        (place.width >= 100 && place.height >= 100).then_some(place)
    }

    fn text(&self) -> String {
        format!("{} {} {} {}", self.x, self.y, self.width, self.height)
    }

    /// The middle has to be on a screen. Otherwise the window would be lost,
    /// for example after a second screen was taken away.
    fn is_on(&self, screen: (i32, i32, u32, u32)) -> bool {
        let (x, y) = (self.x as i64 + self.width as i64 / 2, self.y as i64 + self.height as i64 / 2);
        let (left, top) = (screen.0 as i64, screen.1 as i64);
        x >= left && x < left + screen.2 as i64 && y >= top && y < top + screen.3 as i64
    }
}

fn file(window: &WebviewWindow) -> Option<PathBuf> {
    portable::data_dir()
        .or_else(|| window.app_handle().path().app_local_data_dir().ok())
        .map(|dir| dir.join(format!("window-{}.txt", window.label())))
}

/// Puts the window where it was last time, if that place still exists.
pub fn restore(window: &WebviewWindow) {
    let Some(place) = file(window).and_then(|f| fs::read_to_string(f).ok()).and_then(|t| Place::parse(&t)) else {
        return;
    };
    let screens = window.available_monitors().unwrap_or_default();
    if screens.iter().any(|m| place.is_on((m.position().x, m.position().y, m.size().width, m.size().height))) {
        let _ = window.set_size(PhysicalSize::new(place.width, place.height));
        let _ = window.set_position(PhysicalPosition::new(place.x, place.y));
    }
}

fn save(window: &WebviewWindow) {
    // Hidden, minimized or maximized it is not where the user has put it.
    let away = [window.is_minimized(), window.is_maximized(), window.is_visible().map(|v| !v)];
    if away.into_iter().any(|a| a.unwrap_or(true)) {
        return;
    }
    let (Some(file), Ok(at), Ok(size)) = (file(window), window.outer_position(), window.inner_size()) else {
        return;
    };
    let place = Place { x: at.x, y: at.y, width: size.width, height: size.height };
    if let Some(folder) = file.parent() {
        let _ = fs::create_dir_all(folder);
    }
    let _ = fs::write(file, place.text());
}

/// Call the result whenever the window was moved. It is written down once it rests.
pub fn remember(window: &WebviewWindow) -> impl Fn() + Send + 'static {
    let (moved, waiting) = mpsc::channel();
    let window = window.clone();
    thread::spawn(move || {
        while waiting.recv().is_ok() {
            while waiting.recv_timeout(Duration::from_millis(300)).is_ok() {}
            save(&window);
        }
    });
    move || {
        let _ = moved.send(());
    }
}

#[cfg(test)]
mod tests {
    use super::Place;

    #[test]
    fn reads_what_it_writes_and_nothing_else() {
        let place = Place { x: -1200, y: 40, width: 420, height: 420 };
        assert_eq!(Place::parse(&place.text()), Some(place));
        for broken in ["", "1 2 3", "a b c d", "0 0 0 0", "1 2 -3 4"] {
            assert_eq!(Place::parse(broken), None, "{broken}");
        }
    }

    #[test]
    fn needs_a_screen_below_its_middle() {
        let screen = (0, 0, 1920, 1080);
        let at = |x, y| Place { x, y, width: 420, height: 420 };
        assert!(at(-100, -100).is_on(screen)); // a little over the edge is fine
        assert!(at(1700, 800).is_on(screen));
        assert!(!at(1720, 0).is_on(screen));
        assert!(!at(-1500, 200).is_on(screen));
        assert!(at(-1500, 200).is_on((-1920, 0, 1920, 1080))); // second screen on the left
    }
}
