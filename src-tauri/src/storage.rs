use std::collections::{HashMap, HashSet};
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::{Mutex, oneshot};

const CONFIG_FILENAME: &str = "workspace-config.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceDiskConfig {
    pub enabled: bool,
    pub path: String,
    pub format: String,
    pub default_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskFileEntry {
    pub relative_path: String,
    pub content: String,
}

fn default_workspace_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve application data directory: {e}"))?;
    Ok(base.join("workspace"))
}

fn config_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Failed to resolve application config directory: {e}"))?;
    Ok(base.join(CONFIG_FILENAME))
}

fn normalize_format(raw: &str) -> String {
    if raw.trim().eq_ignore_ascii_case("yaml") || raw.trim().eq_ignore_ascii_case("yml") {
        "yaml".to_string()
    } else {
        "json".to_string()
    }
}

fn sanitize_relative_path(raw: &str) -> Result<PathBuf, String> {
    let normalized = raw.replace('\\', "/");
    let candidate = Path::new(&normalized);
    if candidate.is_absolute() {
        return Err(format!("Invalid absolute path: {raw}"));
    }
    let mut clean = PathBuf::new();
    for comp in candidate.components() {
        match comp {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            _ => return Err(format!("Invalid relative path: {raw}")),
        }
    }
    if clean.as_os_str().is_empty() {
        return Err("Empty relative path".into());
    }
    Ok(clean)
}

fn is_ignored_dir_name(name: &str) -> bool {
    matches!(
        name,
        ".git" | "node_modules" | "target" | ".vscode" | ".idea"
    )
}

fn is_collection_data_ext(path: &Path) -> bool {
    matches!(
        path.extension()
            .and_then(|s| s.to_str())
            .map(|s| s.to_ascii_lowercase())
            .as_deref(),
        Some("json" | "yaml" | "yml")
    )
}

fn collect_files_recursive(
    root: &Path,
    dir: &Path,
    out: &mut Vec<DiskFileEntry>,
) -> Result<(), String> {
    if !dir.exists() {
        return Ok(());
    }
    let entries = std::fs::read_dir(dir)
        .map_err(|e| format!("Failed to read directory {}: {e}", dir.display()))?;

    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read directory entry: {e}"))?;
        let path = entry.path();
        let file_name = entry.file_name().to_string_lossy().to_string();

        if path.is_symlink() {
            continue;
        }
        if path.is_dir() {
            if is_ignored_dir_name(&file_name) {
                continue;
            }
            collect_files_recursive(root, &path, out)?;
        } else if path.is_file() && is_collection_data_ext(&path) {
            let rel = path
                .strip_prefix(root)
                .map_err(|e| format!("Failed to compute relative path: {e}"))?;
            let rel_str = rel.to_string_lossy().replace('\\', "/");
            let content = std::fs::read_to_string(&path)
                .map_err(|e| format!("Failed to read file {rel_str}: {e}"))?;
            out.push(DiskFileEntry {
                relative_path: rel_str,
                content,
            });
        }
    }
    Ok(())
}

fn collect_existing_data_paths(dir: &Path, out: &mut Vec<PathBuf>) -> Result<(), String> {
    if !dir.exists() {
        return Ok(());
    }
    let entries = std::fs::read_dir(dir)
        .map_err(|e| format!("Failed to read directory {}: {e}", dir.display()))?;

    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read directory entry: {e}"))?;
        let path = entry.path();
        let file_name = entry.file_name().to_string_lossy().to_string();
        if path.is_symlink() {
            continue;
        }
        if path.is_dir() {
            if is_ignored_dir_name(&file_name) {
                continue;
            }
            collect_existing_data_paths(&path, out)?;
        } else if path.is_file() && is_collection_data_ext(&path) {
            out.push(path);
        }
    }
    Ok(())
}

fn workspace_target(root: &Path, raw: &str) -> Result<PathBuf, String> {
    let relative = sanitize_relative_path(raw)?;
    let mut full = root.to_path_buf();
    for component in relative.iter() {
        full.push(component);
        if full.is_symlink() {
            return Err(format!("Refusing to write through a symbolic link: {raw}"));
        }
    }
    Ok(full)
}

