#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod hit_test;

use hit_test::HitTest;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager,
};

fn main() {
    tauri::Builder::default()
        .manage(HitTest::default())
        .invoke_handler(tauri::generate_handler![
            hit_test::set_hit_mask,
            hit_test::set_capture
        ])
        .setup(|app| {
            let window = app.get_webview_window("main").expect("main window");
            hit_test::watch(window.clone());

            let german = sys_locale::get_locale().is_some_and(|l| l.starts_with("de"));
            let (top_label, quit_label) = if german {
                ("Immer im Vordergrund", "Beenden")
            } else {
                ("Always on top", "Quit")
            };
            let top = CheckMenuItem::with_id(app, "top", top_label, true, false, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", quit_label, true, None::<&str>)?;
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
