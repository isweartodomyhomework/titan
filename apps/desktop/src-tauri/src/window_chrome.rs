//! A window frame that is part of the page, the way Backstage and Ground do
//! it (#710): no solid strip along the top, the pages run up to the top edge
//! of the window and scroll under the window buttons, with only the page's
//! progressive blur (`components/page.css`) behind them.
//!
//! - Windows (10 and 11): the window drops the native caption and the UI
//!   draws the three buttons over the page (`src/components/title-bar.tsx`);
//!   dragging, Aero snap and double-click go through Windows itself
//!   (`startDragging`). On Windows 11 a hover on Maximise opens the snap
//!   layouts (`snap_layouts`), as the native button does, and the corners
//!   stay round.
//! - macOS: the title bar is transparent over the app (`titleBarStyle:
//!   Overlay`, `hiddenTitle` and `trafficLightPosition` in tauri.conf.json),
//!   so the traffic lights sit on the sidebar; the UI leaves room for them and
//!   makes the top of the page a drag region.
//! - Linux keeps its native title bar, following the app theme.
//!
//! `tinted` (Windows 11 only, never the default since #710) keeps the native
//! caption and has DWM paint it in the page colour, as Orchard does
//! (jiaweing/orchard, `UI/WindowCaption.cs`).
//!
//! `TITAN_CAPTION=custom|tinted|native` forces a mode on Windows (tests,
//! screenshots).
//!
//! The main window starts hidden (`visible: false` in tauri.conf.json, on the
//! dark `backgroundColor`) and is shown by the page's first
//! `set_window_chrome` call, once the frame has its colours and the page its
//! splash, so no blank frame or default caption flashes at startup.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime, State, Theme, Window};

/// Shows the window anyway if the page never reports in (a script error).
const REVEAL_FALLBACK: Duration = Duration::from_secs(5);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum CaptionMode {
    /// Native caption coloured by DWM (Windows 11, only when forced).
    Tinted,
    /// No native caption: the UI draws the buttons over the page (Windows).
    Custom,
    /// macOS: transparent title bar, traffic lights over the sidebar.
    Overlay,
    /// The platform's own title bar (Linux).
    Native,
}

/// The mode chosen at startup (managed state).
pub struct ChromeSlot(pub CaptionMode);

/// Whether the main window has been shown at startup (managed state).
#[derive(Default)]
pub struct Revealed(AtomicBool);

impl Revealed {
    /// True for the first caller only.
    pub fn claim(&self) -> bool {
        !self.0.swap(true, Ordering::SeqCst)
    }

    /// A new window (`unload`) is shown by its page again.
    pub fn reset(&self) {
        self.0.store(false, Ordering::SeqCst);
    }

    /// Whether the window has been shown (`rest` waits for it).
    pub fn done(&self) -> bool {
        self.0.load(Ordering::SeqCst)
    }
}

/// The launcher's window. Not `get_webview_window`: that finds nothing while
/// a titan.tf page sits in the same window (`site_view`).
pub fn main_window<R: Runtime>(app: &AppHandle<R>) -> Option<Window<R>> {
    #[cfg(any(windows, target_os = "macos"))]
    return app.get_window("main");
    #[cfg(not(any(windows, target_os = "macos")))]
    app.get_webview_window("main").map(|main| main.as_ref().window())
}

/// Shows the window the first time it is called; true if it did.
pub fn reveal_once<R: Runtime>(window: &Window<R>) -> bool {
    let first = window.try_state::<Revealed>().is_some_and(|revealed| revealed.claim());
    if first {
        if let Err(e) = window.show() {
            log::warn!("cannot show the main window: {e}");
        }
        crate::rest::sync(window);
    }
    first
}

/// First Windows build whose DWM can colour the caption and that has snap
/// layouts (Windows 11 21H2).
pub const FIRST_TINTABLE_BUILD: u32 = 22000;

