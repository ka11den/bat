mod grpc;
mod oauth;
mod sse;
mod storage;
mod ws;

use std::collections::HashMap;
use std::sync::{Arc, Mutex as StdMutex};
use std::time::{Duration, Instant};

use base64::Engine;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use reqwest::{Method, Proxy, multipart};
use serde::{Deserialize, Serialize};
use tauri::{Manager, State};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::{Mutex, oneshot};

#[derive(Default)]
pub struct HttpManager {
    in_flight: Arc<Mutex<HashMap<String, oneshot::Sender<()>>>>,
}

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
    Raw {
        content: String,
    },
    FormData {
        fields: Vec<FormDataFieldPayload>,
    },
    #[serde(rename_all = "camelCase")]
    BinaryFile {
        file_path: Option<String>,
        file_data_base64: Option<String>,
    },
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequestPayload {
    pub request_id: Option<String>,
    pub method: String,
    pub url: String,
    pub headers: Vec<KeyValueHeader>,
    pub body: HttpRequestBodyPayload,
    pub timeout_ms: Option<u64>,
    pub follow_redirects: Option<bool>,
    pub max_redirects: Option<usize>,
    pub allow_insecure_tls: Option<bool>,
    pub proxy_url: Option<String>,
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
    pub http_version: String,
    pub headers: Vec<HttpResponseHeader>,
    pub body: String,
    pub is_binary: bool,
    pub body_base64: Option<String>,
    pub content_type: String,
    pub duration_ms: u64,
    pub timing_ttfb_ms: u64,
    pub timing_download_ms: u64,
    pub size_bytes: usize,
    pub url: String,
    pub redirect_count: usize,
    pub redirect_urls: Vec<String>,
}

fn format_http_version(version: reqwest::Version) -> String {
    match version {
        reqwest::Version::HTTP_09 => "HTTP/0.9".to_string(),
        reqwest::Version::HTTP_10 => "HTTP/1.0".to_string(),
        reqwest::Version::HTTP_11 => "HTTP/1.1".to_string(),
        reqwest::Version::HTTP_2 => "HTTP/2".to_string(),
        reqwest::Version::HTTP_3 => "HTTP/3".to_string(),
        _ => format!("{version:?}"),
    }
}

fn is_probably_binary(content_type: &str, bytes: &[u8]) -> bool {
    let ct = content_type.to_ascii_lowercase();
    if ct.starts_with("image/")
        || ct.starts_with("audio/")
        || ct.starts_with("video/")
        || ct.starts_with("font/")
        || ct.contains("application/pdf")
        || ct.contains("application/zip")
        || ct.contains("application/gzip")
        || ct.contains("application/x-tar")
        || ct.contains("application/octet-stream")
        || ct.contains("application/protobuf")
        || ct.contains("application/vnd.")
    {
        return !ct.contains("svg") && !ct.contains("xml") && !ct.contains("json");
    }

    if bytes.is_empty() {
        return false;
    }

    if bytes.iter().take(8192).any(|&b| b == 0) {
        return true;
    }

    std::str::from_utf8(bytes).is_err()
}

pub(crate) async fn read_file_or_base64(
    file_path: Option<&str>,
    file_data_base64: Option<&str>,
    label: &str,
) -> Result<Vec<u8>, String> {
    if let Some(path) = file_path.map(str::trim).filter(|s| !s.is_empty()) {
        tokio::fs::read(path)
            .await
            .map_err(|e| format!("Failed to read file \"{path}\" for {label}: {e}"))
    } else if let Some(b64) = file_data_base64.map(str::trim).filter(|s| !s.is_empty()) {
        base64::engine::general_purpose::STANDARD
            .decode(b64)
            .map_err(|e| format!("Invalid file payload for {label}: {e}"))
    } else {
        Err(format!("No file selected for {label}"))
    }
}

