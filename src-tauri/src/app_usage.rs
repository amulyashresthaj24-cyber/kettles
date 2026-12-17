//! Personal app-usage capture (timer-only).
//!
//! While a running timer session is active, poll the foreground process and
//! store spans on disk. When the focused app is a browser and the companion
//! extension has reported a fresh hostname, the span also carries that site.
//!
//! This is not billed time: nothing here is written to sessions JSONB or uploaded.
//! Page addresses, titles, and queries are never stored. The executable spec
//! for these rules is `scripts/browser-usage/model.mjs`.
//!
//! Sibling thread to idle detection — do not fold this into the idle poll.

#[cfg(target_os = "windows")]
use crate::IDLE_THRESHOLD_SECS;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const POLL_INTERVAL: Duration = Duration::from_secs(2);
const MIN_SPAN_MS: u64 = 1_000;
const MERGE_GAP_MS: u64 = 3_000;
const SITE_FRESH_MS: u64 = 180_000;
const RETENTION_MS: u64 = 90 * 86_400_000;
const FILENAME: &str = "app-usage.json";

const BROWSER_EXES: &[&str] = &[
    "chrome.exe",
    "msedge.exe",
    "firefox.exe",
    "brave.exe",
    "opera.exe",
    "vivaldi.exe",
    "chromium.exe",
    "arc.exe",
    "island.exe",
    "whale.exe",
];

static POLL_RUNNING: AtomicBool = AtomicBool::new(true);
static STATE: OnceLock<Mutex<AppUsageStore>> = OnceLock::new();

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppUsageSpan {
    pub exe: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub site: Option<String>,
    pub started_at: u64,
    pub ended_at: u64,
    pub session_id: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct AppUsageFile {
    version: u32,
    spans: Vec<AppUsageSpan>,
}

struct BrowserSighting {
    exe: String,
    host: String,
    seen_at: u64,
}

struct OpenSpan {
    exe: String,
    site: Option<String>,
    started_at: u64,
    session_id: String,
}

struct AppUsageStore {
    path: PathBuf,
    enabled: bool,
    browser_sites: bool,
    running: bool,
    session_id: Option<String>,
    current: Option<OpenSpan>,
    spans: Vec<AppUsageSpan>,
    sightings: Vec<BrowserSighting>,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn store() -> Option<&'static Mutex<AppUsageStore>> {
    STATE.get()
}

fn load_spans(path: &Path) -> Vec<AppUsageSpan> {
    let Ok(bytes) = std::fs::read(path) else {
        return Vec::new();
    };
    match serde_json::from_slice::<AppUsageFile>(&bytes) {
        Ok(file) if file.version == 1 => file.spans,
        _ => Vec::new(),
    }
}

fn persist(store: &AppUsageStore) {
    if let Some(parent) = store.path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let file = AppUsageFile {
        version: 1,
        spans: store.spans.clone(),
    };
    if let Ok(json) = serde_json::to_vec(&file) {
        let _ = std::fs::write(&store.path, json);
    }
}

fn prune(spans: &mut Vec<AppUsageSpan>, now: u64) {
    let cutoff = now.saturating_sub(RETENTION_MS);
    spans.retain(|s| s.ended_at >= cutoff);
}

fn same_site(a: &Option<String>, b: &Option<String>) -> bool {
    match (a, b) {
        (Some(left), Some(right)) => left.eq_ignore_ascii_case(right),
        (None, None) => true,
        _ => false,
    }
}

fn close_current_at(store: &mut AppUsageStore, now: u64) -> bool {
    let Some(cur) = store.current.take() else {
        return false;
    };
    if now.saturating_sub(cur.started_at) < MIN_SPAN_MS {
        return false;
    }
    if let Some(last) = store.spans.last_mut() {
        if last.exe.eq_ignore_ascii_case(&cur.exe)
            && same_site(&last.site, &cur.site)
            && last.session_id == cur.session_id
            && cur.started_at >= last.ended_at
            && cur.started_at.saturating_sub(last.ended_at) <= MERGE_GAP_MS
        {
            last.ended_at = now;
            prune(&mut store.spans, now);
            persist(store);
            return true;
        }
    }
    store.spans.push(AppUsageSpan {
        exe: cur.exe,
        site: cur.site,
        started_at: cur.started_at,
        ended_at: now,
        session_id: cur.session_id,
    });
    prune(&mut store.spans, now);
    persist(store);
    true
}

fn close_current(store: &mut AppUsageStore) -> bool {
    close_current_at(store, now_ms())
}

fn snapshot_at(store: &AppUsageStore, from_ms: u64, to_ms: u64, now: u64) -> Vec<AppUsageSpan> {
    let mut out: Vec<AppUsageSpan> = store
        .spans
        .iter()
        .filter(|s| s.ended_at > from_ms && s.started_at < to_ms)
        .cloned()
        .collect();
    if let Some(cur) = &store.current {
        if now > from_ms && cur.started_at < to_ms {
            out.push(AppUsageSpan {
                exe: cur.exe.clone(),
                site: cur.site.clone(),
                started_at: cur.started_at,
                ended_at: now.max(cur.started_at),
                session_id: cur.session_id.clone(),
            });
        }
    }
    out
}

fn is_browser_exe(exe: &str) -> bool {
    let key = exe.trim();
    BROWSER_EXES
        .iter()
        .any(|name| name.eq_ignore_ascii_case(key))
}

fn is_ipv4(host: &str) -> bool {
    let parts: Vec<&str> = host.split('.').collect();
    if parts.len() != 4 {
        return false;
    }
    parts.iter().all(|part| {
        !part.is_empty()
            && part.len() <= 3
            && part.chars().all(|c| c.is_ascii_digit())
            && part.parse::<u16>().map(|n| n <= 255).unwrap_or(false)
    })
}

fn is_ip_or_local(host: &str) -> bool {
    host == "localhost" || host == "::1" || host == "[::1]" || is_ipv4(host)
}

fn valid_label(label: &str) -> bool {
    if label.is_empty() || label.len() > 63 || label.starts_with('-') || label.ends_with('-') {
        return false;
    }
    label.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn valid_hostname(name: &str) -> bool {
    if name.is_empty()
        || name.len() > 253
        || name.starts_with('.')
        || name.ends_with('.')
        || name.contains("..")
    {
        return false;
    }
    name.split('.').all(valid_label)
}

struct HostPort<'a> {
    name: &'a str,
    port: Option<&'a str>,
}

fn split_host_port(input: &str) -> Option<HostPort<'_>> {
    if input.starts_with('[') {
        let end = input.find(']')?;
        let name = &input[..=end];
        let after = &input[end + 1..];
        if after.is_empty() {
            return Some(HostPort { name, port: None });
        }
        let port = after.strip_prefix(':')?;
        if port.is_empty() || port.contains(':') {
            return None;
        }
        return Some(HostPort {
            name,
            port: Some(port),
        });
    }
    match input.matches(':').count() {
        0 => Some(HostPort {
            name: input,
            port: None,
        }),
        1 => {
            let (name, port) = input.split_once(':')?;
            if port.is_empty() {
                return None;
            }
            Some(HostPort {
                name,
                port: Some(port),
            })
        }
        _ => None,
    }
}