/// Mode for this platform / Windows build, unless `forced` names one.
/// macOS always overlays: its title bar style is fixed in tauri.conf.json.
/// Every Windows build draws its own caption over the page (#710).
pub fn choose_mode(windows_build: Option<u32>, macos: bool, forced: Option<&str>) -> CaptionMode {
    if macos {
        return CaptionMode::Overlay;
    }
    match forced.map(str::trim) {
        Some("custom") if windows_build.is_some() => return CaptionMode::Custom,
        Some("tinted") if windows_build.is_some_and(|b| b >= FIRST_TINTABLE_BUILD) => return CaptionMode::Tinted,
        Some("native") => return CaptionMode::Native,
        _ => {}
    }
    match windows_build {
        Some(_) => CaptionMode::Custom,
        None => CaptionMode::Native,
    }
}

/// `#rrggbb` → COLORREF (`0x00BBGGRR`).
pub fn parse_colorref(hex: &str) -> Option<u32> {
    let digits = hex.strip_prefix('#')?;
    if digits.len() != 6 || !digits.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let rgb = u32::from_str_radix(digits, 16).ok()?;
    let (r, g, b) = ((rgb >> 16) & 0xff, (rgb >> 8) & 0xff, rgb & 0xff);
    Some((b << 16) | (g << 8) | r)
}

#[cfg(windows)]
fn windows_build() -> Option<u32> {
    let key = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE)
        .open_subkey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion")
        .ok()?;
    let build: String = key.get_value("CurrentBuildNumber").ok()?;
    build.trim().parse().ok()
}

#[cfg(not(windows))]
fn windows_build() -> Option<u32> {
    None
}

#[cfg(windows)]
mod dwm {
    use std::ffi::c_void;

    pub const DWMWA_BORDER_COLOR: u32 = 34;
    pub const DWMWA_CAPTION_COLOR: u32 = 35;
    pub const DWMWA_TEXT_COLOR: u32 = 36;
    pub const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
    pub const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    /// `DWMWCP_ROUND`: the Windows 11 rounded corners.
    pub const DWMWCP_ROUND: u32 = 2;
    pub const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;
    const WTA_NONCLIENT: i32 = 1;
    const WTNCA_NODRAWCAPTION: u32 = 0x1;
    const WTNCA_NODRAWICON: u32 = 0x2;

