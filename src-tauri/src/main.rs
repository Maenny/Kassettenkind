#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod hit_test;
mod library;
mod place;
mod portable;
mod webview;

use hit_test::HitTest;
use std::sync::Mutex;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent, Wry,
};

#[tauri::command]
fn quit(app: tauri::AppHandle) {
    app.exit(0);
}

/// The collection has its own window. It is made once, hidden, and after that
/// only shown and put away. So it opens at once and in the same place.
static MAKING: Mutex<()> = Mutex::new(());

fn tapes_window(app: &tauri::AppHandle) -> Result<WebviewWindow, String> {
    // Asked for twice at the same time, there must still be only one.
    let _one = MAKING.lock().unwrap();
    let window = match app.get_webview_window("tapes") {
        Some(window) => window,
        None => {
            let mut builder =
                WebviewWindowBuilder::new(app, "tapes", WebviewUrl::App("index.html#tapes".into()))
                    .title("Kassettenkind – Your cassettes")
                    .inner_size(1080.0, 760.0)
                    .min_inner_size(480.0, 420.0)
                    .visible(false)
                    .center();
            if let Some(dir) = portable::data_dir() {
                builder = builder.data_directory(dir);
            }
            let window = builder.build().map_err(|e| e.to_string())?;
            place::restore(&window);
            let handle = app.clone();
            let moved = place::remember(&window);
            window.on_window_event(move |event| match event {
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    hide_tapes(handle.clone());
                }
                WindowEvent::Moved(_) | WindowEvent::Resized(_) => moved(),
                _ => {}
            });
            window
        }
    };
    Ok(window)
}

// Must be async: creating a window in a normal command blocks on Windows.
#[tauri::command(async)]
fn prepare_tapes(app: tauri::AppHandle) -> Result<(), String> {
    tapes_window(&app).map(|_| ())
}

#[tauri::command(async)]
fn show_tapes(app: tauri::AppHandle) -> Result<(), String> {
    let window = tapes_window(&app)?;
    let _ = window.unminimize();
    let _ = app.emit_to("tapes", "tapes-visible", true);
    window.show().and_then(|_| window.set_focus()).map_err(|e| e.to_string())
}

#[tauri::command]
fn tapes_visible(app: tauri::AppHandle) -> bool {
    app.get_webview_window("tapes").is_some_and(|w| w.is_visible().unwrap_or(true))
}

#[tauri::command]
fn hide_tapes(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("tapes") {
        let _ = window.hide();
        let _ = app.emit_to("tapes", "tapes-visible", false);
    }
}

/// Makes the square window larger or smaller around its middle, but keeps it on its screen.
#[tauri::command]
fn set_size(window: tauri::WebviewWindow, side: f64) -> Result<(), String> {
    let run = || -> tauri::Result<()> {
        let old = window.outer_size()?;
        let new = (side.clamp(200.0, 2000.0) * window.scale_factor()?).round() as i32;
        let grow = new - old.width as i32;
        if grow == 0 {
            return Ok(());
        }
        let at = window.outer_position()?;
        let (mut x, mut y) = (at.x - grow / 2, at.y - grow / 2);
        if let Some(screen) = window.current_monitor()? {
            let (p, s) = (screen.position(), screen.size());
            x = x.min(p.x + s.width as i32 - new).max(p.x);
            y = y.min(p.y + s.height as i32 - new).max(p.y);
        }
        window.set_size(tauri::PhysicalSize::new(new as u32, new as u32))?;
        window.set_position(tauri::PhysicalPosition::new(x, y))
    };
    run().map_err(|e| e.to_string())
}

/// The same switch exists in the settings and in the tray menu.
struct OnTop(CheckMenuItem<Wry>);

#[tauri::command]
fn set_on_top(app: tauri::AppHandle, active: bool) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_always_on_top(active);
    }
    if let Some(item) = app.try_state::<OnTop>() {
        let _ = item.0.set_checked(active);
    }
}

fn main() {
    if webview::is_missing() {
        return;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(HitTest::default())
        .manage(library::Library::default())
        .invoke_handler(tauri::generate_handler![
            hit_test::set_hit_mask,
            hit_test::set_capture,
            library::choose_library,
            library::last_library,
            library::read_file,
            show_tapes,
            prepare_tapes,
            tapes_visible,
            hide_tapes,
            set_on_top,
            set_size,
            quit
        ])
        .setup(|app| {
            // Built here instead of from the config, because the data folder depends on
            // where the program lies.
            let config = app.config().app.windows[0].clone();
            let mut builder = WebviewWindowBuilder::from_config(app, &config)?;
            if let Some(dir) = portable::data_dir() {
                builder = builder.data_directory(dir);
            }
            // Shown only when it is in its place, so it does not jump.
            let window = builder.visible(false).build()?;
            place::restore(&window);
            window.show()?;
            // Without this a hidden collection would keep the program running.
            let handle = app.handle().clone();
            let moved = place::remember(&window);
            window.on_window_event(move |event| match event {
                WindowEvent::Destroyed => handle.exit(0),
                WindowEvent::Moved(_) | WindowEvent::Resized(_) => moved(),
                _ => {}
            });
            hit_test::watch(window.clone());

            let top = CheckMenuItem::with_id(app, "top", "Always on top", true, false, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&top, &quit])?;
            app.manage(OnTop(top.clone()));
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("icon").clone())
                .tooltip("Kassettenkind")
                .menu(&menu)
                .on_menu_event(move |app, event| match event.id().as_ref() {
                    "top" => {
                        let on = top.is_checked().unwrap_or(false);
                        let _ = window.set_always_on_top(on);
                        let _ = app.emit_to("main", "on-top", on);
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Kassettenkind");
}
