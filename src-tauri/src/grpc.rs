use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::Engine;
use bytes::{Buf, BufMut, Bytes};
use http::uri::PathAndQuery;
use prost::Message;
use prost_reflect::{DescriptorPool, DynamicMessage, FieldDescriptor, Kind, MessageDescriptor};
use prost_types::{FileDescriptorProto, FileDescriptorSet};
use protox::file::{ChainFileResolver, File, FileResolver, GoogleFileResolver};
use protox::{Compiler, Error as ProtoxError};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::{Mutex, mpsc, oneshot};
use tonic::codec::{Codec, CompressionEncoding, DecodeBuf, Decoder, EncodeBuf, Encoder};
use tonic::metadata::{BinaryMetadataKey, MetadataKey, MetadataMap, MetadataValue};
use tonic::transport::{Channel, ClientTlsConfig};
use tonic::{Request, Status};

use crate::{HttpResponseHeader, KeyValueHeader};

const REFLECTION_V1_PROTO: &str = r#"
syntax = "proto3";
package grpc.reflection.v1;

service ServerReflection {
  rpc ServerReflectionInfo(stream ServerReflectionRequest)
      returns (stream ServerReflectionResponse);
}

message ServerReflectionRequest {
  string host = 1;
  oneof message_request {
    string file_by_filename = 3;
    string file_containing_symbol = 4;
    ExtensionRequest file_containing_extension = 5;
    string all_extension_numbers_of_type = 6;
    string list_services = 7;
  }
}

message ExtensionRequest {
  string containing_type = 1;
  int32 extension_number = 2;
}

message ServerReflectionResponse {
  string valid_host = 1;
  ServerReflectionRequest original_request = 2;
  oneof message_response {
    FileDescriptorResponse file_descriptor_response = 4;
    ExtensionNumberResponse all_extension_numbers_response = 5;
    ListServiceResponse list_services_response = 6;
    ErrorResponse error_response = 7;
  }
}

message FileDescriptorResponse {
  repeated bytes file_descriptor_proto = 1;
}

message ExtensionNumberResponse {
  string base_type_name = 1;
  repeated int32 extension_number = 2;
}

message ListServiceResponse {
  repeated ServiceResponse service = 1;
}

message ServiceResponse {
  string name = 1;
}

message ErrorResponse {
  int32 error_code = 1;
  string error_message = 2;
}
"#;

#[derive(Debug, Clone, Default)]
struct RawBytesCodec;

#[derive(Debug, Clone, Default)]
struct RawBytesEncoder;

#[derive(Debug, Clone, Default)]
struct RawBytesDecoder;

impl Codec for RawBytesCodec {
    type Encode = Bytes;
    type Decode = Bytes;
    type Encoder = RawBytesEncoder;
    type Decoder = RawBytesDecoder;

    fn encoder(&mut self) -> Self::Encoder {
        RawBytesEncoder
    }

    fn decoder(&mut self) -> Self::Decoder {
        RawBytesDecoder
    }
}

impl Encoder for RawBytesEncoder {
    type Item = Bytes;
    type Error = Status;

    fn encode(&mut self, item: Self::Item, dst: &mut EncodeBuf<'_>) -> Result<(), Self::Error> {
        dst.put_slice(&item);
        Ok(())
    }
}

impl Decoder for RawBytesDecoder {
    type Item = Bytes;
    type Error = Status;

    fn decode(&mut self, src: &mut DecodeBuf<'_>) -> Result<Option<Self::Item>, Self::Error> {
        Ok(Some(src.copy_to_bytes(src.remaining())))
    }
}

struct InMemoryProtoResolver {
    name: String,
    source: String,
}

impl FileResolver for InMemoryProtoResolver {
    fn open_file(&self, name: &str) -> Result<File, ProtoxError> {
        if name == self.name {
            File::from_source(&self.name, &self.source)
        } else {
            Err(ProtoxError::file_not_found(name))
        }
    }
}

struct DiskProtoResolver {
    roots: Vec<PathBuf>,
}

impl FileResolver for DiskProtoResolver {
    fn open_file(&self, name: &str) -> Result<File, ProtoxError> {
        for root in &self.roots {
            let candidate = root.join(name);
            if candidate.is_file()
                && let Ok(content) = std::fs::read_to_string(&candidate)
            {
                return File::from_source(name, &content);
            }
        }
        Err(ProtoxError::file_not_found(name))
    }
}

