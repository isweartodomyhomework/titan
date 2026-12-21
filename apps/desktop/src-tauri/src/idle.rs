//! Idle mode (#1211): TF2 in text mode, with no picture or sound, joins a
//! titan server the player picks.
//!
//! Start goes through the same `steam://rungameid/440//<options>` link as
//! PLAY, with Valve's own launch options only ([`IDLE_OPTIONS`] and
//! `+connect`): nothing is injected, no game file changes, never `-insecure`.
//! A text-mode TF2 may have no window anyone can see, so Stop
//! ([`stop`], Windows) first posts `WM_CLOSE` to every top-level window of
//! TF2's process (the hidden game window or its console), the same as an X,
//! and ends the process only when it is still there [`CLOSE_GRACE_MS`] later.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, State};

use crate::error::{AppError, AppResult};
use crate::launcher::{self, Server};
use crate::state::AppState;
use crate::steam::running;

/// Text console only, no intro video, sound, controller, startup sound or
/// in-game browser. All of them are Valve's own launch options.
pub const IDLE_OPTIONS: &str = "-textmode -novid -nosound -nojoy -nostartupsound -nobrowser";

/// How long a text-mode TF2 gets to close by itself before it is ended.
pub const CLOSE_GRACE_MS: u32 = 10_000;

/// Past this, a start Steam never turned into a running TF2 is forgotten.
const START_WINDOW: Duration = Duration::from_secs(120);

/// The launch options for idling on `address`, or an error when the address
/// is not a plain `host[:port]` (so nothing else can ride along).
pub fn idle_options(address: &str) -> AppResult<String> {
    Ok(format!("{IDLE_OPTIONS} +connect {}", launcher::validate_address(address)?))
}