    #[repr(C)]
    struct WtaOptions {
        flags: u32,
        mask: u32,
    }

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(hwnd: *mut c_void, attribute: u32, value: *const c_void, size: u32) -> i32;
    }

    #[link(name = "uxtheme")]
    extern "system" {
        fn SetWindowThemeAttribute(hwnd: *mut c_void, kind: i32, value: *const c_void, size: u32) -> i32;
    }

    #[link(name = "user32")]
    extern "system" {
        fn SetWindowPos(hwnd: *mut c_void, after: *mut c_void, x: i32, y: i32, cx: i32, cy: i32, flags: u32) -> i32;
        fn CreateIcon(
            instance: *mut c_void,
            width: i32,
            height: i32,
            planes: u8,
            bits_per_pixel: u8,
            and_bits: *const u8,
            xor_bits: *const u8,
        ) -> *mut c_void;
        fn SendMessageW(hwnd: *mut c_void, msg: u32, wparam: usize, lparam: isize) -> isize;
        fn keybd_event(vk: u8, scan: u8, flags: u32, extra: usize);
    }
    const VK_LWIN: u8 = 0x5B;
    const VK_Z: u8 = 0x5A;
    const KEYEVENTF_KEYUP: u32 = 0x2;

    /// Win+Z: the snap layouts of the focused window (Windows 11).
    pub fn press_win_z() {
        // SAFETY: plain virtual-key events, pressed and released in order.
        unsafe {
            keybd_event(VK_LWIN, 0, 0, 0);
            keybd_event(VK_Z, 0, 0, 0);
            keybd_event(VK_Z, 0, KEYEVENTF_KEYUP, 0);
            keybd_event(VK_LWIN, 0, KEYEVENTF_KEYUP, 0);
        }
    }
    const WM_SETICON: u32 = 0x0080;
    const ICON_SMALL: usize = 0;
    const SWP_NOSIZE: u32 = 0x1;
    const SWP_NOMOVE: u32 = 0x2;
    const SWP_NOZORDER: u32 = 0x4;
    const SWP_NOACTIVATE: u32 = 0x10;
    const SWP_FRAMECHANGED: u32 = 0x20;

    /// Sets a 4-byte DWM window attribute; false when DWM refuses it.
    pub fn set_u32(hwnd: *mut c_void, attribute: u32, value: u32) -> bool {
        // SAFETY: `hwnd` is the live window handle Tauri gave us and `value`
        // outlives the call; DWM copies the 4 bytes it is told about.
        unsafe { DwmSetWindowAttribute(hwnd, attribute, std::ptr::from_ref(&value).cast(), 4) >= 0 }
    }

    /// A fully transparent 16x16 icon, made once (the handle lives as long as
    /// the process).
    fn blank_icon() -> *mut c_void {
        static ICON: std::sync::OnceLock<usize> = std::sync::OnceLock::new();
        *ICON.get_or_init(|| {
            // Monochrome masks, 2 bytes per row: AND all set and XOR all clear
            // is "transparent" for every pixel.
            let and_bits = [0xFFu8; 32];
            let xor_bits = [0u8; 32];
            // SAFETY: both masks hold 16 rows of 16 bits, as the size says.
            unsafe { CreateIcon(std::ptr::null_mut(), 16, 16, 1, 1, and_bits.as_ptr(), xor_bits.as_ptr()) as usize }
        }) as *mut c_void
    }

    /// Hides the caption text and icon, keeping the buttons.
    ///
    /// The caption icon is the window's small icon; Windows 11 still draws it
    /// with `WTNCA_NODRAWICON` set, so the small icon is a transparent one too.
    /// The taskbar and Alt+Tab use the big icon, which stays the app's.
    pub fn hide_caption_text_and_icon(hwnd: *mut c_void) -> bool {
        let blank = blank_icon();
        if !blank.is_null() {
            // SAFETY: live window handle; WM_SETICON takes an HICON in lparam.
            unsafe {
                SendMessageW(hwnd, WM_SETICON, ICON_SMALL, blank as isize);
            }
        }
        let options = WtaOptions {
            flags: WTNCA_NODRAWCAPTION | WTNCA_NODRAWICON,
            mask: WTNCA_NODRAWCAPTION | WTNCA_NODRAWICON,
        };
        let size = std::mem::size_of::<WtaOptions>() as u32;
        // SAFETY: as above; `options` is a WTA_OPTIONS-compatible struct.
        let ok = unsafe { SetWindowThemeAttribute(hwnd, WTA_NONCLIENT, std::ptr::from_ref(&options).cast(), size) >= 0 };
        // Redraws the frame so a caption painted before this (with its icon)
        // is replaced now, not on the next resize.
        // SAFETY: same live handle; no move, size or z-order change.
        unsafe {
            SetWindowPos(
                hwnd,
                std::ptr::null_mut(),
                0,
                0,
                0,
                0,
                SWP_NOSIZE | SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
        ok
    }
}

/// Picks the caption mode and prepares the main window for it (setup).
pub fn init<R: Runtime>(window: &Window<R>) -> CaptionMode {
    // Before any early return below: the window must always come up.
    match window.try_state::<Revealed>() {
        Some(revealed) => revealed.reset(),
        None => {
            window.manage(Revealed::default());
        }
    }
    let app = window.app_handle().clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(REVEAL_FALLBACK).await;
        // The window there now: this one may have been let go (`unload`).
        if main_window(&app).is_some_and(|window| reveal_once(&window)) {
            log::warn!("the page did not set the window chrome in time; window shown anyway");
        }
    });
    let forced = std::env::var("TITAN_CAPTION").ok();
    let mode = choose_mode(windows_build(), cfg!(target_os = "macos"), forced.as_deref());
    match mode {
        CaptionMode::Custom => {
            if let Err(e) = window.set_decorations(false) {
                log::warn!("cannot remove the native caption: {e}");
                window.manage(ChromeSlot(CaptionMode::Native));
                return CaptionMode::Native;
            }
            // Keeps the drop shadow (and the Windows 10 1px frame) around
            // the undecorated window.
            let _ = window.set_shadow(true);
            #[cfg(windows)]
            if windows_build().is_some_and(|b| b >= FIRST_TINTABLE_BUILD) {
                if let Ok(hwnd) = window.hwnd() {
                    if !dwm::set_u32(hwnd.0, dwm::DWMWA_WINDOW_CORNER_PREFERENCE, dwm::DWMWCP_ROUND) {
                        log::debug!("DWM refused the corner preference");
                    }
                }
            }
        }
        CaptionMode::Tinted => {
            #[cfg(windows)]
            if let Ok(hwnd) = window.hwnd() {
                if !dwm::hide_caption_text_and_icon(hwnd.0) {
                    log::debug!("caption text could not be hidden");
                }
                if !dwm::set_u32(hwnd.0, dwm::DWMWA_WINDOW_CORNER_PREFERENCE, dwm::DWMWCP_ROUND) {
                    log::debug!("DWM refused the corner preference");
                }
            }
        }
        CaptionMode::Overlay | CaptionMode::Native => {}
    }
    window.manage(ChromeSlot(mode));
    log::info!("window caption: {mode:?}");
    mode
}