fn normalize_host(raw: &str) -> Option<String> {
    let mut s = raw.trim().to_ascii_lowercase();
    while s.ends_with('.') {
        s.pop();
    }
    if s.is_empty() || s.len() > 253 {
        return None;
    }
    if s.chars().any(|c| {
        matches!(
            c,
            '/' | '?' | '#' | '@' | '\\' | ' ' | '\t' | '"' | '\'' | '<' | '>'
        )
    }) {
        return None;
    }
    let split = split_host_port(&s)?;
    if split.name.is_empty() {
        return None;
    }
    let mut name = if let Some(stripped) = split.name.strip_prefix("www.") {
        stripped.to_string()
    } else {
        split.name.to_string()
    };
    if name == "::1" {
        name = "[::1]".to_string();
    }
    if name != "[::1]" && !valid_hostname(&name) {
        return None;
    }
    if name.is_empty() {
        return None;
    }
    match split.port {
        None => Some(name),
        Some(port) => {
            if port.is_empty() || port.len() > 5 || !port.chars().all(|c| c.is_ascii_digit()) {
                return None;
            }
            let n: u32 = port.parse().ok()?;
            if !(1..=65535).contains(&n) {
                return None;
            }
            if is_ip_or_local(&name) && port != "80" && port != "443" {
                Some(format!("{name}:{port}"))
            } else {
                Some(name)
            }
        }
    }
}

