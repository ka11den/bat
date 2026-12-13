use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tauri::State;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::{Mutex, Notify};

#[derive(Default)]
pub struct OAuthManager {
    inner: Arc<Mutex<Option<ActiveListener>>>,
}

struct ActiveListener {
    listener: Arc<TcpListener>,
    cancel: Arc<Notify>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OAuthCallbackResult {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
    pub error_description: Option<String>,
    pub callback_url: String,
}

#[tauri::command]
pub async fn oauth_prepare_listener(
    state: State<'_, OAuthManager>,
    preferred_port: Option<u16>,
) -> Result<u16, String> {
    let port = preferred_port.unwrap_or(0);
    let addr = format!("127.0.0.1:{port}");
    let listener = match TcpListener::bind(&addr).await {
        Ok(l) => l,
        Err(_) if port != 0 => TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(|e| format!("Failed to bind local callback port: {e}"))?,
        Err(e) => return Err(format!("Failed to bind local callback port: {e}")),
    };

    let bound_port = listener
        .local_addr()
        .map_err(|e| format!("Failed to read bound port: {e}"))?
        .port();

    let mut guard = state.inner.lock().await;
    if let Some(prev) = guard.take() {
        prev.cancel.notify_waiters();
    }
    *guard = Some(ActiveListener {
        listener: Arc::new(listener),
        cancel: Arc::new(Notify::new()),
    });

    Ok(bound_port)
}

#[tauri::command]
pub async fn oauth_cancel_listener(state: State<'_, OAuthManager>) -> Result<(), String> {
    let mut guard = state.inner.lock().await;
    if let Some(prev) = guard.take() {
        prev.cancel.notify_waiters();
    }
    Ok(())
}

#[tauri::command]
pub async fn oauth_wait_for_callback(
    state: State<'_, OAuthManager>,
    expected_state: Option<String>,
    timeout_secs: Option<u64>,
) -> Result<OAuthCallbackResult, String> {
    let active = {
        let guard = state.inner.lock().await;
        guard
            .as_ref()
            .map(|a| (a.listener.clone(), a.cancel.clone()))
            .ok_or_else(|| "OAuth callback listener is not initialized".to_string())?
    };

    let (listener, cancel) = active;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Listener port error: {e}"))?
        .port();
    let timeout = Duration::from_secs(timeout_secs.unwrap_or(180).clamp(15, 600));

    let wait_future = async move {
        loop {
            let (mut stream, _) = listener
                .accept()
                .await
                .map_err(|e| format!("Incoming callback connection error: {e}"))?;

            let mut buf = vec![0u8; 8192];
            let read_len = stream.read(&mut buf).await.unwrap_or(0);
            let req_text = String::from_utf8_lossy(&buf[..read_len]);
            let first_line = req_text.lines().next().unwrap_or("");
            let raw_target = first_line.split_whitespace().nth(1).unwrap_or("/");

            if raw_target.starts_with("/favicon.ico") {
                let _ = stream
                    .write_all(
                        b"HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n",
                    )
                    .await;
                continue;
            }

            let full_url = format!("http://127.0.0.1:{port}{raw_target}");
            let parsed =
                reqwest::Url::parse(&full_url).map_err(|e| format!("Invalid callback URL: {e}"))?;

            let mut code = None;
            let mut returned_state = None;
            let mut error = None;
            let mut error_description = None;

            for (k, v) in parsed.query_pairs() {
                match k.as_ref() {
                    "code" => code = Some(v.into_owned()),
                    "state" => returned_state = Some(v.into_owned()),
                    "error" => error = Some(v.into_owned()),
                    "error_description" => error_description = Some(v.into_owned()),
                    _ => {}
                }
            }

            let state_mismatch = expected_state
                .as_ref()
                .map(|exp| returned_state.as_deref() != Some(exp.as_str()))
                .unwrap_or(false);

            let (status_line, title, subtitle) = if let Some(ref err) = error {
                (
                    "HTTP/1.1 400 Bad Request",
                    "OAuth 2.0 Authorization Error",
                    error_description.as_deref().unwrap_or(err.as_str()),
                )
            } else if state_mismatch {
                (
                    "HTTP/1.1 400 Bad Request",
                    "State Validation Error",
                    "The returned state parameter does not match the expected value.",
                )
            } else {
                (
                    "HTTP/1.1 200 OK",
                    "Authorization Complete",
                    "You can close this tab and return to bat.",
                )
            };

            let html = format!(
                "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>bat OAuth 2.0</title><style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e0e0e;color:#f5f5f5;font-family:system-ui,-apple-system,sans-serif}}.card{{padding:28px 34px;border:1px solid #262626;border-radius:12px;background:#161616;text-align:center;max-width:420px}}h1{{margin:0 0 8px;font-size:18px}}p{{margin:0;font-size:14px;color:#a3a3a3}}</style></head><body><div class=\"card\"><h1>{title}</h1><p>{subtitle}</p></div><script>setTimeout(()=>{{window.close()}},1200)</script></body></html>"
            );
            let response = format!(
                "{status_line}\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{html}",
                html.len()
            );
            let _ = stream.write_all(response.as_bytes()).await;
            let _ = stream.shutdown().await;

            if state_mismatch {
                return Err("OAuth 2.0 security error: state parameter mismatch".into());
            }

            return Ok(OAuthCallbackResult {
                code,
                state: returned_state,
                error,
                error_description,
                callback_url: full_url,
            });
        }
    };

    let result = tokio::select! {
        res = wait_future => res,
        _ = cancel.notified() => Err("OAuth 2.0 authorization cancelled".into()),
        _ = tokio::time::sleep(timeout) => Err("Timed out waiting for OAuth 2.0 provider callback".into()),
    };

    let mut guard = state.inner.lock().await;
    *guard = None;
    result
}
