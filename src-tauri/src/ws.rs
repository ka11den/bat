use std::collections::HashMap;
use std::sync::Arc;

use base64::Engine;
use futures_util::{SinkExt, StreamExt};
use http::{HeaderName, HeaderValue};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::{Mutex, mpsc};
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;

use crate::KeyValueHeader;

pub enum WsOutgoing {
    Text(String),
    Binary(Vec<u8>),
    Ping(Vec<u8>),
    Close,
}

#[derive(Default)]
pub struct WsManager {
    connections: Arc<Mutex<HashMap<String, mpsc::UnboundedSender<WsOutgoing>>>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WsEvent {
    pub conn_id: String,
    pub kind: String,
    pub data: Option<String>,
    pub is_binary: Option<bool>,
    pub error: Option<String>,
}

fn emit_ws(app: &AppHandle, event: WsEvent) {
    let _ = app.emit("bat://ws-event", event);
}

#[tauri::command]
pub async fn ws_connect(
    app: AppHandle,
    state: State<'_, WsManager>,
    conn_id: String,
    url: String,
    headers: Vec<KeyValueHeader>,
) -> Result<(), String> {
    let mut request = url
        .as_str()
        .into_client_request()
        .map_err(|e| format!("Invalid WebSocket URL: {e}"))?;

    {
        let req_headers = request.headers_mut();
        for item in &headers {
            let key = item.key.trim();
            if key.is_empty() {
                continue;
            }
            let name = HeaderName::from_bytes(key.as_bytes())
                .map_err(|e| format!("Invalid header name \"{key}\": {e}"))?;
            let value = HeaderValue::from_str(&item.value)
                .map_err(|e| format!("Invalid header value \"{key}\": {e}"))?;
            req_headers.append(name, value);
        }
    }

    let (tx, mut rx) = mpsc::unbounded_channel::<WsOutgoing>();
    {
        let mut guard = state.connections.lock().await;
        if let Some(prev) = guard.remove(&conn_id) {
            let _ = prev.send(WsOutgoing::Close);
        }
        guard.insert(conn_id.clone(), tx);
    }

    let connections = state.connections.clone();
    tauri::async_runtime::spawn(async move {
        let (ws_stream, _) = match connect_async(request).await {
            Ok(res) => res,
            Err(err) => {
                emit_ws(
                    &app,
                    WsEvent {
                        conn_id: conn_id.clone(),
                        kind: "error".into(),
                        data: None,
                        is_binary: None,
                        error: Some(format!("Failed to connect to WebSocket: {err}")),
                    },
                );
                connections.lock().await.remove(&conn_id);
                emit_ws(
                    &app,
                    WsEvent {
                        conn_id,
                        kind: "close".into(),
                        data: None,
                        is_binary: None,
                        error: None,
                    },
                );
                return;
            }
        };

        emit_ws(
            &app,
            WsEvent {
                conn_id: conn_id.clone(),
                kind: "open".into(),
                data: None,
                is_binary: None,
                error: None,
            },
        );

        let (mut write, mut read) = ws_stream.split();

        loop {
            tokio::select! {
                out = rx.recv() => {
                    match out {
                        Some(WsOutgoing::Text(msg)) => {
                            if let Err(err) = write.send(Message::Text(msg.into())).await {
                                emit_ws(
                                    &app,
                                    WsEvent {
                                        conn_id: conn_id.clone(),
                                        kind: "error".into(),
                                        data: None,
                                        is_binary: None,
                                        error: Some(format!("Failed to send message: {err}")),
                                    },
                                );
                                break;
                            }
                        }
                        Some(WsOutgoing::Binary(bytes)) => {
                            if let Err(err) = write.send(Message::Binary(bytes.into())).await {
                                emit_ws(
                                    &app,
                                    WsEvent {
                                        conn_id: conn_id.clone(),
                                        kind: "error".into(),
                                        data: None,
                                        is_binary: None,
                                        error: Some(format!("Failed to send binary message: {err}")),
                                    },
                                );
                                break;
                            }
                        }
                        Some(WsOutgoing::Ping(bytes)) => {
                            if let Err(err) = write.send(Message::Ping(bytes.into())).await {
                                emit_ws(
                                    &app,
                                    WsEvent {
                                        conn_id: conn_id.clone(),
                                        kind: "error".into(),
                                        data: None,
                                        is_binary: None,
                                        error: Some(format!("Failed to send ping: {err}")),
                                    },
                                );
                                break;
                            }
                        }
                        Some(WsOutgoing::Close) | None => {
                            let _ = write.send(Message::Close(None)).await;
                            break;
                        }
                    }
                }
                incoming = read.next() => {
                    match incoming {
                        Some(Ok(Message::Text(text))) => {
                            emit_ws(
                                &app,
                                WsEvent {
                                    conn_id: conn_id.clone(),
                                    kind: "message".into(),
                                    data: Some(text.to_string()),
                                    is_binary: Some(false),
                                    error: None,
                                },
                            );
                        }
                        Some(Ok(Message::Binary(bytes))) => {
                            let text = String::from_utf8_lossy(&bytes).to_string();
                            emit_ws(
                                &app,
                                WsEvent {
                                    conn_id: conn_id.clone(),
                                    kind: "message".into(),
                                    data: Some(text),
                                    is_binary: Some(true),
                                    error: None,
                                },
                            );
                        }
                        Some(Ok(Message::Close(frame))) => {
                            let reason = frame
                                .map(|f| format!("Code {} {}", f.code, f.reason))
                                .filter(|s| !s.trim().is_empty());
                            if let Some(reason_text) = reason {
                                emit_ws(
                                    &app,
                                    WsEvent {
                                        conn_id: conn_id.clone(),
                                        kind: "system".into(),
                                        data: Some(reason_text),
                                        is_binary: None,
                                        error: None,
                                    },
                                );
                            }
                            break;
                        }
                        Some(Ok(Message::Ping(payload))) => {
                            let _ = write.send(Message::Pong(payload)).await;
                        }
                        Some(Ok(Message::Pong(payload))) => {
                            let info = if payload.is_empty() {
                                "Pong received".to_string()
                            } else {
                                format!("Pong received: {}", String::from_utf8_lossy(&payload))
                            };
                            emit_ws(
                                &app,
                                WsEvent {
                                    conn_id: conn_id.clone(),
                                    kind: "system".into(),
                                    data: Some(info),
                                    is_binary: None,
                                    error: None,
                                },
                            );
                        }
                        Some(Ok(_)) => {}
                        Some(Err(err)) => {
                            emit_ws(
                                &app,
                                WsEvent {
                                    conn_id: conn_id.clone(),
                                    kind: "error".into(),
                                    data: None,
                                    is_binary: None,
                                    error: Some(format!("WebSocket error: {err}")),
                                },
                            );
                            break;
                        }
                        None => break,
                    }
                }
            }
        }

        connections.lock().await.remove(&conn_id);
        emit_ws(
            &app,
            WsEvent {
                conn_id,
                kind: "close".into(),
                data: None,
                is_binary: None,
                error: None,
            },
        );
    });

    Ok(())
}

#[tauri::command]
pub async fn ws_send(
    state: State<'_, WsManager>,
    conn_id: String,
    data: String,
) -> Result<(), String> {
    let guard = state.connections.lock().await;
    let tx = guard
        .get(&conn_id)
        .ok_or_else(|| "WebSocket is not connected".to_string())?;
    tx.send(WsOutgoing::Text(data))
        .map_err(|_| "WebSocket connection closed".to_string())
}

#[tauri::command]
pub async fn ws_send_frame(
    state: State<'_, WsManager>,
    conn_id: String,
    frame_type: String,
    data: String,
) -> Result<(), String> {
    let outgoing = match frame_type.as_str() {
        "ping" => WsOutgoing::Ping(data.into_bytes()),
        "binary_base64" => {
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(data.trim())
                .map_err(|e| format!("Invalid base64 payload: {e}"))?;
            WsOutgoing::Binary(bytes)
        }
        "binary_text" => WsOutgoing::Binary(data.into_bytes()),
        _ => WsOutgoing::Text(data),
    };
    let guard = state.connections.lock().await;
    let tx = guard
        .get(&conn_id)
        .ok_or_else(|| "WebSocket is not connected".to_string())?;
    tx.send(outgoing)
        .map_err(|_| "WebSocket connection closed".to_string())
}

#[tauri::command]
pub async fn ws_disconnect(state: State<'_, WsManager>, conn_id: String) -> Result<(), String> {
    if let Some(tx) = state.connections.lock().await.remove(&conn_id) {
        let _ = tx.send(WsOutgoing::Close);
    }
    Ok(())
}