#[tauri::command]
pub fn get_workspace_config(app: AppHandle) -> Result<WorkspaceDiskConfig, String> {
    let default_dir = default_workspace_dir(&app)?;
    let default_path = default_dir.to_string_lossy().to_string();
    let cfg_path = config_file_path(&app)?;

    if cfg_path.exists()
        && let Ok(raw) = std::fs::read_to_string(&cfg_path)
        && let Ok(mut parsed) = serde_json::from_str::<WorkspaceDiskConfig>(&raw)
    {
        if parsed.path.trim().is_empty() {
            parsed.path = default_path.clone();
        }
        parsed.default_path = default_path;
        parsed.format = normalize_format(&parsed.format);
        if parsed.enabled {
            let _ = std::fs::create_dir_all(&parsed.path);
        }
        return Ok(parsed);
    }

    let initial = WorkspaceDiskConfig {
        enabled: true,
        path: default_path.clone(),
        format: "json".to_string(),
        default_path,
    };
    if let Some(parent) = cfg_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::create_dir_all(&initial.path);
    if let Ok(serialized) = serde_json::to_string_pretty(&initial) {
        let _ = std::fs::write(&cfg_path, serialized);
    }
    Ok(initial)
}

#[tauri::command]
pub fn set_workspace_config(
    app: AppHandle,
    enabled: bool,
    path: String,
    format: String,
) -> Result<WorkspaceDiskConfig, String> {
    let default_dir = default_workspace_dir(&app)?;
    let default_path = default_dir.to_string_lossy().to_string();
    let trimmed_path = path.trim();
    let effective_path = if trimmed_path.is_empty() {
        default_path.clone()
    } else {
        trimmed_path.to_string()
    };

    if enabled {
        std::fs::create_dir_all(&effective_path)
            .map_err(|e| format!("Failed to open or create directory \"{effective_path}\": {e}"))?;
    }

    let next = WorkspaceDiskConfig {
        enabled,
        path: effective_path,
        format: normalize_format(&format),
        default_path,
    };

    let cfg_path = config_file_path(&app)?;
    if let Some(parent) = cfg_path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create config directory: {e}"))?;
    }
    let serialized = serde_json::to_string_pretty(&next)
        .map_err(|e| format!("Failed to serialize storage settings: {e}"))?;
    std::fs::write(&cfg_path, serialized)
        .map_err(|e| format!("Failed to save storage settings: {e}"))?;

    Ok(next)
}

#[tauri::command]
pub async fn pick_workspace_folder(initial_path: Option<String>) -> Result<Option<String>, String> {
    let mut dialog = rfd::AsyncFileDialog::new().set_title("Select Collections Folder");
    if let Some(dir) = initial_path {
        let p = PathBuf::from(dir);
        if p.exists() && p.is_dir() {
            dialog = dialog.set_directory(p);
        }
    }
    let picked = dialog.pick_folder().await;
    Ok(picked.map(|handle| handle.path().to_string_lossy().to_string()))
}

