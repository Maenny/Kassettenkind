#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod hit_test;
mod library;
mod portable;

use hit_test::HitTest;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::TrayIconBuilder,
    WebviewWindowBuilder,
};

#[tauri::command]
fn quit(app: tauri::AppHandle) {
    app.exit(0);
}

fn main() {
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
            let window = builder.build()?;
            hit_test::watch(window.clone());

            let top = CheckMenuItem::with_id(app, "top", "Always on top", true, false, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&top, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("icon").clone())
                .tooltip("Kassettenkind")
                .menu(&menu)
                .on_menu_event(move |app, event| match event.id().as_ref() {
                    "top" => {
                        let on = top.is_checked().unwrap_or(false);
                        let _ = window.set_always_on_top(on);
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
