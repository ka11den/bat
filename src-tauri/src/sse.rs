use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use reqwest::{Method, Proxy};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::{Mutex, oneshot};

use crate::{
    HttpRequestBodyPayload, HttpRequestPayload, HttpResponseHeader, build_multipart_form,
    read_file_or_base64,
};

#[derive(Default)]
pub struct SseManager {
    streams: Arc<Mutex<HashMap<String, oneshot::Sender<()>>>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SseStreamEvent {
    pub stream_id: String,
    pub kind: String,
    pub status: Option<u16>,
    pub status_text: Option<String>,
    pub headers: Option<Vec<HttpResponseHeader>>,
    pub event_name: Option<String>,
    pub id: Option<String>,
    pub data: Option<String>,
    pub error: Option<String>,
}

fn emit_sse(app: &AppHandle, event: SseStreamEvent) {
    let _ = app.emit("bat://sse-event", event);
}

#[tauri::command]
pub async fn start_sse_stream(
    app: AppHandle,
    state: State<'_, SseManager>,
    stream_id: String,
    payload: HttpRequestPayload,
) -> Result<(), String> {
    let method =
        Method::from_bytes(payload.method.trim().to_uppercase().as_bytes()).unwrap_or(Method::GET);

    let mut client_builder = reqwest::Client::builder()
        .connect_timeout(Duration::from_millis(
            payload.timeout_ms.unwrap_or(15_000).max(500),
        ))
        .danger_accept_invalid_certs(payload.allow_insecure_tls.unwrap_or(false))
        .redirect(if payload.follow_redirects.unwrap_or(true) {
            reqwest::redirect::Policy::limited(payload.max_redirects.unwrap_or(10).clamp(1, 30))
        } else {
            reqwest::redirect::Policy::none()
        });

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
        .map_err(|e| format!("Failed to initialize SSE client: {e}"))?;

    let mut header_map = HeaderMap::new();
    let mut has_accept = false;
    for item in &payload.headers {
        let key = item.key.trim();
        if key.is_empty() {
            continue;
        }
        if key.eq_ignore_ascii_case("accept") {
            has_accept = true;
        }
        let name = HeaderName::from_bytes(key.as_bytes())
            .map_err(|e| format!("Invalid header name \"{key}\": {e}"))?;
        let value = HeaderValue::from_str(&item.value)
            .map_err(|e| format!("Invalid header value \"{key}\": {e}"))?;
        header_map.append(name, value);
    }
    if !has_accept {
        header_map.insert(
            reqwest::header::ACCEPT,
            HeaderValue::from_static("text/event-stream"),
        );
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

    let (cancel_tx, mut cancel_rx) = oneshot::channel::<()>();
    {
        let mut guard = state.streams.lock().await;
        if let Some(prev) = guard.remove(&stream_id) {
            let _ = prev.send(());
        }
        guard.insert(stream_id.clone(), cancel_tx);
    }

    let streams = state.streams.clone();
    tauri::async_runtime::spawn(async move {
        let mut response = match builder.send().await {
            Ok(res) => res,
            Err(err) => {
                emit_sse(
                    &app,
                    SseStreamEvent {
                        stream_id: stream_id.clone(),
                        kind: "error".into(),
                        status: None,
                        status_text: None,
                        headers: None,
                        event_name: None,
                        id: None,
                        data: None,
                        error: Some(format!("Failed to connect to SSE stream: {err}")),
                    },
                );
                streams.lock().await.remove(&stream_id);
                return;
            }
        };

        let status = response.status();
        let mut response_headers = Vec::new();
        for (name, value) in response.headers().iter() {
            response_headers.push(HttpResponseHeader {
                key: name.as_str().to_string(),
                value: String::from_utf8_lossy(value.as_bytes()).to_string(),
            });
        }

        if !status.is_success() {
            let err_body = response.text().await.unwrap_or_else(|_| String::new());
            emit_sse(
                &app,
                SseStreamEvent {
                    stream_id: stream_id.clone(),
                    kind: "error".into(),
                    status: Some(status.as_u16()),
                    status_text: Some(status.canonical_reason().unwrap_or("").to_string()),
                    headers: Some(response_headers),
                    event_name: None,
                    id: None,
                    data: if err_body.is_empty() {
                        None
                    } else {
                        Some(err_body)
                    },
                    error: Some(format!(
                        "Server returned status {} {}",
                        status.as_u16(),
                        status.canonical_reason().unwrap_or("")
                    )),
                },
            );
            streams.lock().await.remove(&stream_id);
            return;
        }

        emit_sse(
            &app,
            SseStreamEvent {
                stream_id: stream_id.clone(),
                kind: "open".into(),
                status: Some(status.as_u16()),
                status_text: Some(status.canonical_reason().unwrap_or("").to_string()),
                headers: Some(response_headers),
                event_name: None,
                id: None,
                data: None,
                error: None,
            },
        );

        let mut buffer = String::new();
        let mut current_event: Option<String> = None;
        let mut current_id: Option<String> = None;
        let mut current_data: Vec<String> = Vec::new();

        let flush_event = |app: &AppHandle,
                           stream_id: &str,
                           ev: &mut Option<String>,
                           id: &mut Option<String>,
                           data: &mut Vec<String>| {
            if data.is_empty() && ev.is_none() && id.is_none() {
                return;
            }
            let joined = data.join("\n");
            emit_sse(
                app,
                SseStreamEvent {
                    stream_id: stream_id.to_string(),
                    kind: "message".into(),
                    status: None,
                    status_text: None,
                    headers: None,
                    event_name: Some(ev.take().unwrap_or_else(|| "message".to_string())),
                    id: id.take(),
                    data: Some(joined),
                    error: None,
                },
            );
            data.clear();
        };

        loop {
            tokio::select! {
                _ = &mut cancel_rx => {
                    break;
                }
                chunk_res = response.chunk() => {
                    match chunk_res {
                        Ok(Some(chunk)) => {
                            let text = String::from_utf8_lossy(&chunk);
                            buffer.push_str(&text);
                            while let Some(pos) = buffer.find('\n') {
                                let mut line = buffer[..pos].to_string();
                                buffer.drain(..=pos);
                                if line.ends_with('\r') {
                                    line.pop();
                                }
                                if line.is_empty() {
                                    flush_event(&app, &stream_id, &mut current_event, &mut current_id, &mut current_data);
                                    continue;
                                }
                                if line.starts_with(':') {
                                    continue;
                                }
                                let (field, value) = if let Some((k, v)) = line.split_once(':') {
                                    (k, v.strip_prefix(' ').unwrap_or(v))
                                } else {
                                    (line.as_str(), "")
                                };
                                match field {
                                    "event" => current_event = Some(value.to_string()),
                                    "id" => current_id = Some(value.to_string()),
                                    "data" => current_data.push(value.to_string()),
                                    _ => {}
                                }
                            }
                        }
                        Ok(None) => {
                            flush_event(&app, &stream_id, &mut current_event, &mut current_id, &mut current_data);
                            break;
                        }
                        Err(err) => {
                            emit_sse(
                                &app,
                                SseStreamEvent {
                                    stream_id: stream_id.clone(),
                                    kind: "error".into(),
                                    status: None,
                                    status_text: None,
                                    headers: None,
                                    event_name: None,
                                    id: None,
                                    data: None,
                                    error: Some(format!("SSE stream read error: {err}")),
                                },
                            );
                            break;
                        }
                    }
                }
            }
        }

        streams.lock().await.remove(&stream_id);
        emit_sse(
            &app,
            SseStreamEvent {
                stream_id,
                kind: "close".into(),
                status: None,
                status_text: None,
                headers: None,
                event_name: None,
                id: None,
                data: None,
                error: None,
            },
        );
    });

    Ok(())
}

#[tauri::command]
pub async fn stop_sse_stream(
    state: State<'_, SseManager>,
    stream_id: String,
) -> Result<(), String> {
    if let Some(tx) = state.streams.lock().await.remove(&stream_id) {
        let _ = tx.send(());
    }
    Ok(())
}
