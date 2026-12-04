//! Local WebSocket hub that relays messages between the tutor UI and the
//! VS Code companion extension.
//!
//! Behaviour must match apps/desktop-tutor/scripts/devBridge.ts (which has the
//! tests): localhost only, origin allow-list, `hello` handshake, one client per
//! role, and role-checked routing.

use std::{collections::HashMap, sync::Arc};

use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use tokio::{
    net::{TcpListener, TcpStream},
    sync::{mpsc, Mutex},
    time::{timeout, Duration},
};
use tokio_tungstenite::{
    accept_hdr_async,
    tungstenite::{
        handshake::server::{ErrorResponse, Request, Response},
        http::StatusCode,
        protocol::{frame::coding::CloseCode, CloseFrame},
        Message,
    },
};

pub const DEFAULT_PORT: u16 = 47821;
const PROTOCOL_VERSION: u64 = 1;
const HELLO_TIMEOUT: Duration = Duration::from_secs(3);

/// Keep in sync with ALLOWED_ORIGINS in packages/shared-protocol/src/index.ts.
const ALLOWED_ORIGINS: &[&str] = &[
    "http://localhost:1420",
    "http://127.0.0.1:1420",
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
];

/// Which role may send each relayed message type.
/// Keep in sync with ROUTES in packages/shared-protocol/src/index.ts.
fn sender_role(msg_type: &str) -> Option<&'static str> {
    match msg_type {
        "step.start" | "step.clear" | "ui.command" | "tour.start" => Some("tutor"),
        "step.progress" | "editor.context" | "terminal.error" => Some("vscode"),
        _ => None,
    }
}

type Tx = mpsc::UnboundedSender<Message>;

#[derive(Default)]
struct Hub {
    clients: HashMap<&'static str, (u64, Tx)>,
    next_id: u64,
}

type SharedHub = Arc<Mutex<Hub>>;

pub async fn run(port: u16) -> std::io::Result<()> {
    let listener = TcpListener::bind(("127.0.0.1", port)).await?;
    let hub: SharedHub = Arc::default();
    loop {
        let (stream, _) = listener.accept().await?;
        let hub = hub.clone();
        tokio::spawn(async move {
            if let Err(err) = handle_connection(stream, hub).await {
                eprintln!("[bridge] connection error: {err}");
            }
        });
    }
}

#[allow(clippy::result_large_err)]
fn check_origin(req: &Request, resp: Response) -> Result<Response, ErrorResponse> {
    match req.headers().get("origin").and_then(|v| v.to_str().ok()) {
        // Native clients (the VS Code extension) send no Origin header.
        None => Ok(resp),
        Some(origin) if ALLOWED_ORIGINS.contains(&origin) => Ok(resp),
        Some(_) => {
            let mut err = ErrorResponse::new(Some("origin not allowed".into()));
            *err.status_mut() = StatusCode::FORBIDDEN;
            Err(err)
        }
    }
}

fn envelope(msg_type: &str, payload: Value) -> Message {
    Message::Text(json!({ "v": PROTOCOL_VERSION, "type": msg_type, "payload": payload }).to_string())
}

fn parse_hello(text: &str) -> Option<&'static str> {
    let v: Value = serde_json::from_str(text).ok()?;
    if v.get("v")?.as_u64()? != PROTOCOL_VERSION || v.get("type")?.as_str()? != "hello" {
        return None;
    }
    match v.get("payload")?.get("role")?.as_str()? {
        "tutor" => Some("tutor"),
        "vscode" => Some("vscode"),
        _ => None,
    }
}

async fn broadcast_peers(hub: &SharedHub) {
    let hub = hub.lock().await;
    let msg = envelope(
        "peers",
        json!({ "tutor": hub.clients.contains_key("tutor"), "vscode": hub.clients.contains_key("vscode") }),
    );
    for (_, tx) in hub.clients.values() {
        let _ = tx.send(msg.clone());
    }
}

async fn handle_connection(
    stream: TcpStream,
    hub: SharedHub,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let ws = accept_hdr_async(stream, check_origin).await?;
    let (mut sink, mut source) = ws.split();

    let role = match timeout(HELLO_TIMEOUT, source.next()).await {
        Ok(Some(Ok(Message::Text(text)))) => parse_hello(&text),
        _ => None,
    };
    let Some(role) = role else {
        let _ = sink
            .send(Message::Close(Some(CloseFrame { code: CloseCode::Library(4001), reason: "expected hello".into() })))
            .await;
        return Ok(());
    };

    let (tx, mut rx) = mpsc::unbounded_channel::<Message>();
    let id = {
        let mut h = hub.lock().await;
        h.next_id += 1;
        let id = h.next_id;
        if let Some((_, old)) = h.clients.insert(role, (id, tx.clone())) {
            let _ = old.send(Message::Close(Some(CloseFrame {
                code: CloseCode::Library(4000),
                reason: "replaced".into(),
            })));
        }
        id
    };
    broadcast_peers(&hub).await;

    let writer = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            let closing = matches!(msg, Message::Close(_));
            if sink.send(msg).await.is_err() || closing {
                break;
            }
        }
    });

    let target = if role == "tutor" { "vscode" } else { "tutor" };
    while let Some(msg) = source.next().await {
        let text = match msg {
            Ok(Message::Text(text)) => text,
            Ok(Message::Close(_)) | Err(_) => break,
            Ok(_) => continue,
        };
        let msg_type = serde_json::from_str::<Value>(&text)
            .ok()
            .filter(|v| v.get("v").and_then(Value::as_u64) == Some(PROTOCOL_VERSION))
            .and_then(|v| v.get("type").and_then(Value::as_str).map(str::to_owned));
        match msg_type.as_deref() {
            Some(t) if sender_role(t) == Some(role) => {
                if let Some((_, peer)) = hub.lock().await.clients.get(target) {
                    let _ = peer.send(Message::Text(text));
                }
            }
            Some(t) => {
                let _ = tx.send(envelope("error", json!({ "message": format!("{role} may not send '{t}'") })));
            }
            None => {
                let _ = tx.send(envelope("error", json!({ "message": "Malformed message" })));
            }
        }
    }

    {
        let mut h = hub.lock().await;
        if matches!(h.clients.get(role), Some((cid, _)) if *cid == id) {
            h.clients.remove(role);
        }
    }
    broadcast_peers(&hub).await;
    writer.abort();
    Ok(())
}
