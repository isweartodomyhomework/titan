//! The webview itself (Windows and macOS); the rules are in `site_view.rs`.

use std::sync::Mutex;
use std::time::Duration;

use tauri::webview::{Color, Cookie, DownloadEvent, NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Rect, Webview, WebviewBuilder, WebviewUrl};
use tauri_plugin_opener::OpenerExt;
use url::Url;

use super::{step, theme_pair, Area, Step, EVENT_LOADING, EVENT_SIGN_IN, EVENT_TITLE};
use crate::error::{AppError, AppResult};

const LABEL: &str = "site";

/// The site's theme follows the launcher's: before each page reads its
/// saved theme, the launcher's choice is put there.
const THEME_SCRIPT: &str = r#"(() => {
    try {
        const theme = document.cookie.match(/(?:^|; )titan_theme=(dark|light)/)?.[1];
        if (theme && localStorage.getItem("theme") !== theme) localStorage.setItem("theme", theme);
    } catch {}
})()"#;

/// `navigation` counts only the site's own pages, not the blank one the
/// view starts on; older macOS has no such object, there it is counted.
const BACK_SCRIPT: &str = r#"(() => {
    const can = window.navigation ? navigation.canGoBack : history.length > 2;
    if (can) history.back();
    return can;
})()"#;

fn view(app: &AppHandle) -> AppResult<Webview> {
    app.get_webview(LABEL).ok_or_else(|| AppError::NotFound("no titan.tf page is open".into()))
}

fn rect(area: Area) -> Rect {
    Rect {
        position: LogicalPosition::new(area.x, area.y).into(),
        size: LogicalSize::new(area.width, area.height).into(),
    }
}

fn cookie(line: &str) -> AppResult<Cookie<'_>> {
    Cookie::parse(line).map_err(|_| AppError::invalid("not a cookie"))
}

/// Everything that isn't a page of the site. Runs off the main thread:
/// the webview asks from inside its own event.
fn act(app: &AppHandle, next: Step) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let done = match next {
            Step::SignIn => app.emit(EVENT_SIGN_IN, ()).map_err(AppError::from),
            Step::Connect(address) => crate::launcher::connect(&app, &address),
            Step::Outside(url) => browse(&app, &url),
            Step::Stay | Step::Refuse => Ok(()),
        };
        if let Err(e) = done {
            log::warn!("a link on a titan.tf page could not be followed: {e}");
        }
    });
}

fn browse(app: &AppHandle, url: &Url) -> AppResult<()> {
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|e| AppError::invalid(e.to_string()))
}

fn create(app: &AppHandle, origin: &Url, area: Area, background: u32) -> AppResult<Webview> {
    let window = app
        .get_window("main")
        .ok_or_else(|| AppError::NotFound("the launcher window".into()))?;
    let blank = Url::parse("about:blank").map_err(|_| AppError::invalid("about:blank"))?;
    let colour = Color((background & 0xff) as u8, ((background >> 8) & 0xff) as u8, ((background >> 16) & 0xff) as u8, 255);

    let (nav_app, nav_origin) = (app.clone(), origin.clone());
    let (new_app, new_origin) = (app.clone(), origin.clone());
    let builder = WebviewBuilder::new(LABEL, WebviewUrl::External(blank))
        .incognito(true)
        .focused(false)
        .background_color(colour)
        .initialization_script(THEME_SCRIPT)
        .on_navigation(move |url| match step(&nav_origin, url, cfg!(target_os = "macos")) {
            Step::Stay => true,
            next => {
                act(&nav_app, next);
                false
            }
        })
        // A link that asks for a new window stays in this one.
        .on_new_window(move |url, _features| {
            match step(&new_origin, &url, false) {
                Step::Stay if url.scheme() != "about" => {
                    let app = new_app.clone();
                    tauri::async_runtime::spawn(async move {
                        if let Err(e) = view(&app).and_then(|v| Ok(v.navigate(url)?)) {
                            log::warn!("cannot follow a titan.tf link: {e}");
                        }
                    });
                }
                next => act(&new_app, next),
            }
            NewWindowResponse::Deny
        })
        .on_download(|webview, event| {
            if let DownloadEvent::Requested { url, .. } = event {
                if matches!(url.scheme(), "http" | "https") {
                    act(webview.app_handle(), Step::Outside(url));
                }
            }
            false
        })
        .on_page_load(|webview, page| {
            if page.url().scheme() != "about" {
                let _ = webview.app_handle().emit(EVENT_LOADING, page.event() == PageLoadEvent::Started);
            }
        })
        .on_document_title_changed(|webview, title| {
            let _ = webview.app_handle().emit(EVENT_TITLE, title);
        });
    let at = rect(area);
    let view = window.add_child(builder, at.position, at.size)?;
    // The page shows itself once it has something to show (`place`).
    view.hide()?;
    Ok(view)
}