fn site_for_foreground(store: &AppUsageStore, exe: &str, now: u64) -> Option<String> {
    if !store.browser_sites || !is_browser_exe(exe) {
        return None;
    }
    let fresh: Vec<&BrowserSighting> = store
        .sightings
        .iter()
        .filter(|s| now.saturating_sub(s.seen_at) <= SITE_FRESH_MS && now >= s.seen_at)
        .collect();
    if let Some(hit) = fresh.iter().find(|s| s.exe.eq_ignore_ascii_case(exe)) {
        return Some(hit.host.clone());
    }
    // One companion, and a browser is in front. Brave often identifies as Chrome.
    if fresh.len() == 1 {
        return Some(fresh[0].host.clone());
    }
    None
}

fn apply_foreground(store: &mut AppUsageStore, exe: Option<&str>, now: u64) {
    let Some(name) = exe.map(str::trim).filter(|s| !s.is_empty()) else {
        close_current_at(store, now);
        return;
    };
    if !store.enabled || !store.running || store.session_id.is_none() {
        close_current_at(store, now);
        return;
    }
    let site = site_for_foreground(store, name, now);
    let session_id = store.session_id.clone().unwrap_or_default();
    if let Some(cur) = &store.current {
        if cur.exe.eq_ignore_ascii_case(name)
            && same_site(&cur.site, &site)
            && cur.session_id == session_id
        {
            return;
        }
    }
    close_current_at(store, now);
    store.current = Some(OpenSpan {
        exe: name.to_string(),
        site,
        started_at: now,
        session_id,
    });
}

fn note_focus(store: &mut AppUsageStore, browser_exe: &str, host: Option<&str>, now: u64) -> bool {
    if !store.browser_sites {
        return false;
    }
    let exe = browser_exe.trim();
    if !is_browser_exe(exe) {
        return false;
    }
    let normalized = host.and_then(normalize_host);
    store.sightings.retain(|s| !s.exe.eq_ignore_ascii_case(exe));
    let recorded = if let Some(host) = normalized {
        store.sightings.push(BrowserSighting {
            exe: exe.to_string(),
            host,
            seen_at: now,
        });
        true
    } else {
        false
    };
    if let Some(current) = store.current.as_ref().map(|c| c.exe.clone()) {
        apply_foreground(store, Some(&current), now);
    }
    recorded
}

fn assign_session(store: &mut AppUsageStore, session_id: Option<String>, running: bool, now: u64) {
    let session_id = session_id.filter(|s| !s.is_empty());
    let running = running && session_id.is_some();
    let changed = store.session_id != session_id;
    if !running || changed {
        close_current_at(store, now);
    }
    store.session_id = session_id;
    store.running = running;
}

fn tick(store: &mut AppUsageStore) {
    let now = now_ms();
    if !store.enabled || !store.running || store.session_id.is_none() {
        close_current_at(store, now);
        return;
    }

    #[cfg(target_os = "windows")]
    {
        if idle_seconds() >= IDLE_THRESHOLD_SECS.load(Ordering::Relaxed) {
            close_current_at(store, now);
            return;
        }
        let exe = foreground_exe_name();
        apply_foreground(store, exe.as_deref(), now);
    }

    #[cfg(not(target_os = "windows"))]
    {
        close_current_at(store, now);
    }
}

/// Resolve app data dir, load existing spans, spawn the Windows poll thread.
pub fn start(app: AppHandle) {
    let data_dir = match app.path().app_data_dir() {
        Ok(p) => p,
        Err(e) => {
            log::error!("app_usage: cannot resolve app data dir: {e}");
            return;
        }
    };
    if let Err(e) = std::fs::create_dir_all(&data_dir) {
        log::error!("app_usage: cannot create app data dir: {e}");
        return;
    }
    let path = data_dir.join(FILENAME);
    let spans = load_spans(&path);
    let _ = STATE.set(Mutex::new(AppUsageStore {
        path,
        enabled: false,
        browser_sites: false,
        running: false,
        session_id: None,
        current: None,
        spans,
        sightings: Vec::new(),
    }));

    #[cfg(target_os = "windows")]
    std::thread::spawn(|| {
        while POLL_RUNNING.load(Ordering::Relaxed) {
            std::thread::sleep(POLL_INTERVAL);
            if !POLL_RUNNING.load(Ordering::Relaxed) {
                break;
            }
            if let Some(lock) = store() {
                let mut state = lock.lock().unwrap_or_else(|e| e.into_inner());
                tick(&mut state);
            }
        }
    });
}

