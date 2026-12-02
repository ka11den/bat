mod grpc;
mod oauth;
mod sse;
mod storage;
mod ws;

use std::time::{Duration, Instant};

use base64::Engine;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use reqwest::{Method, multipart};
use serde::{Deserialize, Serialize};
use tauri::Manager;
use tauri_plugin_opener::OpenerExt;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyValueHeader {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FormDataFieldPayload {
    pub key: String,
    pub value: String,
    pub field_type: Option<String>,
    pub file_path: Option<String>,
    pub file_name: Option<String>,
    pub file_mime_type: Option<String>,
    pub file_data_base64: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum HttpRequestBodyPayload {
    None,
    Raw { content: String },
    FormData { fields: Vec<FormDataFieldPayload> },
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequestPayload {
    pub method: String,
    pub url: String,
    pub headers: Vec<KeyValueHeader>,
    pub body: HttpRequestBodyPayload,
    pub timeout_ms: Option<u64>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponseHeader {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponsePayload {
    pub status: u16,
    pub status_text: String,
    pub headers: Vec<HttpResponseHeader>,
    pub body: String,
    pub content_type: String,
    pub duration_ms: u64,
    pub size_bytes: usize,
    pub url: String,
}

#[tauri::command]
async fn send_http_request(payload: HttpRequestPayload) -> Result<HttpResponsePayload, String> {
    let method = Method::from_bytes(payload.method.trim().to_uppercase().as_bytes())
        .map_err(|e| format!("Invalid HTTP method: {e}"))?;

    let timeout = Duration::from_millis(payload.timeout_ms.unwrap_or(30_000));
    let client = reqwest::Client::builder()
        .timeout(timeout)
        .redirect(reqwest::redirect::Policy::limited(10))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let mut header_map = HeaderMap::new();
    for item in &payload.headers {
        let key = item.key.trim();
        if key.is_empty() {
            continue;
        }
        let name = HeaderName::from_bytes(key.as_bytes())
            .map_err(|e| format!("Invalid header name \"{key}\": {e}"))?;
        let value = HeaderValue::from_str(&item.value)
            .map_err(|e| format!("Invalid header value \"{key}\": {e}"))?;
        header_map.append(name, value);
    }

    let mut builder = client.request(method, &payload.url).headers(header_map);

    match payload.body {
        HttpRequestBodyPayload::None => {}
        HttpRequestBodyPayload::Raw { content } => {
            builder = builder.body(content);
        }
        HttpRequestBodyPayload::FormData { fields } => {
            let mut form = multipart::Form::new();
            for field in fields {
                let key = field.key.trim().to_string();
                if key.is_empty() {
                    continue;
                }
                if field.field_type.as_deref() == Some("file") {
                    let bytes = if let Some(path) = field
                        .file_path
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                    {
                        tokio::fs::read(path).await.map_err(|e| {
                            format!("Failed to read file \"{path}\" for field \"{key}\": {e}")
                        })?
                    } else if let Some(b64) = field
                        .file_data_base64
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                    {
                        base64::engine::general_purpose::STANDARD
                            .decode(b64)
                            .map_err(|e| format!("Invalid file payload for field \"{key}\": {e}"))?
                    } else {
                        return Err(format!("No file selected for file field \"{key}\""));
                    };

                    let file_name = field
                        .file_name
                        .as_deref()
                        .filter(|s| !s.trim().is_empty())
                        .map(str::to_string)
                        .or_else(|| {
                            field
                                .file_path
                                .as_deref()
                                .and_then(|p| std::path::Path::new(p).file_name())
                                .map(|s| s.to_string_lossy().to_string())
                        })
                        .unwrap_or_else(|| "file.bin".to_string());

                    let mut part = multipart::Part::bytes(bytes).file_name(file_name);
                    if let Some(mime) = field
                        .file_mime_type
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                    {
                        part = part
                            .mime_str(mime)
                            .map_err(|e| format!("Invalid MIME type \"{mime}\": {e}"))?;
                    }
                    form = form.part(key, part);
                } else {
                    form = form.text(key, field.value);
                }
            }
            builder = builder.multipart(form);
        }
    }

    let started = Instant::now();
    let response = builder
        .send()
        .await
        .map_err(|e| format!("Request execution failed: {e}"))?;

    let status = response.status();
    let final_url = response.url().to_string();
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let mut response_headers = Vec::new();
    for (name, value) in response.headers().iter() {
        response_headers.push(HttpResponseHeader {
            key: name.as_str().to_string(),
            value: String::from_utf8_lossy(value.as_bytes()).to_string(),
        });
    }

    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("Failed to read response body: {e}"))?;

    let duration_ms = started.elapsed().as_millis().max(1) as u64;
    let size_bytes = bytes.len();
    let body = String::from_utf8_lossy(&bytes).to_string();

    Ok(HttpResponsePayload {
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or("").to_string(),
        headers: response_headers,
        body,
        content_type,
        duration_ms,
        size_bytes,
        url: final_url,
    })
}

#[tauri::command]
fn open_external_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    app.opener()
        .open_url(url.trim(), None::<&str>)
        .map_err(|e| format!("Failed to open browser: {e}"))
}

#[tauri::command]
fn show_main_window(window: tauri::WebviewWindow) -> Result<(), String> {
    if !window.is_visible().unwrap_or(false) {
        window.show().map_err(|e| e.to_string())?;
        let _ = window.set_focus();
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if let Some(win) = app.get_webview_window("main") {
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(3000)).await;
                    if !win.is_visible().unwrap_or(true) {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                });
            }
            Ok(())
        })
        .manage(sse::SseManager::default())
        .manage(ws::WsManager::default())
        .manage(oauth::OAuthManager::default())
        .invoke_handler(tauri::generate_handler![
            send_http_request,
            open_external_url,
            show_main_window,
            sse::start_sse_stream,
            sse::stop_sse_stream,
            ws::ws_connect,
            ws::ws_send,
            ws::ws_disconnect,
            grpc::grpc_list_methods,
            grpc::grpc_invoke,
            oauth::oauth_prepare_listener,
            oauth::oauth_wait_for_callback,
            oauth::oauth_cancel_listener,
            storage::get_workspace_config,
            storage::set_workspace_config,
            storage::pick_workspace_folder,
            storage::open_folder_in_explorer,
            storage::read_workspace_files,
            storage::write_workspace_files,
            storage::pick_upload_file,
            storage::pick_and_read_text_file,
            storage::save_export_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
