//! Hardened native Tauri v2 DLC pack manager.
//!
//! Security & reliability guarantees:
//! - Strict pack ID allowlist and canonical path confinement inside `app_data_dir()/dlc`
//! - HTTPS-only download host allowlist validated on every redirect hop (max 5 redirects)
//! - Streaming download to `<packId>.part` with HTTP Range resume support
//! - Pause preserves `.part`; Cancel/checksum mismatch/error deletes `.part`
//! - Streaming SHA-256 verification (constant-time equality) before atomic rename
//! - Streaming Zstd decompression for `.sqlite.zst` with size (4 GiB) and ratio (20:1) guards

use futures_util::StreamExt;
use reqwest::header::{LOCATION, RANGE};
use reqwest::redirect::Policy;
use reqwest::{Client, StatusCode, Url};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::{AsyncSeekExt, AsyncWriteExt};

const DLC_SUBDIR: &str = "dlc";
const MAX_REDIRECTS: usize = 5;
const BUFFER_BYTES: usize = 64 * 1024;
const PROGRESS_EMIT_INTERVAL: Duration = Duration::from_millis(120);
const MAX_DECOMPRESSED_BYTES: u64 = 4 * 1024 * 1024 * 1024; // 4 GiB
const MAX_DECOMPRESSION_RATIO: f64 = 20.0;

const ALLOWED_PACK_IDS: &[&str] = &[
    "book_full",
    "maia3_79m",
    "puzzles_full",
    "tablebases_opt",
];

const ALLOWED_HOSTS: &[&str] = &[
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
];