fn compile_proto_source(source: &str, proto_paths: &[String]) -> Result<DescriptorPool, String> {
    let trimmed = source.trim();
    if trimmed.is_empty() {
        return Err("Specify a .proto schema or load it via Server Reflection".into());
    }

    let mut resolver = ChainFileResolver::new();
    resolver.add(InMemoryProtoResolver {
        name: "service.proto".to_string(),
        source: source.to_string(),
    });
    let roots: Vec<PathBuf> = proto_paths
        .iter()
        .map(|p| p.trim())
        .filter(|p| !p.is_empty())
        .map(PathBuf::from)
        .collect();
    if !roots.is_empty() {
        resolver.add(DiskProtoResolver { roots });
    }
    resolver.add(GoogleFileResolver::new());

    let mut compiler = Compiler::with_file_resolver(resolver);
    compiler.include_imports(true);
    compiler
        .open_file("service.proto")
        .map_err(|e| format!("Failed to compile .proto: {e}"))?;

    let fds = compiler.file_descriptor_set();
    DescriptorPool::from_file_descriptor_set(fds)
        .map_err(|e| format!("Failed to parse .proto descriptors: {e}"))
}

fn normalize_grpc_endpoint(raw_url: &str) -> Result<(String, bool), String> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return Err("Enter a gRPC server address".into());
    }
    let with_scheme = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else if trimmed.starts_with("localhost") || trimmed.starts_with("127.0.0.1") {
        format!("http://{trimmed}")
    } else {
        format!("https://{trimmed}")
    };
    let is_tls = with_scheme.starts_with("https://");
    Ok((with_scheme, is_tls))
}

async fn connect_channel(raw_url: &str, timeout_ms: u64) -> Result<Channel, String> {
    let (endpoint_url, is_tls) = normalize_grpc_endpoint(raw_url)?;
    let mut endpoint = Channel::from_shared(endpoint_url.clone())
        .map_err(|e| format!("Invalid gRPC address \"{endpoint_url}\": {e}"))?
        .connect_timeout(Duration::from_millis(timeout_ms))
        .timeout(Duration::from_millis(timeout_ms));

    if is_tls {
        endpoint = endpoint
            .tls_config(ClientTlsConfig::new().with_webpki_roots())
            .map_err(|e| format!("Failed to configure TLS for gRPC: {e}"))?;
    }

    endpoint
        .connect()
        .await
        .map_err(|e| format!("Failed to connect to gRPC server: {e}"))
}

fn apply_metadata(metadata: &mut MetadataMap, headers: &[KeyValueHeader]) -> Result<(), String> {
    for item in headers {
        let key = item.key.trim().to_lowercase();
        if key.is_empty() {
            continue;
        }
        if key == "content-type" || key == "te" {
            continue;
        }
        if key.ends_with("-bin") {
            let meta_key = BinaryMetadataKey::from_bytes(key.as_bytes())
                .map_err(|e| format!("Invalid gRPC binary metadata key \"{key}\": {e}"))?;
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(item.value.trim())
                .map_err(|e| format!("Invalid base64 value for metadata \"{key}\": {e}"))?;
            let meta_val = MetadataValue::from_bytes(&bytes);
            metadata.append_bin(meta_key, meta_val);
            continue;
        }
        let meta_key = MetadataKey::from_bytes(key.as_bytes())
            .map_err(|e| format!("Invalid gRPC metadata key \"{key}\": {e}"))?;
        let meta_val = MetadataValue::try_from(item.value.as_str())
            .map_err(|e| format!("Invalid gRPC metadata value \"{key}\": {e}"))?;
        metadata.append(meta_key, meta_val);
    }
    Ok(())
}

fn metadata_to_headers(metadata: &MetadataMap) -> Vec<HttpResponseHeader> {
    let mut out = Vec::new();
    for kv in metadata.iter() {
        match kv {
            tonic::metadata::KeyAndValueRef::Ascii(k, v) => {
                if let Ok(val_str) = v.to_str() {
                    out.push(HttpResponseHeader {
                        key: k.as_str().to_string(),
                        value: val_str.to_string(),
                    });
                }
            }
            tonic::metadata::KeyAndValueRef::Binary(k, v) => {
                out.push(HttpResponseHeader {
                    key: k.as_str().to_string(),
                    value: format!("<binary {} bytes>", v.as_encoded_bytes().len()),
                });
            }
        }
    }
    out
}