#[tauri::command]
pub fn open_folder_in_explorer(app: AppHandle, path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Folder path is empty".into());
    }
    std::fs::create_dir_all(trimmed)
        .map_err(|e| format!("Failed to open folder \"{trimmed}\": {e}"))?;
    app.opener()
        .open_path(trimmed, None::<&str>)
        .map_err(|e| format!("Failed to open folder in file manager: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn read_workspace_files(path: String) -> Result<Vec<DiskFileEntry>, String> {
    let root = PathBuf::from(path.trim());
    if !root.exists() {
        return Ok(Vec::new());
    }
    if !root.is_dir() {
        return Err(format!("Path is not a directory: {path}"));
    }
    let mut files = Vec::new();
    collect_files_recursive(&root, &root, &mut files)?;
    files.sort_by(|a, b| a.relative_path.cmp(&b.relative_path));
    Ok(files)
}

#[tauri::command]
pub fn write_workspace_files(
    watcher: State<'_, WorkspaceWatcherState>,
    path: String,
    files: Vec<DiskFileEntry>,
) -> Result<(), String> {
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    watcher
        .last_internal_write_ms
        .store(now_ms, Ordering::Relaxed);
    let root = PathBuf::from(path.trim());
    std::fs::create_dir_all(&root)
        .map_err(|e| format!("Failed to create directory \"{path}\": {e}"))?;

    let mut existing = Vec::new();
    collect_existing_data_paths(&root, &mut existing)?;

    let mut target_paths = HashSet::new();
    for entry in files {
        let full = workspace_target(&root, &entry.relative_path)?;
        if let Some(parent) = full.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create subdirectory: {e}"))?;
        }
        let needs_write = match std::fs::read_to_string(&full) {
            Ok(current) => current != entry.content,
            Err(_) => true,
        };
        if needs_write {
            std::fs::write(&full, entry.content.as_bytes())
                .map_err(|e| format!("Failed to write file {}: {e}", entry.relative_path))?;
        }
        target_paths.insert(full);
    }

    for stale in existing {
        if !target_paths.contains(&stale) {
            std::fs::remove_file(&stale)
                .map_err(|e| format!("Failed to remove {}: {e}", stale.display()))?;
            // Only remove directories emptied by deleting workspace files.
            for parent in stale.ancestors().skip(1) {
                if parent == root || std::fs::remove_dir(parent).is_err() {
                    break;
                }
            }
        }
    }

    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PickedFileInfo {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub mime_type: String,
}

fn guess_mime_from_extension(ext: &str) -> &'static str {
    match ext.to_ascii_lowercase().as_str() {
        "json" => "application/json",
        "txt" | "log" | "md" => "text/plain",
        "csv" => "text/csv",
        "html" | "htm" => "text/html",
        "xml" => "application/xml",
        "yaml" | "yml" => "application/yaml",
        "pdf" => "application/pdf",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "zip" => "application/zip",
        "mp3" => "audio/mpeg",
        "mp4" => "video/mp4",
        _ => "application/octet-stream",
    }
}

#[tauri::command]
pub async fn pick_upload_file() -> Result<Option<PickedFileInfo>, String> {
    let picked = rfd::AsyncFileDialog::new()
        .set_title("Select File to Send")
        .pick_file()
        .await;

    let Some(handle) = picked else {
        return Ok(None);
    };
    let path = handle.path().to_path_buf();
    let meta = tokio::fs::metadata(&path)
        .await
        .map_err(|e| format!("Failed to read file metadata: {e}"))?;
    let name = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".to_string());
    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");

    Ok(Some(PickedFileInfo {
        path: path.to_string_lossy().to_string(),
        name,
        size: meta.len(),
        mime_type: guess_mime_from_extension(ext).to_string(),
    }))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedTextFile {
    pub name: String,
    pub content: String,
}

#[tauri::command]
pub async fn pick_and_read_text_file() -> Result<Option<OpenedTextFile>, String> {
    let picked = rfd::AsyncFileDialog::new()
        .set_title("Import Collection or Specification")
        .add_filter(
            "Collections & Schemas",
            &["json", "yaml", "yml", "txt", "sh", "curl"],
        )
        .pick_file()
        .await;

    let Some(handle) = picked else {
        return Ok(None);
    };
    let path = handle.path().to_path_buf();
    let content = tokio::fs::read_to_string(&path)
        .await
        .map_err(|e| format!("Failed to read file: {e}"))?;
    let name = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "import.json".to_string());

    Ok(Some(OpenedTextFile { name, content }))
}

#[tauri::command]
pub async fn save_export_file(default_name: String, content: String) -> Result<bool, String> {
    let picked = rfd::AsyncFileDialog::new()
        .set_title("Save Export")
        .set_file_name(&default_name)
        .save_file()
        .await;

    let Some(handle) = picked else {
        return Ok(false);
    };
    tokio::fs::write(handle.path(), content.as_bytes())
        .await
        .map_err(|e| format!("Failed to save file: {e}"))?;
    Ok(true)
}