/// How the window frame is drawn: the UI draws its own window buttons only for
/// `custom`.
#[tauri::command]
pub fn window_chrome(slot: State<'_, ChromeSlot>) -> CaptionMode {
    slot.0
}

/// Opens the Windows 11 snap layouts for this window (Win+Z), as a hover on
/// the native Maximise button does; the drawn Maximise button asks for it
/// after a short hover. Does nothing on Windows 10, other systems and the
/// other caption modes. Only keyboard input to Windows itself: the shortcut
/// acts on the focused window, which is this one while its button is hovered.
#[tauri::command]
pub fn snap_layouts<R: Runtime>(window: Window<R>, slot: State<'_, ChromeSlot>) -> bool {
    if slot.0 != CaptionMode::Custom || !windows_build().is_some_and(|b| b >= FIRST_TINTABLE_BUILD) {
        return false;
    }
    if !window.is_focused().unwrap_or(false) {
        return false;
    }
    #[cfg(windows)]
    {
        dwm::press_win_z();
        true
    }
    #[cfg(not(windows))]
    false
}

/// Follows the app theme: `dark` for the caption glyphs (and the native title
/// bar elsewhere), `caption` = the frame colour (`#rrggbb`) DWM paints the
/// Windows 11 caption with, `system` = the theme follows the OS. The first
/// call also shows the window, which starts hidden.
#[tauri::command]
pub fn set_window_chrome<R: Runtime>(
    window: Window<R>,
    slot: State<'_, ChromeSlot>,
    dark: bool,
    caption: String,
    system: Option<bool>,
) -> crate::error::AppResult<()> {
    let applied = apply_chrome(&window, slot.0, dark, &caption, system);
    reveal_once(&window);
    applied
}