fn reflection_pool() -> Result<DescriptorPool, String> {
    compile_proto_source(REFLECTION_V1_PROTO, &[])
}

async fn run_reflection_stream(
    channel: Channel,
    path_str: &str,
    req_desc: MessageDescriptor,
    resp_desc: MessageDescriptor,
    requests_json: Vec<serde_json::Value>,
    headers: &[KeyValueHeader],
) -> Result<Vec<DynamicMessage>, Status> {
    let mut encoded_requests = Vec::with_capacity(requests_json.len());
    for json_val in requests_json {
        let msg = DynamicMessage::deserialize(req_desc.clone(), json_val)
            .map_err(|e| Status::internal(format!("Reflection serialize error: {e}")))?;
        encoded_requests.push(Bytes::from(msg.encode_to_vec()));
    }

    let mut tonic_req = Request::new(futures_util::stream::iter(encoded_requests));
    let _ = apply_metadata(tonic_req.metadata_mut(), headers);

    let mut grpc = tonic::client::Grpc::new(channel);
    grpc.ready()
        .await
        .map_err(|e| Status::unavailable(format!("gRPC channel not ready: {e}")))?;

    let path: PathAndQuery = path_str
        .parse()
        .map_err(|e| Status::invalid_argument(format!("Invalid path: {e}")))?;

    let response = grpc.streaming(tonic_req, path, RawBytesCodec).await?;

    let mut stream = response.into_inner();
    let mut messages = Vec::new();
    while let Some(bytes) = stream.message().await? {
        let msg = DynamicMessage::decode(resp_desc.clone(), bytes)
            .map_err(|e| Status::internal(format!("Reflection decode error: {e}")))?;
        messages.push(msg);
    }
    Ok(messages)
}

async fn fetch_descriptor_pool_via_reflection(
    channel: Channel,
    headers: &[KeyValueHeader],
) -> Result<DescriptorPool, String> {
    let refl_pool = reflection_pool()?;
    let req_desc = refl_pool
        .get_message_by_name("grpc.reflection.v1.ServerReflectionRequest")
        .ok_or("Missing reflection request descriptor")?;
    let resp_desc = refl_pool
        .get_message_by_name("grpc.reflection.v1.ServerReflectionResponse")
        .ok_or("Missing reflection response descriptor")?;

    let paths = [
        "/grpc.reflection.v1.ServerReflection/ServerReflectionInfo",
        "/grpc.reflection.v1alpha.ServerReflection/ServerReflectionInfo",
    ];

    let mut working_path: Option<&str> = None;
    let mut service_names = Vec::new();
    let mut last_err: Option<String> = None;

    for path in paths {
        let res = run_reflection_stream(
            channel.clone(),
            path,
            req_desc.clone(),
            resp_desc.clone(),
            vec![serde_json::json!({ "listServices": "" })],
            headers,
        )
        .await;

        match res {
            Ok(msgs) => {
                for msg in msgs {
                    let val = serde_json::to_value(&msg).unwrap_or_default();
                    if let Some(services) = val
                        .get("listServicesResponse")
                        .and_then(|r| r.get("service"))
                        .and_then(|s| s.as_array())
                    {
                        for svc in services {
                            if let Some(name) = svc.get("name").and_then(|n| n.as_str())
                                && !name.starts_with("grpc.reflection.")
                            {
                                service_names.push(name.to_string());
                            }
                        }
                    }
                }
                working_path = Some(path);
                break;
            }
            Err(status) => {
                last_err = Some(format!("{}: {}", status.code(), status.message()));
                if status.code() != tonic::Code::Unimplemented {
                    break;
                }
            }
        }
    }

    let path = working_path.ok_or_else(|| {
        format!(
            "Server does not support gRPC Reflection ({})",
            last_err.unwrap_or_else(|| "unknown error".into())
        )
    })?;

    if service_names.is_empty() {
        return Err("Server Reflection returned no services".into());
    }

    let sym_requests: Vec<serde_json::Value> = service_names
        .into_iter()
        .map(|name| serde_json::json!({ "fileContainingSymbol": name }))
        .collect();

    let desc_msgs =
        run_reflection_stream(channel, path, req_desc, resp_desc, sym_requests, headers)
            .await
            .map_err(|s| format!("Failed to fetch .proto via Reflection: {}", s.message()))?;

    let mut files_by_name: HashMap<String, FileDescriptorProto> = HashMap::new();
    for msg in desc_msgs {
        let json_val = serde_json::to_value(&msg).unwrap_or_default();
        if let Some(arr) = json_val
            .get("fileDescriptorResponse")
            .and_then(|r| r.get("fileDescriptorProto"))
            .and_then(|f| f.as_array())
        {
            for item in arr {
                if let Some(b64) = item.as_str()
                    && let Some(bytes) = decode_base64_lenient(b64)
                    && let Ok(fdp) = FileDescriptorProto::decode(bytes.as_slice())
                {
                    let fname = fdp.name().to_string();
                    files_by_name.entry(fname).or_insert(fdp);
                }
            }
        }
    }

    if files_by_name.is_empty() {
        return Err("Failed to decode service descriptors from Reflection".into());
    }

    let fds = FileDescriptorSet {
        file: files_by_name.into_values().collect(),
    };

    DescriptorPool::from_file_descriptor_set(fds)
        .map_err(|e| format!("Failed to build Reflection descriptor pool: {e}"))
}