pub(crate) async fn build_multipart_form(
    fields: Vec<FormDataFieldPayload>,
) -> Result<multipart::Form, String> {
    let mut form = multipart::Form::new();
    for field in fields {
        let key = field.key.trim().to_string();
        if key.is_empty() {
            continue;
        }
        if field.field_type.as_deref() == Some("file") {
            let bytes = read_file_or_base64(
                field.file_path.as_deref(),
                field.file_data_base64.as_deref(),
                &format!("field \"{key}\""),
            )
            .await?;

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
    Ok(form)
}

#[tauri::command]
async fn cancel_http_request(
    state: State<'_, HttpManager>,
    request_id: String,
) -> Result<bool, String> {
    if let Some(tx) = state.in_flight.lock().await.remove(&request_id) {
        let _ = tx.send(());
        return Ok(true);
    }
    Ok(false)
}

#[tauri::command]
async fn send_http_request(
    state: State<'_, HttpManager>,
    payload: HttpRequestPayload,
) -> Result<HttpResponsePayload, String> {
    execute_http_request(&state, payload).await
}

async fn execute_http_request(
    state: &HttpManager,
    payload: HttpRequestPayload,
) -> Result<HttpResponsePayload, String> {
    let method = Method::from_bytes(payload.method.trim().to_uppercase().as_bytes())
        .map_err(|e| format!("Invalid HTTP method: {e}"))?;

    let timeout = Duration::from_millis(payload.timeout_ms.unwrap_or(30_000).max(500));
    let follow_redirects = payload.follow_redirects.unwrap_or(true);
    let max_redirects = payload.max_redirects.unwrap_or(10).clamp(1, 30);
    let allow_insecure_tls = payload.allow_insecure_tls.unwrap_or(false);

    let redirect_urls = Arc::new(StdMutex::new(Vec::<String>::new()));
    let redirect_urls_clone = redirect_urls.clone();

    let redirect_policy = if follow_redirects {
        reqwest::redirect::Policy::custom(move |attempt| {
            if attempt.previous().len() > max_redirects {
                attempt.error("Too many redirects")
            } else {
                if let Ok(mut guard) = redirect_urls_clone.lock() {
                    guard.push(attempt.url().to_string());
                }
                attempt.follow()
            }
        })
    } else {
        reqwest::redirect::Policy::none()
    };

    let mut client_builder = reqwest::Client::builder()
        .timeout(timeout)
        .redirect(redirect_policy)
        .danger_accept_invalid_certs(allow_insecure_tls);

    if let Some(proxy_raw) = payload
        .proxy_url
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let proxy =
            Proxy::all(proxy_raw).map_err(|e| format!("Invalid proxy URL \"{proxy_raw}\": {e}"))?;
        client_builder = client_builder.proxy(proxy);
    }

    let client = client_builder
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
            let form = build_multipart_form(fields).await?;
            builder = builder.multipart(form);
        }
        HttpRequestBodyPayload::BinaryFile {
            file_path,
            file_data_base64,
        } => {
            let bytes = read_file_or_base64(
                file_path.as_deref(),
                file_data_base64.as_deref(),
                "binary body",
            )
            .await?;
            builder = builder.body(bytes);
        }
    }

    let req_id = payload.request_id.clone();
    let mut cancel_rx = if let Some(ref id) = req_id {
        let (tx, rx) = oneshot::channel::<()>();
        let mut guard = state.in_flight.lock().await;
        if let Some(prev) = guard.remove(id) {
            let _ = prev.send(());
        }
        guard.insert(id.clone(), tx);
        Some(rx)
    } else {
        None
    };

    let started = Instant::now();

    let send_future = async {
        let response = builder
            .send()
            .await
            .map_err(|e| format!("Request execution failed: {e}"))?;

        let ttfb_ms = started.elapsed().as_millis().max(1) as u64;
        let status = response.status();
        let http_version = format_http_version(response.version());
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

        let download_started = Instant::now();
        let bytes = response
            .bytes()
            .await
            .map_err(|e| format!("Failed to read response body: {e}"))?;
        let timing_download_ms = download_started.elapsed().as_millis() as u64;
        let duration_ms = started.elapsed().as_millis().max(1) as u64;
        let size_bytes = bytes.len();

        let is_binary = is_probably_binary(&content_type, &bytes);
        let (body, body_base64) = if is_binary {
            let encoded = base64::engine::general_purpose::STANDARD.encode(&bytes);
            let label = if content_type.is_empty() {
                "application/octet-stream"
            } else {
                content_type.as_str()
            };
            (
                format!("[Binary response: {size_bytes} bytes ({label})]"),
                Some(encoded),
            )
        } else {
            (String::from_utf8_lossy(&bytes).to_string(), None)
        };

        let hops = redirect_urls.lock().map(|g| g.clone()).unwrap_or_default();

        Ok::<HttpResponsePayload, String>(HttpResponsePayload {
            status: status.as_u16(),
            status_text: status.canonical_reason().unwrap_or("").to_string(),
            http_version,
            headers: response_headers,
            body,
            is_binary,
            body_base64,
            content_type,
            duration_ms,
            timing_ttfb_ms: ttfb_ms,
            timing_download_ms,
            size_bytes,
            url: final_url,
            redirect_count: hops.len(),
            redirect_urls: hops,
        })
    };

    let result = if let Some(ref mut rx) = cancel_rx {
        tokio::select! {
            _ = rx => Err("Request cancelled by user".to_string()),
            res = send_future => res,
        }
    } else {
        send_future.await
    };

    if let Some(id) = req_id {
        state.in_flight.lock().await.remove(&id);
    }

    result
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
        .manage(HttpManager::default())
        .manage(sse::SseManager::default())
        .manage(ws::WsManager::default())
        .manage(grpc::GrpcStreamManager::default())
        .manage(oauth::OAuthManager::default())
        .manage(storage::WorkspaceWatcherState::default())
        .invoke_handler(tauri::generate_handler![
            send_http_request,
            cancel_http_request,
            open_external_url,
            show_main_window,
            sse::start_sse_stream,
            sse::stop_sse_stream,
            ws::ws_connect,
            ws::ws_send,
            ws::ws_send_frame,
            ws::ws_disconnect,
            grpc::grpc_list_methods,
            grpc::grpc_invoke,
            grpc::grpc_start_stream,
            grpc::grpc_send_stream_message,
            grpc::grpc_finish_stream_input,
            grpc::grpc_cancel_stream,
            oauth::oauth_prepare_listener,
            oauth::oauth_wait_for_callback,
            oauth::oauth_cancel_listener,
            storage::get_workspace_config,
            storage::set_workspace_config,
            storage::pick_workspace_folder,
            storage::open_folder_in_explorer,
            storage::read_workspace_files,
            storage::write_workspace_files,
            storage::start_workspace_watcher,
            storage::stop_workspace_watcher,
            storage::pick_upload_file,
            storage::pick_and_read_text_file,
            storage::save_export_file,
            storage::save_binary_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    #[test]
    fn binary_detection_keeps_structured_text_readable() {
        assert!(!is_probably_binary("application/vnd.api+json", b"{}"));
        assert!(!is_probably_binary("image/svg+xml", b"<svg/>"));
        assert!(is_probably_binary("application/pdf", b"%PDF"));
        assert!(is_probably_binary("", &[0, 1, 2]));
    }

    #[tokio::test]
    async fn binary_upload_decodes_camel_case_payload() {
        let payload: HttpRequestBodyPayload =
            serde_json::from_str(r#"{"kind":"binaryFile","fileDataBase64":"AP8="}"#).unwrap();
        let HttpRequestBodyPayload::BinaryFile {
            file_path,
            file_data_base64,
        } = payload
        else {
            panic!()
        };
        assert_eq!(
            read_file_or_base64(file_path.as_deref(), file_data_base64.as_deref(), "test")
                .await
                .unwrap(),
            [0, 255]
        );
    }

    #[tokio::test]
    async fn one_redirect_is_allowed_at_limit_one_and_preserves_binary_response() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        let server = tokio::spawn(async move {
            for response in [
                &b"HTTP/1.1 302 Found\r\nConnection: close\r\nLocation: /file\r\nContent-Length: 0\r\n\r\n"[..],
                &b"HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: 2\r\n\r\n\0\xff"[..],
            ] {
                let (mut socket, _) = listener.accept().await.unwrap();
                let mut buf = [0; 1024];
                assert!(socket.read(&mut buf).await.unwrap() > 0);
                socket.write_all(response).await.unwrap();
            }
        });
        let payload = serde_json::from_value(serde_json::json!({
            "url": origin, "method": "GET", "headers": [], "body": {"kind":"none"},
            "maxRedirects": 1, "timeoutMs": 3000, "requestId": "test"
        }))
        .unwrap();
        let manager = HttpManager::default();
        let response = execute_http_request(&manager, payload).await.unwrap();
        server.await.unwrap();
        assert_eq!(response.status, 200);
        assert_eq!(response.redirect_urls, [format!("{origin}/file")]);
        assert_eq!(response.body_base64.as_deref(), Some("AP8="));
        assert!(manager.in_flight.lock().await.is_empty());
    }
}
