//! Lets clicks beside the player reach whatever is behind the window.
//!
//! A transparent window still catches every click in its rectangle. The page
//! sends a coarse silhouette of the player, and a thread compares it with the
//! mouse position and switches the window between "solid" and "click-through".
//! This cannot be done in the page: a click-through window gets no mouse events.

use std::{sync::Mutex, thread, time::Duration};
use tauri::{Manager, State, WebviewWindow};

#[derive(Default)]
struct Mask {
    width: usize,
    height: usize,
    solid: Vec<u8>,
    /// The mask covers this much of the window, in the middle.
    part: f64,
    captured: bool,
}

impl Mask {
    /// `u` and `v` are window-relative positions from 0 to 1.
    fn contains(&self, u: f64, v: f64) -> bool {
        let inner = |t: f64| (t - 0.5) / self.part.max(0.01) + 0.5;
        let (u, v) = (inner(u), inner(v));
        if !(0.0..1.0).contains(&u) || !(0.0..1.0).contains(&v) {
            return false;
        }
        let x = (u * self.width as f64) as usize;
        let y = (v * self.height as f64) as usize;
        self.solid.get(y * self.width + x).is_some_and(|&s| s != 0)
    }
}

#[derive(Default)]
pub struct HitTest(Mutex<Mask>);

#[tauri::command]
pub fn set_hit_mask(state: State<HitTest>, width: usize, height: usize, solid: Vec<u8>, part: f64) {
    if solid.len() != width * height {
        return;
    }
    let mut mask = state.0.lock().unwrap();
    (mask.width, mask.height, mask.solid, mask.part) = (width, height, solid, part);
}

/// While the player is being rotated the window must keep all mouse events.
#[tauri::command]
pub fn set_capture(state: State<HitTest>, active: bool) {
    state.0.lock().unwrap().captured = active;
}

pub fn watch(window: WebviewWindow) {
    thread::spawn(move || {
        let mut ignoring = false;
        loop {
            let (Ok(cursor), Ok(origin), Ok(size)) =
                (window.cursor_position(), window.inner_position(), window.inner_size())
            else {
                return; // window is gone
            };
            let u = (cursor.x - origin.x as f64) / size.width.max(1) as f64;
            let v = (cursor.y - origin.y as f64) / size.height.max(1) as f64;
            let solid = {
                let state = window.state::<HitTest>();
                let mask = state.0.lock().unwrap();
                mask.captured || mask.contains(u, v)
            };
            if ignoring == solid && window.set_ignore_cursor_events(!solid).is_ok() {
                ignoring = !solid;
            }
            // Check often only when the mouse is near the window.
            let near = (-0.3..1.3).contains(&u) && (-0.3..1.3).contains(&v);
            thread::sleep(Duration::from_millis(if near { 12 } else { 60 }));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::Mask;

    #[test]
    fn mask_lookup() {
        let m = Mask { width: 2, height: 2, solid: vec![0, 1, 0, 0], part: 1.0, captured: false };
        assert!(m.contains(0.9, 0.1));
        assert!(!m.contains(0.1, 0.1));
        assert!(!m.contains(0.9, 0.9));
        assert!(!m.contains(1.0, 0.1));
        assert!(!m.contains(-0.1, 0.1));
        assert!(!Mask::default().contains(0.5, 0.5));
        let small = Mask { part: 0.5, ..m };
        assert!(small.contains(0.7, 0.3));
        assert!(!small.contains(0.9, 0.1));
    }
}