fn decode_base64_lenient(input: &str) -> Option<Vec<u8>> {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut lookup = [255u8; 256];
    for (i, &b) in TABLE.iter().enumerate() {
        lookup[b as usize] = i as u8;
    }
    lookup[b'-' as usize] = 62;
    lookup[b'_' as usize] = 63;

    let mut out = Vec::new();
    let mut buf: u32 = 0;
    let mut bits: u8 = 0;
    for byte in input.bytes() {
        if byte == b'=' || byte.is_ascii_whitespace() {
            continue;
        }
        let val = *lookup.get(byte as usize)?;
        if val == 255 {
            return None;
        }
        buf = (buf << 6) | (val as u32);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buf >> bits) as u8);
        }
    }
    Some(out)
}

fn sample_value_for_field(
    field: &FieldDescriptor,
    visited: &mut HashSet<String>,
) -> serde_json::Value {
    if field.is_list() {
        return serde_json::Value::Array(vec![]);
    }
    if field.is_map() {
        return serde_json::Value::Object(serde_json::Map::new());
    }
    match field.kind() {
        Kind::Bool => serde_json::Value::Bool(false),
        Kind::Int32 | Kind::Sint32 | Kind::Sfixed32 | Kind::Uint32 | Kind::Fixed32 => {
            serde_json::json!(0)
        }
        Kind::Int64 | Kind::Sint64 | Kind::Sfixed64 | Kind::Uint64 | Kind::Fixed64 => {
            serde_json::json!("0")
        }
        Kind::Float | Kind::Double => serde_json::json!(0.0),
        Kind::String => serde_json::Value::String(String::new()),
        Kind::Bytes => serde_json::Value::String(String::new()),
        Kind::Enum(enum_desc) => {
            let first = enum_desc
                .values()
                .next()
                .map(|v| v.name().to_string())
                .unwrap_or_default();
            serde_json::Value::String(first)
        }
        Kind::Message(msg_desc) => sample_json_for_message(&msg_desc, visited),
    }
}

