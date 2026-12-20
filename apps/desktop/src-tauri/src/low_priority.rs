//! Heavy disk and CPU work below normal priority (#1101): hashing files to
//! compare or verify a pack, and unpacking mods. TF2 (and anything else the
//! player runs) gets the CPU first; when nothing else wants it this work runs
//! at full speed, so a Compare with the game closed takes no longer.
//!
//! Windows lowers the blocking thread's priority for the job and puts it
//! back after, since tokio reuses the thread. Linux can't raise a thread's
//! priority again without privileges, so the job runs on its own thread,
//! niced, that ends with it. macOS has no TF2 any more and runs it as is.

use tokio::task::JoinHandle;

/// `nice` of the job's thread on Linux (0 normal, 19 lowest).
#[cfg(target_os = "linux")]
const NICE: i32 = 10;

/// `tokio::task::spawn_blocking`, with `work` below normal priority.
pub fn spawn<T, F>(work: F) -> JoinHandle<T>
where
    F: FnOnce() -> T + Send + 'static,
    T: Send + 'static,
{
    tokio::task::spawn_blocking(move || run(work))
}

/// Runs `work` below normal priority and returns what it returns.
#[cfg(windows)]
pub fn run<T>(work: impl FnOnce() -> T) -> T {
    use windows_sys::Win32::System::Threading::{
        GetCurrentThread, GetThreadPriority, SetThreadPriority, THREAD_PRIORITY_BELOW_NORMAL,
    };

    /// `GetThreadPriority` failed (`THREAD_PRIORITY_ERROR_RETURN`).
    const UNKNOWN: i32 = i32::MAX;

    /// Puts the thread's priority back, also if `work` panics.
    struct Restore(i32);
    impl Drop for Restore {
        fn drop(&mut self) {
            // SAFETY: the pseudo handle of the current thread, always valid.
            unsafe { SetThreadPriority(GetCurrentThread(), self.0) };
        }
    }

    // SAFETY: as above; only this thread's own priority changes.
    let before = unsafe { GetThreadPriority(GetCurrentThread()) };
    let lowered = before != UNKNOWN
        && before > THREAD_PRIORITY_BELOW_NORMAL
        // SAFETY: as above.
        && unsafe { SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL) } != 0;
    let _restore = lowered.then_some(Restore(before));
    work()
}

/// Runs `work` below normal priority and returns what it returns.
#[cfg(target_os = "linux")]
pub fn run<T: Send>(work: impl FnOnce() -> T + Send) -> T {
    std::thread::scope(|scope| {
        let job = scope.spawn(|| {
            // SAFETY: on Linux `PRIO_PROCESS` with 0 sets the nice value of
            // the calling thread only, the one this job owns.
            unsafe { libc::setpriority(libc::PRIO_PROCESS, 0, NICE) };
            work()
        });
        match job.join() {
            Ok(done) => done,
            Err(panic) => std::panic::resume_unwind(panic),
        }
    })
}

/// Runs `work` as is.
#[cfg(not(any(windows, target_os = "linux")))]
pub fn run<T>(work: impl FnOnce() -> T) -> T {
    work()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn the_job_returns_its_result() {
        assert_eq!(spawn(|| 6 * 7).await.expect("join"), 42);
        assert_eq!(run(|| "done"), "done");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_niceness_stays_with_the_job() {
        // SAFETY: reads this thread's nice value.
        let mine = || unsafe { libc::getpriority(libc::PRIO_PROCESS, 0) };
        let before = mine();
        let during = run(mine);
        assert!(during >= NICE.max(before), "job ran at nice {during}");
        assert_eq!(mine(), before, "the caller's priority is untouched");
    }

    #[cfg(windows)]
    #[test]
    fn windows_priority_comes_back_after_the_job() {
        use windows_sys::Win32::System::Threading::{GetCurrentThread, GetThreadPriority};
        // SAFETY: reads this thread's priority.
        let mine = || unsafe { GetThreadPriority(GetCurrentThread()) };
        let before = mine();
        let during = run(mine);
        assert!(during <= before);
        assert_eq!(mine(), before);
    }
}
