//! The window at rest (#1101): hidden to the tray or minimized, nobody can
//! see its pages, so they stop drawing.
//!
//! WebView2 never learns on its own that the window holding it was
//! minimized or hidden: it keeps drawing every animation and running every
//! timer at full rate. Microsoft's advice is to tell it, and that is what
//! this does on Windows: each webview in the window (the launcher and a
//! titan.tf page) is set not visible, so the page counts as hidden (CSS
//! animations and `requestAnimationFrame` stop, timers slow down, the live
//! stream pauses, React Query stops polling), and its memory target goes to
//! Low so WebView2 gives back what it can. Both are undone on restore; the
//! page itself is never reloaded, so nothing the player had open is lost.
//!
//! A window left at rest in the tray is then let go entirely (`unload`).
//!
//! macOS and Linux tell their webviews themselves, so there is nothing to do.

use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(windows)]
use std::sync::{Arc, Mutex};

use tauri::{Manager, Runtime, Window};

/// Managed state: whether the pages rest, and (Windows) which webviews this
/// module hid, so restore shows only those again.
#[derive(Default)]
pub struct Rest {
    resting: AtomicBool,
    #[cfg(windows)]
    hidden: Arc<Mutex<Vec<String>>>,
}

impl Rest {
    /// The window was let go (`unload`): the next one starts awake.
    pub fn forget(&self) {
        self.resting.store(false, Ordering::SeqCst);
        #[cfg(windows)]
        if let Ok(mut hidden) = self.hidden.lock() {
            hidden.clear();
        }
    }
}

/// Nobody can see the window: hidden (tray) or minimized.
pub fn should_rest(visible: bool, minimized: bool) -> bool {
    !visible || minimized
}

/// Puts the pages to rest or wakes them, after anything that may have hidden,
/// minimized, shown or restored the main window. Cheap when nothing changed.
pub fn sync<R: Runtime>(window: &Window<R>) {
    if window.label() != "main" {
        return;
    }
    // Not before the first show: the page signals when it is ready to be
    // shown, and a hidden page would be too slow to say so.
    let revealed = window
        .try_state::<crate::window_chrome::Revealed>()
        .is_some_and(|revealed| revealed.done());
    let Some(state) = window.try_state::<Rest>() else { return };
    if !revealed {
        return;
    }
    let visible = window.is_visible().unwrap_or(true);
    let minimized = window.is_minimized().unwrap_or(false);
    let rest = should_rest(visible, minimized);
    if state.resting.swap(rest, Ordering::SeqCst) == rest {
        return;
    }
    log::debug!("window {}", if rest { "at rest" } else { "back" });
    #[cfg(windows)]
    for view in window.webviews() {
        platform::apply(&view, rest, &state.hidden);
    }
}

#[cfg(windows)]
mod platform {
    use std::sync::{Arc, Mutex};

    use tauri::{Runtime, Webview};
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows_core::{Interface, BOOL};

    /// Rests or wakes one webview on the main thread. Only a webview that was
    /// shown is hidden, and only those this module hid are shown again: the
    /// titan.tf page may be hidden on purpose (a menu over it).
    pub fn apply<R: Runtime>(view: &Webview<R>, rest: bool, hidden: &Arc<Mutex<Vec<String>>>) {
        let label = view.label().to_owned();
        let hidden = Arc::clone(hidden);
        let result = view.with_webview(move |platform| {
            let controller = platform.controller();
            let Ok(mut hidden) = hidden.lock() else { return };
            // SAFETY: COM calls on the controller WebView2 gave this webview,
            // made on the main thread as WebView2 requires.
            unsafe {
                if rest {
                    let mut shown = BOOL::default();
                    if controller.IsVisible(&mut shown).is_ok() && shown.as_bool() && controller.SetIsVisible(false).is_ok() {
                        hidden.push(label);
                    }
                } else if let Some(at) = hidden.iter().position(|l| *l == label) {
                    hidden.swap_remove(at);
                    if let Err(e) = controller.SetIsVisible(true) {
                        log::warn!("cannot show the page again: {e}");
                    }
                }
                // WebView2 1.0.2210 and later; older runtimes skip the trim.
                let level = if rest {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                } else {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                };
                if let Ok(webview) = controller.CoreWebView2().and_then(|w| w.cast::<ICoreWebView2_19>()) {
                    let _ = webview.SetMemoryUsageTargetLevel(level);
                }
            }
        });
        if let Err(e) = result {
            log::warn!("cannot reach the page to rest it: {e}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pages_rest_only_while_nobody_can_see_the_window() {
        assert!(!should_rest(true, false));
        assert!(should_rest(false, false));
        assert!(should_rest(true, true));
        assert!(should_rest(false, true));
    }
}