#[tauri::command]
pub async fn save_binary_file(default_name: String, base64_data: String) -> Result<bool, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64_data.trim())
        .map_err(|e| format!("Invalid binary payload: {e}"))?;
    let picked = rfd::AsyncFileDialog::new()
        .set_title("Save Response")
        .set_file_name(&default_name)
        .save_file()
        .await;

    let Some(handle) = picked else {
        return Ok(false);
    };
    tokio::fs::write(handle.path(), &bytes)
        .await
        .map_err(|e| format!("Failed to save file: {e}"))?;
    Ok(true)
}

#[derive(Default)]
pub struct WorkspaceWatcherState {
    cancel_tx: Arc<Mutex<Option<oneshot::Sender<()>>>>,
    last_internal_write_ms: Arc<AtomicU64>,
}

fn snapshot_dir_mtimes(root: &Path, dir: &Path, out: &mut HashMap<String, (u64, u64)>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let file_name = entry.file_name().to_string_lossy().to_string();
        if path.is_symlink() {
            continue;
        }
        if path.is_dir() {
            if is_ignored_dir_name(&file_name) {
                continue;
            }
            snapshot_dir_mtimes(root, &path, out);
        } else if path.is_file()
            && is_collection_data_ext(&path)
            && let (Ok(rel), Ok(meta)) = (path.strip_prefix(root), std::fs::metadata(&path))
        {
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            out.insert(
                rel.to_string_lossy().replace('\\', "/"),
                (mtime, meta.len()),
            );
        }
    }
}

#[tauri::command]
pub async fn start_workspace_watcher(
    app: AppHandle,
    state: State<'_, WorkspaceWatcherState>,
    path: String,
) -> Result<(), String> {
    if let Some(prev) = state.cancel_tx.lock().await.take() {
        let _ = prev.send(());
    }
    let root = PathBuf::from(path.trim());
    if path.trim().is_empty() || !root.exists() {
        return Ok(());
    }

    let (tx, mut rx) = oneshot::channel::<()>();
    *state.cancel_tx.lock().await = Some(tx);
    let last_internal = state.last_internal_write_ms.clone();

    tauri::async_runtime::spawn(async move {
        let mut prev_snap = HashMap::new();
        snapshot_dir_mtimes(&root, &root, &mut prev_snap);
        let mut ticker = tokio::time::interval(Duration::from_secs(2));
        ticker.tick().await;

        loop {
            tokio::select! {
                _ = &mut rx => break,
                _ = ticker.tick() => {
                    let mut next_snap = HashMap::new();
                    snapshot_dir_mtimes(&root, &root, &mut next_snap);
                    if next_snap != prev_snap {
                        prev_snap = next_snap;
                        let now_ms = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .map(|d| d.as_millis() as u64)
                            .unwrap_or(0);
                        let last_write = last_internal.load(Ordering::Relaxed);
                        if now_ms.saturating_sub(last_write) > 1500 {
                            let _ = app.emit("bat://workspace-changed", path.clone());
                        }
                    }
                }
            }
        }
    });

    Ok(())
}

#[tauri::command]
pub async fn stop_workspace_watcher(state: State<'_, WorkspaceWatcherState>) -> Result<(), String> {
    if let Some(prev) = state.cancel_tx.lock().await.take() {
        let _ = prev.send(());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn workspace_files_stay_under_the_selected_directory() {
        let root = Path::new("workspace");
        assert!(workspace_target(root, "../other.json").is_err());
        assert!(workspace_target(root, "/other.json").is_err());
        assert!(workspace_target(root, "sub\\..\\other.json").is_err());
        assert_eq!(
            workspace_target(root, "sub/query.yaml").unwrap(),
            root.join("sub/query.yaml")
        );
    }

    #[cfg(unix)]
    #[test]
    fn workspace_does_not_follow_symlinks() {
        let root = std::env::temp_dir().join(format!("bat-workspace-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let link = root.join("loop");
        std::os::unix::fs::symlink(&root, &link).unwrap();
        let result = workspace_target(&root, "loop/test.json");
        let files = read_workspace_files(root.to_string_lossy().to_string());
        std::fs::remove_file(link).unwrap();
        std::fs::remove_dir(root).unwrap();
        assert!(result.is_err());
        assert!(files.unwrap().is_empty());
    }
}