/// Close the open span and stop the poll thread.
pub fn on_shutdown() {
    POLL_RUNNING.store(false, Ordering::Relaxed);
    if let Some(lock) = store() {
        let mut state = lock.lock().unwrap_or_else(|e| e.into_inner());
        close_current(&mut state);
    }
}

#[tauri::command]
pub fn set_app_usage_enabled(enabled: bool) {
    let Some(lock) = store() else { return };
    let mut state = lock.lock().unwrap_or_else(|e| e.into_inner());
    state.enabled = enabled;
    if !enabled {
        close_current(&mut state);
    }
}

#[tauri::command]
pub fn set_browser_site_tracking(enabled: bool) {
    let Some(lock) = store() else { return };
    let mut state = lock.lock().unwrap_or_else(|e| e.into_inner());
    let was = state.browser_sites;
    state.browser_sites = enabled;
    if !enabled {
        state.sightings.clear();
        if was {
            close_current(&mut state);
        }
    }
}

/// Hostname from the companion extension. Ignored unless site tracking is on.
pub fn note_browser_focus(browser_exe: &str, host: Option<&str>) -> bool {
    let Some(lock) = store() else { return false };
    let mut state = lock.lock().unwrap_or_else(|e| e.into_inner());
    note_focus(&mut state, browser_exe, host, now_ms())
}

#[tauri::command]
pub fn set_app_usage_session(session_id: Option<String>, running: bool) {
    let Some(lock) = store() else { return };
    let mut state = lock.lock().unwrap_or_else(|e| e.into_inner());
    assign_session(&mut state, session_id, running, now_ms());
}

#[tauri::command]
pub fn get_app_usage_summary(from_ms: u64, to_ms: u64) -> Vec<AppUsageSpan> {
    let Some(lock) = store() else {
        return Vec::new();
    };
    let state = lock.lock().unwrap_or_else(|e| e.into_inner());
    snapshot_at(&state, from_ms, to_ms, now_ms())
}

#[tauri::command]
pub fn clear_app_usage() {
    let Some(lock) = store() else { return };
    let mut state = lock.lock().unwrap_or_else(|e| e.into_inner());
    state.current = None;
    state.spans.clear();
    persist(&state);
}

#[cfg(target_os = "windows")]
fn idle_seconds() -> u64 {
    use std::mem;

    #[repr(C)]
    struct LastInputInfo {
        cb_size: u32,
        dw_time: u32,
    }

    extern "system" {
        fn GetLastInputInfo(plii: *mut LastInputInfo) -> i32;
        fn GetTickCount() -> u32;
    }

    unsafe {
        let mut lii = LastInputInfo {
            cb_size: mem::size_of::<LastInputInfo>() as u32,
            dw_time: 0,
        };
        if GetLastInputInfo(&mut lii) != 0 {
            let tick = GetTickCount();
            let idle_ms = tick.wrapping_sub(lii.dw_time);
            (idle_ms / 1000) as u64
        } else {
            0
        }
    }
}