#[derive(Clone, Default)]
pub struct ActiveTransfer {
    pub cancelled: Arc<AtomicBool>,
    pub keep_temp: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct DlcState {
    transfers: Mutex<HashMap<String, ActiveTransfer>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DlcProgressPayload {
    pub pack_id: String,
    pub bytes_downloaded: u64,
    pub total_bytes: u64,
    pub resume_supported: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DlcDownloadResult {
    pub bytes_written: u64,
    pub resume_supported: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DlcFinalizeResult {
    pub local_path: String,
    pub installed_bytes: u64,
}

fn validate_pack_id(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if !ALLOWED_PACK_IDS.contains(&trimmed) {
        return Err(format!("Disallowed DLC pack id: {trimmed}"));
    }
    Ok(trimmed.to_string())
}

fn is_valid_sha256_hex(raw: &str) -> bool {
    raw.len() == 64 && raw.bytes().all(|b| b.is_ascii_hexdigit())
}

fn constant_time_equal(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn to_hex_lower(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

fn dlc_root(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app_data_dir: {e}"))?;
    let dir = base.join(DLC_SUBDIR);
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create DLC directory {}: {e}", dir.display()))?;
    std::fs::canonicalize(&dir)
        .map_err(|e| format!("Failed to canonicalize DLC directory: {e}"))
}

fn resolve_confined_path(root: &Path, relative_name: &str) -> Result<PathBuf, String> {
    let trimmed = relative_name.trim();
    if trimmed.is_empty()
        || trimmed.contains('\0')
        || trimmed.contains("..")
        || trimmed.starts_with('/')
        || trimmed.starts_with('\\')
        || trimmed.ends_with('/')
        || trimmed.contains('\\')
    {
        return Err(format!("Unsafe DLC filename: {relative_name}"));
    }

    let rel = Path::new(trimmed);
    for comp in rel.components() {
        if !matches!(comp, Component::Normal(_)) {
            return Err(format!("Disallowed path component in DLC filename: {relative_name}"));
        }
    }

    let joined = root.join(rel);
    if !joined.starts_with(root) || joined == root {
        return Err(format!("DLC path escaped confined root: {relative_name}"));
    }
    Ok(joined)
}

fn temp_file_for(root: &Path, pack_id: &str) -> Result<PathBuf, String> {
    resolve_confined_path(root, &format!("{pack_id}.part"))
}

fn validate_allowlisted_https_url(raw: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw.trim()).map_err(|e| format!("Invalid DLC URL: {e}"))?;
    if parsed.scheme() != "https" {
        return Err(format!("DLC downloads require HTTPS (got {})", parsed.scheme()));
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "DLC URL is missing host".to_string())?
        .to_ascii_lowercase();
    if !ALLOWED_HOSTS.contains(&host.as_str()) {
        return Err(format!("DLC download host is not allowlisted: {host}"));
    }
    Ok(parsed)
}

async fn send_allowlisted_get(
    client: &Client,
    raw_url: &str,
    resume_from_byte: u64,
) -> Result<reqwest::Response, String> {
    let mut current = raw_url.to_string();
    for _ in 0..=MAX_REDIRECTS {
        let validated = validate_allowlisted_https_url(&current)?;
        let mut req = client
            .get(validated.clone())
            .header("User-Agent", "GrandmasterStudio-Desktop/0.1.0")
            .header("Accept-Encoding", "identity");
        if resume_from_byte > 0 {
            req = req.header(RANGE, format!("bytes={resume_from_byte}-"));
        }
        let resp = req
            .send()
            .await
            .map_err(|e| format!("HTTP request failed: {e}"))?;
        let status = resp.status();
        if status.is_redirection() {
            let loc = resp
                .headers()
                .get(LOCATION)
                .ok_or_else(|| format!("HTTP {status} redirect missing Location header"))?
                .to_str()
                .map_err(|_| "Redirect Location header is not valid ASCII".to_string())?;
            let next = validated
                .join(loc)
                .map_err(|e| format!("Invalid redirect URL: {e}"))?;
            current = next.to_string();
            continue;
        }
        return Ok(resp);
    }
    Err(format!("Too many redirects (>{MAX_REDIRECTS})"))
}

fn compute_sha256_hex(path: &Path) -> Result<String, String> {
    let file = std::fs::File::open(path)
        .map_err(|e| format!("Failed to open {} for hashing: {e}", path.display()))?;
    let mut reader = BufReader::with_capacity(BUFFER_BYTES, file);
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; BUFFER_BYTES];
    loop {
        let n = reader
            .read(&mut buf)
            .map_err(|e| format!("Read error hashing {}: {e}", path.display()))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(to_hex_lower(&hasher.finalize()))
}

#[tauri::command]
pub async fn dlc_get_available_disk_bytes(app: AppHandle) -> Result<u64, String> {
    let root = dlc_root(&app)?;
    fs2::available_space(&root).map_err(|e| format!("Failed to query disk space: {e}"))
}

#[tauri::command]
pub async fn dlc_get_temp_file_size(app: AppHandle, pack_id: String) -> Result<u64, String> {
    let valid_id = validate_pack_id(&pack_id)?;
    let root = dlc_root(&app)?;
    let part = temp_file_for(&root, &valid_id)?;
    match std::fs::metadata(&part) {
        Ok(meta) if meta.is_file() => Ok(meta.len()),
        _ => Ok(0),
    }
}

#[tauri::command]
pub async fn dlc_abort_download(
    app: AppHandle,
    state: State<'_, DlcState>,
    pack_id: String,
    keep_temp: bool,
) -> Result<(), String> {
    let valid_id = validate_pack_id(&pack_id)?;
    {
        let map = state
            .transfers
            .lock()
            .map_err(|_| "DLC transfer lock poisoned".to_string())?;
        if let Some(transfer) = map.get(&valid_id) {
            transfer.keep_temp.store(keep_temp, Ordering::SeqCst);
            transfer.cancelled.store(true, Ordering::SeqCst);
        }
    }
    if !keep_temp {
        let root = dlc_root(&app)?;
        let part = temp_file_for(&root, &valid_id)?;
        let _ = std::fs::remove_file(part);
    }
    Ok(())
}

#[tauri::command]
pub async fn dlc_download_to_temp(
    app: AppHandle,
    state: State<'_, DlcState>,
    pack_id: String,
    url: String,
    compressed_bytes: u64,
    resume_from_byte: u64,
) -> Result<DlcDownloadResult, String> {
    let valid_id = validate_pack_id(&pack_id)?;
    let root = dlc_root(&app)?;
    let part = temp_file_for(&root, &valid_id)?;

    let mut effective_resume = resume_from_byte;
    if effective_resume > 0 {
        let on_disk = std::fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
        if on_disk != effective_resume {
            effective_resume = on_disk;
        }
    }

    let transfer = ActiveTransfer::default();
    {
        let mut map = state
            .transfers
            .lock()
            .map_err(|_| "DLC transfer lock poisoned".to_string())?;
        if map.contains_key(&valid_id) {
            return Err(format!("Download already in progress for {valid_id}"));
        }
        map.insert(valid_id.clone(), transfer.clone());
    }

    let result: Result<DlcDownloadResult, String> = async {
        let client = Client::builder()
            .redirect(Policy::none())
            .connect_timeout(Duration::from_secs(20))
            .build()
            .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

        let resp = send_allowlisted_get(&client, &url, effective_resume).await?;
        let status = resp.status();
        let resume_supported = status == StatusCode::PARTIAL_CONTENT;
        if status != StatusCode::OK && !resume_supported {
            return Err(format!("Unexpected HTTP status {status} while downloading {valid_id}"));
        }

        if !resume_supported {
            effective_resume = 0;
        }

        let content_len = resp.content_length().unwrap_or(0);
        let total_bytes = if resume_supported && content_len > 0 {
            effective_resume + content_len
        } else if content_len > 0 {
            content_len
        } else {
            compressed_bytes
        };

        let mut file = if resume_supported && effective_resume > 0 {
            let mut f = tokio::fs::OpenOptions::new()
                .create(true)
                .write(true)
                .open(&part)
                .await
                .map_err(|e| format!("Failed to open temp file for resume: {e}"))?;
            f.seek(std::io::SeekFrom::Start(effective_resume))
                .await
                .map_err(|e| format!("Failed to seek temp file: {e}"))?;
            f
        } else {
            tokio::fs::File::create(&part)
                .await
                .map_err(|e| format!("Failed to create temp file: {e}"))?
        };

        let mut bytes_written = effective_resume;
        let mut last_emit = Instant::now();
        let mut stream = resp.bytes_stream();

        while let Some(chunk_res) = stream.next().await {
            if transfer.cancelled.load(Ordering::SeqCst) {
                return Err("ABORTED".to_string());
            }
            let chunk = chunk_res.map_err(|e| format!("Download stream error: {e}"))?;
            file.write_all(&chunk)
                .await
                .map_err(|e| format!("Failed writing temp file: {e}"))?;
            bytes_written += chunk.len() as u64;

            if last_emit.elapsed() >= PROGRESS_EMIT_INTERVAL
                || (total_bytes > 0 && bytes_written >= total_bytes)
            {
                last_emit = Instant::now();
                let _ = app.emit(
                    "dlc://progress",
                    DlcProgressPayload {
                        pack_id: valid_id.clone(),
                        bytes_downloaded: bytes_written,
                        total_bytes,
                        resume_supported,
                    },
                );
            }
        }

        file.flush()
            .await
            .map_err(|e| format!("Failed flushing temp file: {e}"))?;
        if transfer.cancelled.load(Ordering::SeqCst) {
            return Err("ABORTED".to_string());
        }

        Ok(DlcDownloadResult {
            bytes_written,
            resume_supported,
        })
    }
    .await;

    {
        let mut map = state
            .transfers
            .lock()
            .map_err(|_| "DLC transfer lock poisoned".to_string())?;
        map.remove(&valid_id);
    }

    if let Err(ref err) = result {
        if err == "ABORTED" {
            if !transfer.keep_temp.load(Ordering::SeqCst) {
                let _ = std::fs::remove_file(&part);
            }
        } else {
            let _ = std::fs::remove_file(&part);
        }
    }

    result
}

#[tauri::command]
pub async fn dlc_hash_file(
    app: AppHandle,
    pack_id: String,
    target: String,
    target_filename: String,
) -> Result<String, String> {
    let valid_id = validate_pack_id(&pack_id)?;
    let root = dlc_root(&app)?;
    let file_path = if target == "installed" {
        resolve_confined_path(&root, &target_filename)?
    } else {
        temp_file_for(&root, &valid_id)?
    };
    tokio::task::spawn_blocking(move || compute_sha256_hex(&file_path))
        .await
        .map_err(|e| format!("Hash task panicked: {e}"))?
}

#[tauri::command]
pub async fn dlc_finalize_atomically(
    app: AppHandle,
    pack_id: String,
    format: String,
    target_filename: String,
    sha256: String,
) -> Result<DlcFinalizeResult, String> {
    let valid_id = validate_pack_id(&pack_id)?;
    let expected = sha256.trim().to_ascii_lowercase();
    if !is_valid_sha256_hex(&expected) {
        return Err("Invalid expected SHA-256 digest.".to_string());
    }

    let root = dlc_root(&app)?;
    let part = temp_file_for(&root, &valid_id)?;
    if format == "tar.zst" || target_filename.trim().ends_with('/') {
        let dir_name = target_filename.trim().trim_end_matches('/').to_string();
        let final_dir = resolve_confined_path(&root, &dir_name)?;
        let staging_dir = resolve_confined_path(&root, &format!("{valid_id}.staging_dir"))?;
        let backup_dir = resolve_confined_path(&root, &format!("{valid_id}.old_dir"))?;

        return tokio::task::spawn_blocking(move || {
            if !part.is_file() {
                return Err(format!("Temporary DLC file missing: {}", part.display()));
            }
            let actual = compute_sha256_hex(&part)?;
            if !constant_time_equal(actual.as_bytes(), expected.as_bytes()) {
                let _ = std::fs::remove_file(&part);
                return Err("SHA-256 mismatch inside native finalizer; temp file deleted.".to_string());
            }

            let compressed_size = std::fs::metadata(&part)
                .map_err(|e| format!("Failed reading compressed size: {e}"))?
                .len()
                .max(1);
            let _ = std::fs::remove_dir_all(&staging_dir);
            std::fs::create_dir_all(&staging_dir)
                .map_err(|e| format!("Failed creating staging directory: {e}"))?;

            let in_file = std::fs::File::open(&part)
                .map_err(|e| format!("Failed opening .tar.zst pack: {e}"))?;
            let mut decoder = zstd::stream::read::Decoder::new(BufReader::with_capacity(BUFFER_BYTES, in_file))
                .map_err(|e| format!("Failed initializing Zstd decoder: {e}"))?;

            let mut header = [0u8; 512];
            let mut buf = vec![0u8; BUFFER_BYTES];
            let mut total_written: u64 = 0;
            let mut extracted_files: u64 = 0;

            loop {
                let mut got = 0usize;
                while got < 512 {
                    let n = decoder.read(&mut header[got..]).map_err(|e| {
                        let _ = std::fs::remove_dir_all(&staging_dir);
                        format!("Zstd/tar read error: {e}")
                    })?;
                    if n == 0 {
                        break;
                    }
                    got += n;
                }
                if got == 0 {
                    break;
                }
                if got != 512 {
                    let _ = std::fs::remove_dir_all(&staging_dir);
                    return Err("Truncated tar header in archive.".to_string());
                }
                if header.iter().all(|&b| b == 0) {
                    break;
                }

                let name_end = header[..100].iter().position(|&b| b == 0).unwrap_or(100);
                let raw_name = std::str::from_utf8(&header[..name_end])
                    .map_err(|_| {
                        let _ = std::fs::remove_dir_all(&staging_dir);
                        "Non-UTF8 tar entry name.".to_string()
                    })?
                    .trim();
                let type_flag = header[156];
                let size_end = header[124..136].iter().position(|&b| b == 0).unwrap_or(12);
                let size_str = std::str::from_utf8(&header[124..124 + size_end])
                    .map_err(|_| {
                        let _ = std::fs::remove_dir_all(&staging_dir);
                        "Invalid tar size header.".to_string()
                    })?
                    .trim();
                let file_size = if size_str.is_empty() {
                    0u64
                } else {
                    u64::from_str_radix(size_str, 8).map_err(|_| {
                        let _ = std::fs::remove_dir_all(&staging_dir);
                        format!("Invalid octal size in tar header: {size_str}")
                    })?
                };

                if type_flag == b'5' {
                    continue;
                }
                if type_flag != b'0' && type_flag != 0 {
                    let _ = std::fs::remove_dir_all(&staging_dir);
                    return Err(format!("Disallowed tar entry type {type_flag} for {raw_name}"));
                }

                let norm = raw_name.strip_prefix("./").unwrap_or(raw_name);
                let lower = norm.to_ascii_lowercase();
                if norm.is_empty()
                    || norm.contains("..")
                    || norm.contains('/')
                    || norm.contains('\\')
                    || norm.contains('\0')
                    || (!lower.ends_with(".rtbw") && !lower.ends_with(".rtbz"))
                {
                    let _ = std::fs::remove_dir_all(&staging_dir);
                    return Err(format!("Unsafe or disallowed tar entry: {raw_name}"));
                }

                let dest = staging_dir.join(norm);
                let out_file = std::fs::File::create(&dest).map_err(|e| {
                    let _ = std::fs::remove_dir_all(&staging_dir);
                    format!("Failed creating extracted file {norm}: {e}")
                })?;
                let mut writer = BufWriter::with_capacity(BUFFER_BYTES, out_file);
                let mut remaining = file_size;
                while remaining > 0 {
                    let to_read = (remaining as usize).min(buf.len());
                    let n = decoder.read(&mut buf[..to_read]).map_err(|e| {
                        let _ = std::fs::remove_dir_all(&staging_dir);
                        format!("Zstd/tar extraction error for {norm}: {e}")
                    })?;
                    if n == 0 {
                        let _ = std::fs::remove_dir_all(&staging_dir);
                        return Err(format!("Unexpected EOF while extracting {norm}"));
                    }
                    total_written += n as u64;
                    remaining -= n as u64;
                    if total_written > MAX_DECOMPRESSED_BYTES {
                        let _ = std::fs::remove_dir_all(&staging_dir);
                        return Err("Decompressed pack exceeded 4 GiB safety limit.".to_string());
                    }
                    if (total_written as f64) / (compressed_size as f64) > MAX_DECOMPRESSION_RATIO {
                        let _ = std::fs::remove_dir_all(&staging_dir);
                        return Err("Decompressed pack exceeded 20:1 ratio safety guard.".to_string());
                    }
                    writer.write_all(&buf[..n]).map_err(|e| {
                        let _ = std::fs::remove_dir_all(&staging_dir);
                        format!("Failed writing extracted file {norm}: {e}")
                    })?;
                }
                writer.flush().map_err(|e| {
                    let _ = std::fs::remove_dir_all(&staging_dir);
                    format!("Failed flushing extracted file {norm}: {e}")
                })?;
                extracted_files += 1;

                let pad = ((512 - (file_size % 512)) % 512) as usize;
                if pad > 0 {
                    let mut skipped = 0usize;
                    let mut pad_buf = [0u8; 512];
                    while skipped < pad {
                        let n = decoder.read(&mut pad_buf[skipped..pad]).map_err(|e| {
                            let _ = std::fs::remove_dir_all(&staging_dir);
                            format!("Failed reading tar padding: {e}")
                        })?;
                        if n == 0 {
                            let _ = std::fs::remove_dir_all(&staging_dir);
                            return Err("Truncated tar padding.".to_string());
                        }
                        skipped += n;
                    }
                }
            }

            if extracted_files == 0 {
                let _ = std::fs::remove_dir_all(&staging_dir);
                return Err("Tablebase archive contained no valid .rtbw/.rtbz files.".to_string());
            }
            let _ = std::fs::remove_file(&part);

            if final_dir.exists() {
                let _ = std::fs::remove_dir_all(&backup_dir);
                let _ = std::fs::rename(&final_dir, &backup_dir);
                if let Err(err) = std::fs::rename(&staging_dir, &final_dir) {
                    let _ = std::fs::rename(&backup_dir, &final_dir);
                    let _ = std::fs::remove_dir_all(&staging_dir);
                    return Err(format!("Atomic directory promote failed: {err}"));
                }
                let _ = std::fs::remove_dir_all(&backup_dir);
            } else if let Err(err) = std::fs::rename(&staging_dir, &final_dir) {
                let _ = std::fs::remove_dir_all(&staging_dir);
                return Err(format!("Atomic directory promote failed: {err}"));
            }

            Ok(DlcFinalizeResult {
                local_path: final_dir.to_string_lossy().to_string(),
                installed_bytes: total_written,
            })
        })
        .await
        .map_err(|e| format!("Finalize task panicked: {e}"))?;
    }

    let final_path = resolve_confined_path(&root, &target_filename)?;
    let staging = resolve_confined_path(&root, &format!("{valid_id}.staging"))?;
    let backup = resolve_confined_path(&root, &format!("{valid_id}.old"))?;

    tokio::task::spawn_blocking(move || {
        if !part.is_file() {
            return Err(format!("Temporary DLC file missing: {}", part.display()));
        }

        // Re-verify SHA-256 strictly inside native boundary.
        let actual = compute_sha256_hex(&part)?;
        if !constant_time_equal(actual.as_bytes(), expected.as_bytes()) {
            let _ = std::fs::remove_file(&part);
            return Err("SHA-256 mismatch inside native finalizer; temp file deleted.".to_string());
        }

        if let Some(parent) = final_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed creating target parent directory: {e}"))?;
        }
        let _ = std::fs::remove_file(&staging);

        let installed_bytes: u64 = match format.as_str() {
            "raw" => {
                if std::fs::rename(&part, &staging).is_err() {
                    std::fs::copy(&part, &staging)
                        .map_err(|e| format!("Failed staging raw DLC file: {e}"))?;
                    let _ = std::fs::remove_file(&part);
                }
                std::fs::metadata(&staging)
                    .map_err(|e| format!("Failed reading staged size: {e}"))?
                    .len()
            }
            "zst" => {
                let compressed_size = std::fs::metadata(&part)
                    .map_err(|e| format!("Failed reading compressed size: {e}"))?
                    .len()
                    .max(1);
                let in_file = std::fs::File::open(&part)
                    .map_err(|e| format!("Failed opening .zst pack: {e}"))?;
                let out_file = std::fs::File::create(&staging)
                    .map_err(|e| format!("Failed creating staging file: {e}"))?;
                let mut decoder = zstd::stream::read::Decoder::new(BufReader::with_capacity(BUFFER_BYTES, in_file))
                    .map_err(|e| format!("Failed initializing Zstd decoder: {e}"))?;
                let mut writer = BufWriter::with_capacity(BUFFER_BYTES, out_file);
                let mut buf = vec![0u8; BUFFER_BYTES];
                let mut written: u64 = 0;

                loop {
                    let n = decoder
                        .read(&mut buf)
                        .map_err(|e| {
                            let _ = std::fs::remove_file(&staging);
                            format!("Zstd decompression error: {e}")
                        })?;
                    if n == 0 {
                        break;
                    }
                    written += n as u64;
                    if written > MAX_DECOMPRESSED_BYTES {
                        let _ = std::fs::remove_file(&staging);
                        return Err("Decompressed pack exceeded 4 GiB safety limit.".to_string());
                    }
                    if (written as f64) / (compressed_size as f64) > MAX_DECOMPRESSION_RATIO {
                        let _ = std::fs::remove_file(&staging);
                        return Err("Decompressed pack exceeded 20:1 ratio safety guard.".to_string());
                    }
                    writer.write_all(&buf[..n]).map_err(|e| {
                        let _ = std::fs::remove_file(&staging);
                        format!("Failed writing decompressed file: {e}")
                    })?;
                }
                writer.flush().map_err(|e| format!("Failed flushing decompressed file: {e}"))?;
                let _ = std::fs::remove_file(&part);
                written
            }
            other => return Err(format!("Unsupported DLC format: {other}")),
        };

        if final_path.exists() {
            let _ = std::fs::remove_file(&backup);
            let _ = std::fs::rename(&final_path, &backup);
            if let Err(err) = std::fs::rename(&staging, &final_path) {
                let _ = std::fs::rename(&backup, &final_path);
                let _ = std::fs::remove_file(&staging);
                return Err(format!("Atomic promote failed: {err}"));
            }
            let _ = std::fs::remove_file(&backup);
        } else if let Err(err) = std::fs::rename(&staging, &final_path) {
            let _ = std::fs::remove_file(&staging);
            return Err(format!("Atomic promote failed: {err}"));
        }

        Ok(DlcFinalizeResult {
            local_path: final_path.to_string_lossy().to_string(),
            installed_bytes,
        })
    })
    .await
    .map_err(|e| format!("Finalize task panicked: {e}"))?
}

#[tauri::command]
pub async fn dlc_delete_temp_file(app: AppHandle, pack_id: String) -> Result<(), String> {
    let valid_id = validate_pack_id(&pack_id)?;
    let root = dlc_root(&app)?;
    let part = temp_file_for(&root, &valid_id)?;
    if part.exists() {
        std::fs::remove_file(&part)
            .map_err(|e| format!("Failed deleting temp file: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn dlc_delete_installed_pack(
    app: AppHandle,
    target_filename: String,
) -> Result<(), String> {
    let root = dlc_root(&app)?;
    let trimmed = target_filename.trim();
    if trimmed.ends_with('/') {
        let dir_path = resolve_confined_path(&root, trimmed.trim_end_matches('/'))?;
        if dir_path.exists() {
            std::fs::remove_dir_all(&dir_path)
                .map_err(|e| format!("Failed deleting installed pack directory: {e}"))?;
        }
    } else {
        let final_path = resolve_confined_path(&root, trimmed)?;
        if final_path.exists() {
            std::fs::remove_file(&final_path)
                .map_err(|e| format!("Failed deleting installed pack: {e}"))?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn dlc_exists_installed(app: AppHandle, target_filename: String) -> Result<bool, String> {
    let root = dlc_root(&app)?;
    let trimmed = target_filename.trim();
    if trimmed.ends_with('/') {
        let dir_path = resolve_confined_path(&root, trimmed.trim_end_matches('/'))?;
        let has_tb = std::fs::read_dir(&dir_path)
            .map(|entries| {
                entries.flatten().any(|entry| {
                    let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
                    (name.ends_with(".rtbw") || name.ends_with(".rtbz"))
                        && entry.metadata().map(|m| m.is_file() && m.len() > 0).unwrap_or(false)
                })
            })
            .unwrap_or(false);
        return Ok(has_tb);
    }
    let final_path = resolve_confined_path(&root, trimmed)?;
    Ok(std::fs::metadata(&final_path)
        .map(|m| m.is_file() && m.len() > 0)
        .unwrap_or(false))
}