pub fn open(app: &AppHandle, origin: &Url, page: Url, cookies: &[String], area: Area, background: u32) -> AppResult<()> {
    let view = match app.get_webview(LABEL) {
        Some(view) => {
            view.set_bounds(rect(area))?;
            view
        }
        None => create(app, origin, area, background)?,
    };
    // Signed out since the last page: the old session goes first.
    let host = origin.host_str().unwrap_or_default();
    for name in ["hype.session_token", "__Secure-hype.session_token"] {
        if let Err(e) = view.delete_cookie(cookie(&format!("{name}=; Domain={host}; Path=/"))?) {
            log::debug!("no old session to remove: {e}");
        }
    }
    for line in cookies {
        view.set_cookie(cookie(line)?)?;
    }
    view.navigate(page)?;
    Ok(())
}

pub fn place(app: &AppHandle, area: Option<Area>) -> AppResult<()> {
    let Some(view) = app.get_webview(LABEL) else { return Ok(()) };
    match area {
        Some(area) => {
            view.set_bounds(rect(area))?;
            view.show()?;
        }
        None => view.hide()?,
    }
    Ok(())
}

pub fn theme(app: &AppHandle, dark: bool) -> AppResult<()> {
    let Some(view) = app.get_webview(LABEL) else { return Ok(()) };
    let pair = theme_pair(dark);
    let value = if dark { "dark" } else { "light" };
    // next-themes listens to `storage`, as if another tab had changed it.
    view.eval(format!(
        r#"document.cookie = "{pair}; path=/; samesite=lax" + (location.protocol === "https:" ? "; secure" : "");
        localStorage.setItem("theme", "{value}");
        dispatchEvent(new StorageEvent("storage", {{ key: "theme", newValue: "{value}" }}));"#
    ))?;
    Ok(())
}

pub async fn back(app: &AppHandle) -> AppResult<bool> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    let tx = Mutex::new(Some(tx));
    view(app)?.eval_with_callback(BACK_SCRIPT, move |result| {
        if let Some(tx) = tx.lock().ok().and_then(|mut slot| slot.take()) {
            let _ = tx.send(result == "true");
        }
    })?;
    Ok(matches!(tokio::time::timeout(Duration::from_secs(2), rx).await, Ok(Ok(true))))
}

pub fn reload(app: &AppHandle) -> AppResult<()> {
    view(app)?.reload()?;
    Ok(())
}

pub fn open_in_browser(app: &AppHandle, origin: &str) -> AppResult<()> {
    let url = view(app)?.url()?;
    let site = Url::parse(origin).map_err(|_| AppError::invalid("not a site address"))?;
    if url.origin() != site.origin() {
        return Err(AppError::invalid("the page is still loading"));
    }
    browse(app, &url)
}

pub fn close(app: &AppHandle) -> AppResult<()> {
    if let Some(view) = app.get_webview(LABEL) {
        view.close()?;
    }
    Ok(())
}
