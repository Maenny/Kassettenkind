//! Windows shows the player with WebView2. Windows 11 always has it, a few older
//! systems do not. Without it no window can open, so a plain message explains why.

/// Tells the user what is missing. `true` means the program cannot start.
#[cfg(windows)]
pub fn is_missing() -> bool {
    use std::ptr::null_mut;
    use windows_sys::{
        w,
        Win32::UI::{
            Shell::ShellExecuteW,
            WindowsAndMessaging::{MessageBoxW, IDYES, MB_ICONINFORMATION, MB_SETFOREGROUND, MB_YESNO, SW_SHOWNORMAL},
        },
    };

    if tauri::webview_version().is_ok() {
        return false;
    }
    let text = w!("Kassettenkind needs Microsoft Edge WebView2, a free part of Windows that is missing on this computer.\n\nOpen Microsoft's download page now? Choose \"Evergreen Bootstrapper\" there, install it and start Kassettenkind again.");
    let title = w!("Kassettenkind needs WebView2");
    let page = w!("https://developer.microsoft.com/en-us/microsoft-edge/webview2/");
    // SAFETY: all texts are constant and end with a zero, no window is passed.
    unsafe {
        if MessageBoxW(null_mut(), text, title, MB_YESNO | MB_ICONINFORMATION | MB_SETFOREGROUND) == IDYES {
            ShellExecuteW(null_mut(), w!("open"), page, null_mut(), null_mut(), SW_SHOWNORMAL);
        }
    }
    true
}

#[cfg(not(windows))]
pub fn is_missing() -> bool {
    false
}