fn sample_json_for_message(
    desc: &MessageDescriptor,
    visited: &mut HashSet<String>,
) -> serde_json::Value {
    let full = desc.full_name().to_string();
    if visited.contains(&full) {
        return serde_json::Value::Object(serde_json::Map::new());
    }
    visited.insert(full.clone());

    let mut map = serde_json::Map::new();
    for field in desc.fields() {
        let val = sample_value_for_field(&field, visited);
        map.insert(field.json_name().to_string(), val);
    }

    visited.remove(&full);
    serde_json::Value::Object(map)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GrpcMethodInfo {
    pub full_name: String,
    pub service_name: String,
    pub method_name: String,
    pub sample_json: String,
    pub client_streaming: bool,
    pub server_streaming: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GrpcResponsePayload {
    pub grpc_code: i32,
    pub grpc_status: String,
    pub headers: Vec<HttpResponseHeader>,
    pub body: String,
    pub duration_ms: u64,
    pub size_bytes: usize,
    pub url: String,
}

fn collect_methods_from_pool(pool: &DescriptorPool) -> Vec<GrpcMethodInfo> {
    let mut methods = Vec::new();
    for service in pool.services() {
        let svc_name = service.full_name().to_string();
        if svc_name.starts_with("grpc.reflection.") {
            continue;
        }
        for method in service.methods() {
            let mut visited = HashSet::new();
            let sample = sample_json_for_message(&method.input(), &mut visited);
            let sample_json =
                serde_json::to_string_pretty(&sample).unwrap_or_else(|_| "{}".to_string());
            methods.push(GrpcMethodInfo {
                full_name: format!("{}/{}", svc_name, method.name()),
                service_name: svc_name.clone(),
                method_name: method.name().to_string(),
                sample_json,
                client_streaming: method.is_client_streaming(),
                server_streaming: method.is_server_streaming(),
            });
        }
    }
    methods
}

#[tauri::command]
pub async fn grpc_list_methods(
    url: String,
    proto: String,
    headers: Vec<KeyValueHeader>,
    proto_paths: Option<Vec<String>>,
) -> Result<Vec<GrpcMethodInfo>, String> {
    let paths = proto_paths.unwrap_or_default();
    let pool = if !proto.trim().is_empty() {
        compile_proto_source(&proto, &paths)?
    } else {
        let channel = connect_channel(&url, 15_000).await?;
        fetch_descriptor_pool_via_reflection(channel, &headers).await?
    };
    Ok(collect_methods_from_pool(&pool))
}

fn encode_stream_message(input_desc: &MessageDescriptor, raw: &str) -> Result<Bytes, String> {
    let trimmed = if raw.trim().is_empty() {
        "{}"
    } else {
        raw.trim()
    };
    let mut json_de = serde_json::Deserializer::from_str(trimmed);
    let msg = DynamicMessage::deserialize(input_desc.clone(), &mut json_de)
        .map_err(|e| format!("Failed to encode JSON into Protobuf: {e}"))?;
    json_de
        .end()
        .map_err(|e| format!("Invalid trailing data: {e}"))?;
    Ok(Bytes::from(msg.encode_to_vec()))
}

struct GrpcActiveStream {
    input_desc: MessageDescriptor,
    input_tx: Option<mpsc::UnboundedSender<Bytes>>,
    cancel_tx: Option<oneshot::Sender<()>>,
}

#[derive(Default)]
pub struct GrpcStreamManager {
    streams: Arc<Mutex<HashMap<String, GrpcActiveStream>>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GrpcStreamEvent {
    pub stream_id: String,
    pub kind: String,
    pub data: Option<String>,
    pub headers: Option<Vec<HttpResponseHeader>>,
    pub grpc_code: Option<i32>,
    pub grpc_status: Option<String>,
    pub error: Option<String>,
}

fn emit_grpc_stream(app: &AppHandle, event: GrpcStreamEvent) {
    let _ = app.emit("bat://grpc-stream-event", event);
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrpcStreamPayload {
    stream_id: String,
    url: String,
    service_method: String,
    proto: String,
    proto_paths: Option<Vec<String>>,
    initial_message_json: String,
    headers: Vec<KeyValueHeader>,
    timeout_ms: Option<u64>,
}

#[tauri::command]
pub async fn grpc_start_stream(
    app: AppHandle,
    state: State<'_, GrpcStreamManager>,
    payload: GrpcStreamPayload,
) -> Result<(), String> {
    let GrpcStreamPayload {
        stream_id,
        url,
        service_method,
        proto,
        proto_paths,
        initial_message_json,
        headers,
        timeout_ms,
    } = payload;
    let normalized_method = service_method.trim().trim_start_matches('/').to_string();
    let (service_name, method_name) = normalized_method
        .split_once('/')
        .ok_or_else(|| "Specify gRPC method in package.Service/Method format".to_string())?;

    let timeout = timeout_ms.unwrap_or(60_000);
    let channel = connect_channel(&url, timeout).await?;
    let paths = proto_paths.unwrap_or_default();

    let pool = if !proto.trim().is_empty() {
        compile_proto_source(&proto, &paths)?
    } else {
        fetch_descriptor_pool_via_reflection(channel.clone(), &headers).await?
    };

    let service = pool
        .get_service_by_name(service_name)
        .ok_or_else(|| format!("Service \"{service_name}\" was not found in .proto/Reflection"))?;

    let method = service
        .methods()
        .find(|m| m.name() == method_name)
        .ok_or_else(|| {
            format!("Method \"{method_name}\" was not found in service \"{service_name}\"")
        })?;

    let input_desc = method.input();
    let output_desc = method.output();
    let is_client_streaming = method.is_client_streaming();
    let path_str = format!("/{}/{}", service_name, method_name);
    let path: PathAndQuery = path_str
        .parse()
        .map_err(|e| format!("Invalid gRPC path \"{path_str}\": {e}"))?;

    let mut metadata_map = MetadataMap::new();
    apply_metadata(&mut metadata_map, &headers)?;
    let first_bytes = encode_stream_message(&input_desc, &initial_message_json)?;

    let (msg_tx, msg_rx) = mpsc::unbounded_channel::<Bytes>();
    let (cancel_tx, mut cancel_rx) = oneshot::channel::<()>();

    {
        let mut guard = state.streams.lock().await;
        if let Some(mut prev) = guard.remove(&stream_id) {
            prev.input_tx.take();
            if let Some(c) = prev.cancel_tx.take() {
                let _ = c.send(());
            }
        }
        guard.insert(
            stream_id.clone(),
            GrpcActiveStream {
                input_desc,
                input_tx: if is_client_streaming {
                    Some(msg_tx)
                } else {
                    None
                },
                cancel_tx: Some(cancel_tx),
            },
        );
    }

    let streams = state.streams.clone();

    tauri::async_runtime::spawn(async move {
        let stream_items = futures_util::stream::unfold(
            (Some(first_bytes), msg_rx),
            |(first, mut rx)| async move {
                let bytes = match first {
                    Some(bytes) => bytes,
                    None => rx.recv().await?,
                };
                Some((bytes, (None, rx)))
            },
        );

        let mut request = Request::new(stream_items);
        *request.metadata_mut() = metadata_map;

        let mut grpc =
            tonic::client::Grpc::new(channel).accept_compressed(CompressionEncoding::Gzip);

        if let Err(err) = grpc.ready().await {
            emit_grpc_stream(
                &app,
                GrpcStreamEvent {
                    stream_id: stream_id.clone(),
                    kind: "error".into(),
                    data: None,
                    headers: None,
                    grpc_code: None,
                    grpc_status: None,
                    error: Some(format!("gRPC channel is not ready: {err}")),
                },
            );
            streams.lock().await.remove(&stream_id);
            return;
        }

        let resp_future = grpc.streaming(request, path, RawBytesCodec);
        let response = tokio::select! {
            _ = &mut cancel_rx => {
                streams.lock().await.remove(&stream_id);
                emit_grpc_stream(
                    &app,
                    GrpcStreamEvent {
                        stream_id,
                        kind: "close".into(),
                        data: None,
                        headers: None,
                        grpc_code: None,
                        grpc_status: Some("CANCELLED".into()),
                        error: None,
                    },
                );
                return;
            }
            res = resp_future => res,
        };

        match response {
            Ok(resp) => {
                let resp_headers = metadata_to_headers(resp.metadata());
                emit_grpc_stream(
                    &app,
                    GrpcStreamEvent {
                        stream_id: stream_id.clone(),
                        kind: "open".into(),
                        data: None,
                        headers: Some(resp_headers),
                        grpc_code: None,
                        grpc_status: None,
                        error: None,
                    },
                );

                let mut inbound = resp.into_inner();
                loop {
                    tokio::select! {
                        _ = &mut cancel_rx => {
                            break;
                        }
                        msg_res = inbound.message() => {
                            match msg_res {
                                Ok(Some(bytes)) => {
                                    match DynamicMessage::decode(output_desc.clone(), bytes) {
                                        Ok(decoded) => {
                                            let json_text = serde_json::to_string_pretty(&decoded)
                                                .unwrap_or_else(|_| "{}".to_string());
                                            emit_grpc_stream(
                                                &app,
                                                GrpcStreamEvent {
                                                    stream_id: stream_id.clone(),
                                                    kind: "message".into(),
                                                    data: Some(json_text),
                                                    headers: None,
                                                    grpc_code: None,
                                                    grpc_status: None,
                                                    error: None,
                                                },
                                            );
                                        }
                                        Err(e) => {
                                            emit_grpc_stream(
                                                &app,
                                                GrpcStreamEvent {
                                                    stream_id: stream_id.clone(),
                                                    kind: "error".into(),
                                                    data: None,
                                                    headers: None,
                                                    grpc_code: None,
                                                    grpc_status: None,
                                                    error: Some(format!("Failed to decode stream response: {e}")),
                                                },
                                            );
                                        }
                                    }
                                }
                                Ok(None) => {
                                    emit_grpc_stream(
                                        &app,
                                        GrpcStreamEvent {
                                            stream_id: stream_id.clone(),
                                            kind: "status".into(),
                                            data: None,
                                            headers: None,
                                            grpc_code: Some(0),
                                            grpc_status: Some("OK".into()),
                                            error: None,
                                        },
                                    );
                                    break;
                                }
                                Err(status) => {
                                    emit_grpc_stream(
                                        &app,
                                        GrpcStreamEvent {
                                            stream_id: stream_id.clone(),
                                            kind: "error".into(),
                                            data: None,
                                            headers: Some(metadata_to_headers(status.metadata())),
                                            grpc_code: Some(status.code() as i32),
                                            grpc_status: Some(format!("{:?}", status.code())),
                                            error: Some(status.message().to_string()),
                                        },
                                    );
                                    break;
                                }
                            }
                        }
                    }
                }
            }
            Err(status) => {
                emit_grpc_stream(
                    &app,
                    GrpcStreamEvent {
                        stream_id: stream_id.clone(),
                        kind: "error".into(),
                        data: None,
                        headers: Some(metadata_to_headers(status.metadata())),
                        grpc_code: Some(status.code() as i32),
                        grpc_status: Some(format!("{:?}", status.code())),
                        error: Some(status.message().to_string()),
                    },
                );
            }
        }

        streams.lock().await.remove(&stream_id);
        emit_grpc_stream(
            &app,
            GrpcStreamEvent {
                stream_id,
                kind: "close".into(),
                data: None,
                headers: None,
                grpc_code: None,
                grpc_status: None,
                error: None,
            },
        );
    });

    Ok(())
}

#[tauri::command]
pub async fn grpc_send_stream_message(
    state: State<'_, GrpcStreamManager>,
    stream_id: String,
    message_json: String,
) -> Result<(), String> {
    let guard = state.streams.lock().await;
    let active = guard
        .get(&stream_id)
        .ok_or_else(|| "gRPC stream is not active".to_string())?;
    let tx = active
        .input_tx
        .as_ref()
        .ok_or_else(|| "This gRPC method is not client-streaming".to_string())?;
    tx.send(encode_stream_message(&active.input_desc, &message_json)?)
        .map_err(|_| "gRPC stream input closed".to_string())
}

#[tauri::command]
pub async fn grpc_finish_stream_input(
    state: State<'_, GrpcStreamManager>,
    stream_id: String,
) -> Result<(), String> {
    let mut guard = state.streams.lock().await;
    if let Some(active) = guard.get_mut(&stream_id) {
        active.input_tx.take();
    }
    Ok(())
}

#[tauri::command]
pub async fn grpc_cancel_stream(
    state: State<'_, GrpcStreamManager>,
    stream_id: String,
) -> Result<(), String> {
    if let Some(mut active) = state.streams.lock().await.remove(&stream_id) {
        active.input_tx.take();
        if let Some(cancel) = active.cancel_tx.take() {
            let _ = cancel.send(());
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn grpc_invoke(
    url: String,
    service_method: String,
    proto: String,
    proto_paths: Option<Vec<String>>,
    message_json: String,
    headers: Vec<KeyValueHeader>,
    timeout_ms: Option<u64>,
) -> Result<GrpcResponsePayload, String> {
    let normalized_method = service_method.trim().trim_start_matches('/').to_string();
    let (service_name, method_name) = normalized_method
        .split_once('/')
        .ok_or_else(|| "Specify gRPC method in package.Service/Method format".to_string())?;

    let timeout = timeout_ms.unwrap_or(30_000);
    let channel = connect_channel(&url, timeout).await?;
    let paths = proto_paths.unwrap_or_default();

    let pool = if !proto.trim().is_empty() {
        compile_proto_source(&proto, &paths)?
    } else {
        fetch_descriptor_pool_via_reflection(channel.clone(), &headers).await?
    };

    let service = pool
        .get_service_by_name(service_name)
        .ok_or_else(|| format!("Service \"{service_name}\" was not found in .proto/Reflection"))?;

    let method = service
        .methods()
        .find(|m| m.name() == method_name)
        .ok_or_else(|| {
            format!("Method \"{method_name}\" was not found in service \"{service_name}\"")
        })?;

    if method.is_client_streaming() || method.is_server_streaming() {
        return Err(
            "Streaming gRPC methods are not supported yet (only unary calls are supported)".into(),
        );
    }

    let raw_json = if message_json.trim().is_empty() {
        "{}"
    } else {
        message_json.trim()
    };
    let mut json_de = serde_json::Deserializer::from_str(raw_json);
    let req_msg = DynamicMessage::deserialize(method.input(), &mut json_de)
        .map_err(|e| format!("Failed to encode JSON into Protobuf: {e}"))?;
    let req_bytes = Bytes::from(req_msg.encode_to_vec());

    let mut request = Request::new(req_bytes);
    apply_metadata(request.metadata_mut(), &headers)?;

    let path_str = format!("/{}/{}", service_name, method_name);
    let path: PathAndQuery = path_str
        .parse()
        .map_err(|e| format!("Invalid gRPC path \"{path_str}\": {e}"))?;

    let mut grpc = tonic::client::Grpc::new(channel).accept_compressed(CompressionEncoding::Gzip);

    let started = Instant::now();
    grpc.ready()
        .await
        .map_err(|e| format!("gRPC channel is not ready: {e}"))?;

    match grpc.unary(request, path, RawBytesCodec).await {
        Ok(response) => {
            let duration_ms = started.elapsed().as_millis().max(1) as u64;
            let resp_headers = metadata_to_headers(response.metadata());
            let resp_bytes = response.into_inner();
            let size_bytes = resp_bytes.len();

            let resp_msg = DynamicMessage::decode(method.output(), resp_bytes)
                .map_err(|e| format!("Failed to decode Protobuf response: {e}"))?;
            let body = serde_json::to_string_pretty(&resp_msg)
                .map_err(|e| format!("Failed to serialize response as JSON: {e}"))?;

            Ok(GrpcResponsePayload {
                grpc_code: 0,
                grpc_status: "OK".to_string(),
                headers: resp_headers,
                body,
                duration_ms,
                size_bytes,
                url,
            })
        }
        Err(status) => {
            let duration_ms = started.elapsed().as_millis().max(1) as u64;
            let resp_headers = metadata_to_headers(status.metadata());
            let err_payload = serde_json::json!({
                "code": status.code() as i32,
                "status": format!("{:?}", status.code()),
                "message": status.message(),
            });
            let body = serde_json::to_string_pretty(&err_payload)
                .unwrap_or_else(|_| status.message().to_string());
            let size_bytes = body.len();

            Ok(GrpcResponsePayload {
                grpc_code: status.code() as i32,
                grpc_status: format!("{:?}", status.code()),
                headers: resp_headers,
                body,
                duration_ms,
                size_bytes,
                url,
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stream_command_decodes_frontend_payload_and_discovers_methods() {
        let payload: GrpcStreamPayload = serde_json::from_value(serde_json::json!({
            "streamId": "test", "url": "http://localhost", "serviceMethod": "demo.Chat/Talk",
            "proto": "syntax = \"proto3\"; package demo; message Msg { string text = 1; } service Chat { rpc Talk(stream Msg) returns (stream Msg); }",
            "protoPaths": [], "initialMessageJson": "{}", "headers": [], "timeoutMs": 500
        })).unwrap();
        let pool = compile_proto_source(&payload.proto, &payload.proto_paths.unwrap()).unwrap();
        let methods = collect_methods_from_pool(&pool);
        let desc = pool.get_message_by_name("demo.Msg").unwrap();
        assert!(encode_stream_message(&desc, r#"{"text":"ok"}"#).is_ok());
        assert!(encode_stream_message(&desc, "{} invalid").is_err());
        assert_eq!(methods.len(), 1);
        assert_eq!(methods[0].full_name, payload.service_method);
        assert!(methods[0].client_streaming && methods[0].server_streaming);
    }
}