/// Every live titan server that has no password can be idled on.
pub fn can_idle_on(server: &Server) -> bool {
    server.live && !server.state.as_ref().is_some_and(|state| state.locked)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum IdlePhase {
    /// Steam was asked to start it; TF2 isn't running yet.
    Starting,
    /// The TF2 running now is the one Idle mode started.
    Running,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Phase {
    Starting(Instant),
    Running,
}

static PHASE: Mutex<Option<Phase>> = Mutex::new(None);

/// The next phase after a look at whether TF2 runs.
fn next(phase: Option<Phase>, running: bool, now: Instant) -> Option<Phase> {
    match (phase, running) {
        (Some(_), true) => Some(Phase::Running),
        (Some(Phase::Starting(at)), false) if now.duration_since(at) < START_WINDOW => phase,
        _ => None,
    }
}

fn shown(phase: Option<Phase>) -> Option<IdlePhase> {
    phase.map(|phase| match phase {
        Phase::Starting(_) => IdlePhase::Starting,
        Phase::Running => IdlePhase::Running,
    })
}

fn with_phase<T>(f: impl FnOnce(&mut Option<Phase>) -> T) -> T {
    let mut phase = PHASE.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    f(&mut phase)
}

/// What Idle mode is doing, given whether TF2 runs now (`play::tf2_state`).
pub fn observe(running: bool) -> Option<IdlePhase> {
    with_phase(|phase| {
        *phase = next(*phase, running, Instant::now());
        shown(*phase)
    })
}

/// Whether the TF2 running now is the one Idle mode started.
pub fn is_running() -> bool {
    with_phase(|phase| *phase == Some(Phase::Running))
}

/// PLAY started TF2 as usual: it is not an idle client.
pub fn forget() {
    with_phase(|phase| *phase = None);
}

/// Starts TF2 in text mode on the server `server_id` names, from the live
/// list (never an address the UI sends), and remembers the pick.
#[tauri::command]
pub async fn start_idle(app: AppHandle, state: State<'_, AppState>, server_id: String) -> AppResult<()> {
    if tokio::task::spawn_blocking(running::tf2_running).await? == Some(true) {
        return Err(AppError::GameRunning);
    }
    let servers = launcher::fetch_servers(&state).await?;
    let server = servers
        .iter()
        .find(|server| server.server_id == server_id && can_idle_on(server))
        .ok_or_else(|| AppError::invalid("That server is offline or locked now. Pick another one."))?;
    let url = launcher::launch_url(&idle_options(server.connect_target())?)?;
    {
        let mut settings = state.settings.write().await;
        if settings.idle_server.as_deref() != Some(server_id.as_str()) {
            settings.idle_server = Some(server_id);
            settings.save(&state.settings_path).await?;
        }
    }
    with_phase(|phase| *phase = Some(Phase::Starting(Instant::now())));
    log::info!("idle mode: starting TF2 in text mode for {}", server.connect_target());
    let opened = launcher::open(&app, &state, url).await;
    if opened.is_err() {
        forget();
    }
    opened
}

/// How Stop went.
#[derive(Debug, PartialEq, Eq)]
pub enum Stopped {
    /// No TF2 process was found.
    NotFound,
    /// Every TF2 process closed when asked.
    Closed,
    /// At least one ignored the close message and was ended.
    Ended,
}

/// The few things Stop does to the game, so the order can be tested.
pub trait Game {
    type Process;
    /// TF2's processes, opened only to wait for them and end them.
    fn find(&mut self) -> AppResult<Vec<Self::Process>>;
    /// Posts `WM_CLOSE` to the process's top-level windows; how many.
    fn ask_to_close(&mut self, process: &Self::Process) -> usize;
    /// Whether it exits within `ms`.
    fn exits_within(&mut self, process: &Self::Process, ms: u32) -> bool;
    fn end(&mut self, process: &Self::Process) -> AppResult<()>;
}

/// Asks first; ends a process only when it had no window to ask or ignored
/// the request for [`CLOSE_GRACE_MS`].
pub fn stop_with<G: Game>(game: &mut G) -> AppResult<Stopped> {
    let processes = game.find()?;
    if processes.is_empty() {
        return Ok(Stopped::NotFound);
    }
    let mut stopped = Stopped::Closed;
    for process in &processes {
        if game.ask_to_close(process) > 0 && game.exits_within(process, CLOSE_GRACE_MS) {
            continue;
        }
        game.end(process)?;
        stopped = Stopped::Ended;
    }
    Ok(stopped)
}

/// TF2's own executables since its 64-bit update (2024).
#[cfg(any(target_os = "windows", test))]
fn is_tf2_exe(name: &str) -> bool {
    ["tf_win64.exe", "tf.exe"].iter().any(|exe| name.eq_ignore_ascii_case(exe))
}

/// Stops the idle client (`play::stop_tf2`). Without a TF2 process to find,
/// falls back to closing the game window like PLAY's Stop.
#[cfg(target_os = "windows")]
pub fn stop() -> AppResult<()> {
    match stop_with(&mut win::WindowsGame)? {
        Stopped::NotFound => crate::play::close_window(),
        Stopped::Closed => {
            log::info!("idle mode: TF2 closed when asked");
            Ok(())
        }
        Stopped::Ended => {
            log::info!("idle mode: TF2 ignored the close message and was ended");
            Ok(())
        }
    }
}

#[cfg(not(target_os = "windows"))]
pub fn stop() -> AppResult<()> {
    crate::play::close_window()
}

#[cfg(target_os = "windows")]
mod win {
    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_ACCESS_DENIED, HANDLE, HWND, INVALID_HANDLE_VALUE, LPARAM,
    };
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows_sys::Win32::System::Threading::{
        OpenProcess, TerminateProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, PostMessageW, WM_CLOSE,
    };

    use super::{is_tf2_exe, AppError, AppResult, Game};

    /// `WaitForSingleObject`: the process has exited.
    const WAIT_OBJECT_0: u32 = 0;

    /// A handle closed when dropped.
    pub struct Owned(HANDLE);

    impl Drop for Owned {
        fn drop(&mut self) {
            // SAFETY: the handle is ours and closed only here.
            unsafe { CloseHandle(self.0) };
        }
    }

    pub struct Process {
        id: u32,
        handle: Owned,
    }

    fn admin() -> AppError {
        AppError::invalid(
            "TF2 runs as administrator, so Windows doesn't let the launcher close it. Press Stop on TF2 in your Steam library.",
        )
    }

    /// The process ids of TF2's executables, from Windows' process list.
    fn tf2_ids() -> Vec<u32> {
        // SAFETY: no pointers; a failed snapshot is checked below.
        let snapshot = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
        if snapshot == INVALID_HANDLE_VALUE || snapshot.is_null() {
            return Vec::new();
        }
        let snapshot = Owned(snapshot);
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut ids = Vec::new();
        // SAFETY: `entry` is ours, its size is set, and it outlives each call.
        let mut more = unsafe { Process32FirstW(snapshot.0, &mut entry) } != 0;
        while more {
            let len = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
            if is_tf2_exe(&String::from_utf16_lossy(&entry.szExeFile[..len])) {
                ids.push(entry.th32ProcessID);
            }
            // SAFETY: as above.
            more = unsafe { Process32NextW(snapshot.0, &mut entry) } != 0;
        }
        ids
    }

    /// The top-level windows of one process, gathered by [`each_window`].
    struct Search {
        id: u32,
        found: Vec<HWND>,
    }

    unsafe extern "system" fn each_window(window: HWND, data: LPARAM) -> windows_sys::core::BOOL {
        // SAFETY: `data` is the `Search` that `ask_to_close` passes, alive
        // for the whole `EnumWindows` call.
        let wanted = unsafe { &mut *(data as *mut Search) };
        let mut id = 0u32;
        // SAFETY: `id` is ours.
        unsafe { GetWindowThreadProcessId(window, &mut id) };
        if id == wanted.id {
            wanted.found.push(window);
        }
        1
    }

    /// The real game, through Windows.
    pub struct WindowsGame;

    impl Game for WindowsGame {
        type Process = Process;

        fn find(&mut self) -> AppResult<Vec<Process>> {
            let mut processes = Vec::new();
            for id in tf2_ids() {
                // SAFETY: no pointers; a null handle is checked below.
                let handle = unsafe { OpenProcess(PROCESS_TERMINATE | PROCESS_SYNCHRONIZE, 0, id) };
                if handle.is_null() {
                    // SAFETY: reads this thread's last error.
                    if unsafe { GetLastError() } == ERROR_ACCESS_DENIED {
                        return Err(admin());
                    }
                    // It exited between the two looks.
                    continue;
                }
                processes.push(Process { id, handle: Owned(handle) });
            }
            Ok(processes)
        }

        fn ask_to_close(&mut self, process: &Process) -> usize {
            let mut search = Search { id: process.id, found: Vec::new() };
            // SAFETY: the callback uses `search` only during this call.
            unsafe { EnumWindows(Some(each_window), &mut search as *mut Search as LPARAM) };
            search
                .found
                .iter()
                // SAFETY: posts a message without pointers; a window gone by
                // now only makes the call fail.
                .filter(|&&window| unsafe { PostMessageW(window, WM_CLOSE, 0, 0) } != 0)
                .count()
        }

        fn exits_within(&mut self, process: &Process, ms: u32) -> bool {
            // SAFETY: the handle is open and has SYNCHRONIZE access.
            unsafe { WaitForSingleObject(process.handle.0, ms) == WAIT_OBJECT_0 }
        }

        fn end(&mut self, process: &Process) -> AppResult<()> {
            // SAFETY: the handle is open with PROCESS_TERMINATE access.
            if unsafe { TerminateProcess(process.handle.0, 1) } != 0 || self.exits_within(process, 0) {
                return Ok(());
            }
            // SAFETY: reads this thread's last error.
            let code = unsafe { GetLastError() };
            log::warn!("idle mode: couldn't end TF2: error {code}");
            Err(AppError::invalid("Couldn't stop TF2. Press Stop on TF2 in your Steam library."))
        }
    }
}

#[cfg(test)]
mod tests;