#[cfg(target_os = "windows")]
fn foreground_exe_name() -> Option<String> {
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;

    extern "system" {
        fn GetForegroundWindow() -> isize;
        fn GetWindowThreadProcessId(hwnd: isize, lpdw_process_id: *mut u32) -> u32;
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
        fn QueryFullProcessImageNameW(
            handle: isize,
            flags: u32,
            buf: *mut u16,
            size: *mut u32,
        ) -> i32;
        fn CloseHandle(handle: isize) -> i32;
    }

    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd == 0 {
            return None;
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 {
            return None;
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle == 0 {
            return None;
        }
        let mut buf = [0u16; 512];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut size);
        CloseHandle(handle);
        if ok == 0 || size == 0 {
            return None;
        }
        let n = (size as usize).min(buf.len());
        let path = String::from_utf16_lossy(&buf[..n]);
        let name = path
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or(path.as_str())
            .trim();
        if name.is_empty() {
            None
        } else {
            Some(name.to_string())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicU64;

    fn test_store() -> (AppUsageStore, PathBuf) {
        static N: AtomicU64 = AtomicU64::new(0);
        let n = N.fetch_add(1, Ordering::Relaxed);
        let path =
            std::env::temp_dir().join(format!("kettles-app-usage-{}-{n}.json", std::process::id()));
        let store = AppUsageStore {
            path: path.clone(),
            enabled: true,
            browser_sites: true,
            running: false,
            session_id: None,
            current: None,
            spans: Vec::new(),
            sightings: Vec::new(),
        };
        (store, path)
    }

    fn seconds(span: &AppUsageSpan) -> u64 {
        span.ended_at.saturating_sub(span.started_at) / 1000
    }

    #[test]
    fn normalizes_hosts_and_rejects_addresses() {
        assert_eq!(normalize_host("GitHub.com").as_deref(), Some("github.com"));
        assert_eq!(
            normalize_host("www.github.com").as_deref(),
            Some("github.com")
        );
        assert_eq!(
            normalize_host("localhost:3000").as_deref(),
            Some("localhost:3000")
        );
        assert_eq!(
            normalize_host("github.com:8443").as_deref(),
            Some("github.com")
        );
        assert_eq!(
            normalize_host("127.0.0.1:8080").as_deref(),
            Some("127.0.0.1:8080")
        );
        assert!(normalize_host("https://github.com/a?token=1").is_none());
        assert!(normalize_host("github.com/secret").is_none());
        assert!(normalize_host("youtube.com?v=1").is_none());
        assert!(normalize_host("").is_none());
    }

    #[test]
    fn workday_matches_the_js_spec() {
        let (mut store, path) = test_store();
        let t = 1_700_000_000_000;
        assign_session(&mut store, Some("s1".into()), true, t);
        apply_foreground(&mut store, Some("Code.exe"), t);
        apply_foreground(&mut store, Some("chrome.exe"), t + 30_000);
        assert!(note_focus(
            &mut store,
            "chrome.exe",
            Some("github.com"),
            t + 32_000
        ));
        assert!(note_focus(
            &mut store,
            "chrome.exe",
            Some("mail.google.com"),
            t + 90_000
        ));
        apply_foreground(&mut store, Some("Code.exe"), t + 120_000);
        assign_session(&mut store, Some("s1".into()), false, t + 150_000);

        let spans = snapshot_at(&store, 0, t + 200_000, t + 150_000);
        let view: Vec<(&str, Option<&str>, u64)> = spans
            .iter()
            .map(|s| (s.exe.as_str(), s.site.as_deref(), seconds(s)))
            .collect();
        assert_eq!(
            view,
            vec![
                ("Code.exe", None, 30),
                ("chrome.exe", None, 2),
                ("chrome.exe", Some("github.com"), 58),
                ("chrome.exe", Some("mail.google.com"), 30),
                ("Code.exe", None, 30),
            ]
        );
        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn stale_site_is_not_attached() {
        let (mut store, path) = test_store();
        let t = 1_700_000_000_000;
        assign_session(&mut store, Some("s1".into()), true, t);
        note_focus(&mut store, "chrome.exe", Some("github.com"), t);
        apply_foreground(&mut store, Some("chrome.exe"), t + 181_000);
        assign_session(&mut store, Some("s1".into()), false, t + 200_000);
        let spans = snapshot_at(&store, 0, t + 300_000, t + 200_000);
        assert_eq!(spans.len(), 1);
        assert_eq!(spans[0].exe, "chrome.exe");
        assert_eq!(spans[0].site, None);
        assert_eq!(seconds(&spans[0]), 19);
        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn single_sighting_covers_a_browser_with_a_different_exe() {
        let (mut store, path) = test_store();
        let t = 1_700_000_000_000;
        assign_session(&mut store, Some("s1".into()), true, t);
        note_focus(&mut store, "chrome.exe", Some("github.com"), t);
        apply_foreground(&mut store, Some("brave.exe"), t + 1_000);
        assert_eq!(
            store
                .current
                .as_ref()
                .and_then(|c| c.site.clone())
                .as_deref(),
            Some("github.com")
        );
        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn site_tracking_off_keeps_the_exe_only() {
        let (mut store, path) = test_store();
        store.browser_sites = false;
        let t = 1_700_000_000_000;
        assign_session(&mut store, Some("s1".into()), true, t);
        assert!(!note_focus(&mut store, "chrome.exe", Some("github.com"), t));
        apply_foreground(&mut store, Some("chrome.exe"), t);
        assign_session(&mut store, Some("s1".into()), false, t + 10_000);
        let spans = snapshot_at(&store, 0, t + 20_000, t + 10_000);
        assert_eq!(spans.len(), 1);
        assert_eq!(spans[0].site, None);
        assert_eq!(seconds(&spans[0]), 10);
        let _ = std::fs::remove_file(path);
    }
}