fn apply_chrome<R: Runtime>(
    window: &Window<R>,
    mode: CaptionMode,
    dark: bool,
    caption: &str,
    system: Option<bool>,
) -> crate::error::AppResult<()> {
    let colour = parse_colorref(caption).ok_or_else(|| crate::error::AppError::invalid("caption must be #rrggbb"))?;
    let theme = if system == Some(true) {
        None
    } else if dark {
        Some(Theme::Dark)
    } else {
        Some(Theme::Light)
    };
    // Keeps the webview's `prefers-color-scheme` on the OS while the app
    // follows the system theme.
    window.set_theme(theme)?;
    // The colour behind the page (shown while the window grows faster than
    // the page repaints) follows the theme too; it starts dark.
    let (r, g, b) = ((colour & 0xff) as u8, ((colour >> 8) & 0xff) as u8, ((colour >> 16) & 0xff) as u8);
    if let Err(e) = window.set_background_color(Some(tauri::window::Color(r, g, b, 255))) {
        log::debug!("cannot set the window background: {e}");
    }
    #[cfg(any(windows, target_os = "macos"))]
    if let Some(page) = window.get_webview("main") {
        if let Err(e) = page.set_background_color(Some(tauri::window::Color(r, g, b, 255))) {
            log::debug!("cannot set the page background: {e}");
        }
    }
    #[cfg(windows)]
    if mode == CaptionMode::Tinted {
        let hwnd = window.hwnd()?.0;
        // Again once the page is up: the window icon is set (and the caption
        // painted) after setup, which brought the icon back.
        dwm::hide_caption_text_and_icon(hwnd);
        let text = if dark { 0x00FF_FFFF } else { 0x0000_0000 };
        let ok = dwm::set_u32(hwnd, dwm::DWMWA_USE_IMMERSIVE_DARK_MODE, u32::from(dark))
            && dwm::set_u32(hwnd, dwm::DWMWA_CAPTION_COLOR, colour)
            && dwm::set_u32(hwnd, dwm::DWMWA_TEXT_COLOR, text)
            && dwm::set_u32(hwnd, dwm::DWMWA_BORDER_COLOR, dwm::DWMWA_COLOR_NONE);
        if !ok {
            log::debug!("DWM refused a caption attribute");
        }
    }
    #[cfg(not(windows))]
    let _ = (mode, colour);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mode_follows_the_windows_build() {
        // #710: every Windows build draws its caption over the page.
        assert_eq!(choose_mode(Some(26100), false, None), CaptionMode::Custom);
        assert_eq!(choose_mode(Some(22000), false, None), CaptionMode::Custom);
        assert_eq!(choose_mode(Some(19045), false, None), CaptionMode::Custom);
        assert_eq!(choose_mode(None, false, None), CaptionMode::Native);
    }

    #[test]
    fn macos_always_overlays_the_title_bar() {
        assert_eq!(choose_mode(None, true, None), CaptionMode::Overlay);
        assert_eq!(choose_mode(None, true, Some("native")), CaptionMode::Overlay);
        assert_eq!(choose_mode(None, false, Some("overlay")), CaptionMode::Native);
    }

    #[test]
    fn a_forced_mode_needs_a_platform_that_can_draw_it() {
        assert_eq!(choose_mode(Some(26100), false, Some("custom")), CaptionMode::Custom);
        assert_eq!(choose_mode(Some(26100), false, Some("native")), CaptionMode::Native);
        assert_eq!(choose_mode(Some(19045), false, Some("tinted")), CaptionMode::Custom);
        assert_eq!(choose_mode(None, false, Some("custom")), CaptionMode::Native);
        assert_eq!(choose_mode(Some(26100), false, Some("tinted")), CaptionMode::Tinted);
        assert_eq!(choose_mode(Some(26100), false, Some("bogus")), CaptionMode::Custom);
    }

    #[test]
    fn only_the_first_reveal_shows_the_window() {
        let revealed = Revealed::default();
        assert!(revealed.claim());
        assert!(!revealed.claim());
        assert!(!revealed.claim());
    }

    #[test]
    fn colours_become_colorrefs() {
        assert_eq!(parse_colorref("#112233"), Some(0x0033_2211));
        assert_eq!(parse_colorref("#FFFFFF"), Some(0x00FF_FFFF));
        assert_eq!(parse_colorref("112233"), None);
        assert_eq!(parse_colorref("#11223"), None);
        assert_eq!(parse_colorref("#11223g"), None);
    }
}
