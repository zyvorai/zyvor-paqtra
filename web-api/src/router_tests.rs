// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

//! Requests through the whole application: route table, middleware and real
//! handlers. The rate limiter and the login lockout are process-wide, so every
//! test uses its own addresses.

use super::build_app;
use crate::config::{Config, HubbleMode};
use crate::services::cache::CacheService;
use crate::services::flow_store::FlowStore;
use crate::services::hubble::HubbleService;
use crate::services::k8s::K8sService;
use crate::services::metrics_platform::MetricsPlatform;
use crate::services::prometheus::PrometheusService;
use crate::services::tracing_svc::start_exporter;
use crate::{AppMetrics, AppState};
use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use axum::Router;
use serde_json::{json, Value};
use std::net::SocketAddr;
use std::sync::Arc;
use tower::ServiceExt;

const SECRET: &str = "proxy-secret-for-tests-0123456789";
const PASSWORD: &str = "password-123";

fn state(proxy_secret: &str) -> Arc<AppState> {
    let hubble = vec![("local".to_string(), "127.0.0.1:4245".to_string())];
    Arc::new(AppState {
        config: Config {
            host: "127.0.0.1".into(),
            port: 0,
            jwt_secret: "x".repeat(40),
            hubble_address: "127.0.0.1:4245".into(),
            hubble_mode: HubbleMode::default(),
            k8s_context: None,
            auth_disabled: false,
            admin_username: "admin".into(),
            admin_password: PASSWORD.into(),
            api_key: String::new(),
            proxy_secret: proxy_secret.into(),
            ui_dist_dir: None,
            prometheus_url: None,
            hubble_addresses: hubble.clone(),
            otel_endpoint: None,
            otel_service_name: "t".into(),
            tls_cert_path: None,
            tls_key_path: None,
            tls_port: 0,
            data_dir: None,
            alert_cooldown_secs: 900,
            alert_eval_interval_secs: 60,
            flow_retention_days: 7,
            flow_ingest_interval_secs: 30,
        },
        hubble: HubbleService::new("127.0.0.1:4245", hubble).unwrap(),
        k8s: K8sService::new(None),
        cache: CacheService::new(),
        flow_store: Arc::new(FlowStore::memory_only()),
        prometheus: PrometheusService::new(None),
        metrics: AppMetrics::default(),
        metrics_platform: Arc::new(MetricsPlatform::from_env(None).unwrap()),
    })
}

fn app(state: &Arc<AppState>) -> Router {
    build_app(state.clone(), Arc::new(start_exporter(None, "t".into())))
}

async fn send(
    app: &Router,
    method: &str,
    uri: &str,
    peer: &str,
    headers: &[(&str, &str)],
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut req = Request::builder()
        .method(method)
        .uri(uri)
        .header("content-type", "application/json")
        .extension(ConnectInfo(SocketAddr::new(peer.parse().unwrap(), 40000)));
    for (name, value) in headers {
        req = req.header(*name, *value);
    }
    let body = body.map_or_else(Body::empty, |b| Body::from(b.to_string()));
    let res = app.clone().oneshot(req.body(body).unwrap()).await.unwrap();
    let status = res.status();
    let bytes = axum::body::to_bytes(res.into_body(), 1 << 20)
        .await
        .unwrap();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

async fn login(app: &Router, peer: &str, headers: &[(&str, &str)], password: &str) -> StatusCode {
    let body = json!({"username": "admin", "password": password});
    send(app, "POST", "/api/v1/auth/login", peer, headers, Some(body))
        .await
        .0
}

/// Endpoints that used to report success without doing anything.
const NOT_BUILT: &[(&str, &str)] = &[
    ("POST", "/api/v1/nodes/drain"),
    ("POST", "/api/v1/nodes/uncordon"),
    ("POST", "/api/v1/anomalies/a1/remediate"),
    ("POST", "/api/v1/policies/templates/tpl-001/apply"),
    ("GET", "/api/v1/modules/capture/sessions"),
    ("POST", "/api/v1/modules/capture/start"),
    ("POST", "/api/v1/modules/capture/cap-1/stop"),
    ("GET", "/api/v1/modules/replay/recordings"),
    ("POST", "/api/v1/modules/replay/start"),
    ("POST", "/api/v1/modules/replay/rec-1/stop"),
];

#[tokio::test]
async fn unbuilt_actions_say_so_and_record_nothing() {
    let st = state("");
    let app = app(&st);
    let peer = "10.9.0.1";
    let body = json!({"username": "admin", "password": PASSWORD});
    let (status, session) = send(&app, "POST", "/api/v1/auth/login", peer, &[], Some(body)).await;
    assert_eq!(status, StatusCode::OK);
    let bearer = format!("Bearer {}", session["token"].as_str().unwrap());

    for (method, uri) in NOT_BUILT {
        let body = (*method == "POST").then(|| json!({"node": "n1", "name": "r"}));
        let (status, reply) =
            send(&app, method, uri, peer, &[("authorization", &bearer)], body).await;
        assert_eq!(status, StatusCode::NOT_IMPLEMENTED, "{method} {uri}");
        assert_eq!(reply["code"], "not_implemented", "{method} {uri}");

        let (status, _) = send(&app, method, uri, peer, &[], None).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED, "{method} {uri}");
    }

    let audit = st.cache.list_values("cv:audit_log:").await.unwrap();
    let actions: Vec<&str> = audit.iter().filter_map(|e| e["action"].as_str()).collect();
    assert_eq!(actions, ["auth.login"]);
}

#[tokio::test]
async fn lockout_follows_the_client_behind_the_trusted_proxy() {
    let app = app(&state(SECRET));
    let proxy = "10.9.1.1";
    let from = |client: &'static str| [("x-paqtra-proxy-secret", SECRET), ("x-real-ip", client)];

    for _ in 0..10 {
        let status = login(&app, proxy, &from("203.0.113.1"), "wrong-password").await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
    }
    let locked = login(&app, proxy, &from("203.0.113.1"), PASSWORD).await;
    assert_eq!(locked, StatusCode::TOO_MANY_REQUESTS);
    // Another user behind the same proxy is not affected.
    let other = login(&app, proxy, &from("203.0.113.2"), PASSWORD).await;
    assert_eq!(other, StatusCode::OK);
}

/// Ten failures under ten claimed addresses must count against the real peer.
async fn assert_address_cannot_be_chosen(configured: &str, sent_secret: Option<&str>, peer: &str) {
    let app = app(&state(configured));
    for attempt in 0..=10 {
        let claimed = format!("198.51.100.{attempt}");
        let mut headers = vec![("x-real-ip", claimed.as_str())];
        headers.push(("x-forwarded-for", claimed.as_str()));
        if let Some(secret) = sent_secret {
            headers.push(("x-paqtra-proxy-secret", secret));
        }
        let status = login(&app, peer, &headers, "wrong-password").await;
        let expected = if attempt < 10 {
            StatusCode::UNAUTHORIZED
        } else {
            StatusCode::TOO_MANY_REQUESTS
        };
        assert_eq!(status, expected, "attempt {attempt}");
    }
}

#[tokio::test]
async fn a_direct_client_cannot_choose_its_address() {
    assert_address_cannot_be_chosen(SECRET, None, "10.9.2.1").await;
    assert_address_cannot_be_chosen(SECRET, Some("a-wrong-guess-at-the-secret"), "10.9.2.2").await;
}

#[tokio::test]
async fn without_a_configured_proxy_the_header_is_ignored() {
    assert_address_cannot_be_chosen("", None, "10.9.3.1").await;
    assert_address_cannot_be_chosen("", Some(""), "10.9.3.2").await;
}
