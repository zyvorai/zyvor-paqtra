#![recursion_limit = "256"]
// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

// Paqtra Web API Server
mod config;
mod error;
pub mod handlers;
mod middleware;
mod models;
mod openapi;
mod router;
mod services;
mod websocket;

use axum::Router;
use std::net::SocketAddr;
use std::sync::atomic::AtomicU64;
use std::sync::Arc;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::config::Config;
use crate::services::cache::CacheService;
use crate::services::hubble::HubbleService;
use crate::services::k8s::K8sService;
use crate::services::prometheus::PrometheusService;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // Install the default rustls CryptoProvider (required before any TLS operations)
    // rustls 0.23.49 deprecates the ring provider helper (no post-quantum key
    // exchange). Changing provider changes the TLS crypto for every deployment,
    // so keep the existing provider until that is a deliberate decision.
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();

    // Initialize tracing
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "paqtra_api=debug,tower_http=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer().json())
        .init();

    // Load configuration
    let config = Config::load()?;
    tracing::info!("Configuration loaded");

    // Initialize services
    let hubble = HubbleService::new(&config.hubble_address, config.hubble_addresses.clone())?
        .with_mode(config.hubble_mode);
    tracing::info!(
        "HubbleService initialized (relay: {}, clusters: {})",
        config.hubble_address,
        config
            .hubble_addresses
            .iter()
            .map(|(n, a)| format!("{}={}", n, a))
            .collect::<Vec<_>>()
            .join(", ")
    );

    let k8s = K8sService::new(config.k8s_context.clone());
    tracing::info!("K8sService initialized (context: {:?})", config.k8s_context);

    let cache = match &config.data_dir {
        Some(dir) => {
            let db_path = std::path::Path::new(dir).join("paqtra.db");
            let cache = CacheService::with_persistence(&db_path)?;
            tracing::info!(
                "CacheService initialized with SQLite persistence at {}",
                db_path.display()
            );
            cache
        }
        None => {
            tracing::warn!(
                "PAQTRA_DATA_DIR not set: alert rules, audit log and other state are memory-only and will be lost on restart"
            );
            CacheService::new()
        }
    };

    let flow_store = match &config.data_dir {
        Some(dir) => {
            let store = services::flow_store::FlowStore::open(
                std::path::Path::new(dir),
                config.flow_retention_days,
            )?;
            tracing::info!("FlowStore initialized under {}", dir);
            let store = Arc::new(store);
            store.spawn_purger();
            store
        }
        None => {
            tracing::warn!(
                "FlowStore running in-memory (set PAQTRA_DATA_DIR for durable flow index)"
            );
            Arc::new(services::flow_store::FlowStore::memory_only())
        }
    };

    let prometheus = PrometheusService::new(config.prometheus_url.clone());
    if prometheus.is_configured() {
        tracing::info!(
            "PrometheusService initialized (url: {:?})",
            config.prometheus_url
        );
    } else {
        tracing::info!("PrometheusService not configured (set PROMETHEUS_URL to enable)");
    }

    let metrics_platform = Arc::new(services::metrics_platform::MetricsPlatform::from_env(
        config.data_dir.as_deref(),
    )?);
    if metrics_platform.agent_key.is_none() && !config.auth_disabled {
        tracing::warn!(
            "PAQTRA_AGENT_KEY not set: agents cannot stream per-second metrics to this API"
        );
    }

    // Build shared application state
    let app_state = Arc::new(AppState {
        config: config.clone(),
        hubble,
        k8s,
        cache,
        flow_store,
        prometheus,
        metrics: AppMetrics::default(),
        metrics_platform,
    });

    // Per-second metrics: maintenance, Hubble-derived series, metric alerts, exporters
    services::metrics_platform::spawn_metrics_platform(app_state.clone());
    tracing::info!("Metrics platform started");

    // Start background export pipeline
    services::exporter::spawn_export_pipeline(app_state.clone());
    tracing::info!("Background export pipeline started");

    // Start background alerting engine
    services::alerting::spawn_alerting_engine(app_state.clone());
    tracing::info!("Background alerting engine started");

    // Start background GitOps change tracker
    services::change_tracker::spawn_change_tracker(app_state.clone());
    tracing::info!("Background change tracker started");

    // Cheap /health + /ready — live probes run on a sampler, not the request path
    handlers::health::spawn_health_sampler(app_state.clone());
    tracing::info!("Background health sampler started");

    // Declared connectivity path monitor (observe-only)
    services::connectivity::spawn_connectivity_monitor(app_state.clone());
    tracing::info!("Background connectivity monitor started");

    // Start Hubble → flow store ingest
    services::flow_ingest::spawn_flow_ingest(app_state.clone());
    tracing::info!("Background flow ingest started");

    // Start OpenTelemetry span exporter
    let span_exporter = Arc::new(services::tracing_svc::start_exporter(
        config.otel_endpoint.clone(),
        config.otel_service_name.clone(),
    ));
    if config.otel_endpoint.is_some() {
        tracing::info!(
            "OTEL span exporter started (endpoint: {:?}, service: {})",
            config.otel_endpoint,
            config.otel_service_name
        );
    } else {
        tracing::info!(
            "OTEL span exporter running in no-op mode (set OTEL_EXPORTER_ENDPOINT to enable export)"
        );
    }

    let app = router::build_app(app_state, span_exporter);

    // Start server — with optional TLS
    if let (Some(cert_path), Some(key_path)) = (&config.tls_cert_path, &config.tls_key_path) {
        // ── HTTPS mode: TLS server + HTTP redirect ──────────────────
        let tls_port = config.tls_port;
        let tls_addr: SocketAddr = format!("{}:{}", config.host, tls_port).parse()?;
        let http_addr: SocketAddr = format!("{}:{}", config.host, config.port).parse()?;

        // Build TLS config with HTTP/1.1 ALPN only (HTTP/2 doesn't support WebSocket upgrades)
        let tls_config = {
            use std::io::BufReader;
            let cert_data = std::fs::read(cert_path)?;
            let key_data = std::fs::read(key_path)?;
            let certs: Vec<_> = rustls_pemfile::certs(&mut BufReader::new(&cert_data[..]))
                .filter_map(|c| c.ok())
                .collect();
            let key = rustls_pemfile::private_key(&mut BufReader::new(&key_data[..]))?
                .ok_or_else(|| anyhow::anyhow!("No private key found in {}", key_path))?;
            // Deprecated in rustls 0.23.49 in favour of `builder_with_provider()`;
            // it still uses the provider installed at start-up. Kept as is on purpose.
            #[allow(deprecated)]
            let mut server_config = rustls::ServerConfig::builder()
                .with_no_client_auth()
                .with_single_cert(certs, key)?;
            // Only advertise HTTP/1.1 — this ensures WebSocket upgrades work over TLS
            server_config.alpn_protocols = vec![b"http/1.1".to_vec()];
            axum_server::tls_rustls::RustlsConfig::from_config(Arc::new(server_config))
        };
        tracing::info!("TLS configured (cert={}, key={})", cert_path, key_path);

        // HTTP redirect router — sends all requests to HTTPS
        let redirect_tls_port = tls_port;
        let redirect_app = Router::new().fallback(
            move |req: axum::http::Request<axum::body::Body>| async move {
                let host_header = req
                    .headers()
                    .get(axum::http::header::HOST)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("localhost")
                    .to_owned();
                let host = host_header.split(':').next().unwrap_or(&host_header);
                let path = req.uri().path();
                let https_uri = format!("https://{}:{}{}", host, redirect_tls_port, path);
                axum::response::Redirect::permanent(&https_uri)
            },
        );

        let http_listener = tokio::net::TcpListener::bind(http_addr).await?;
        tracing::info!(
            "HTTP redirect server listening on {} -> https://...:{}",
            http_addr,
            tls_port
        );

        tracing::info!("Starting Paqtra API server (HTTPS) on {}", tls_addr);

        tokio::select! {
            res = axum_server::bind_rustls(tls_addr, tls_config)
                .serve(app.into_make_service_with_connect_info::<SocketAddr>()) => {
                res?;
            }
            res = axum::serve(
                http_listener,
                redirect_app.into_make_service_with_connect_info::<SocketAddr>(),
            ).with_graceful_shutdown(shutdown_signal()) => {
                res?;
            }
        }
    } else {
        // ── Plain HTTP mode (unchanged behaviour) ───────────────────
        let addr: SocketAddr = format!("{}:{}", config.host, config.port).parse()?;
        let listener = tokio::net::TcpListener::bind(addr).await?;
        let actual_addr = listener.local_addr()?;
        tracing::info!("Starting Paqtra API server on {}", actual_addr);

        axum::serve(
            listener,
            app.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    }

    tracing::info!("Server shut down gracefully");
    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("failed to install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => tracing::info!("Received Ctrl+C, shutting down"),
        _ = terminate => tracing::info!("Received SIGTERM, shutting down"),
    }
}

/// Application-level metrics tracked via lock-free atomic counters.
#[derive(Debug)]
pub struct AppMetrics {
    pub total_requests: AtomicU64,
    pub total_errors: AtomicU64,
    pub flows_fetched: AtomicU64,
    pub policies_created: AtomicU64,
    pub policies_deleted: AtomicU64,
    pub cache_hits: AtomicU64,
    pub cache_misses: AtomicU64,
    pub hubble_queries: AtomicU64,
    pub k8s_queries: AtomicU64,
}

impl Default for AppMetrics {
    fn default() -> Self {
        Self {
            total_requests: AtomicU64::new(0),
            total_errors: AtomicU64::new(0),
            flows_fetched: AtomicU64::new(0),
            policies_created: AtomicU64::new(0),
            policies_deleted: AtomicU64::new(0),
            cache_hits: AtomicU64::new(0),
            cache_misses: AtomicU64::new(0),
            hubble_queries: AtomicU64::new(0),
            k8s_queries: AtomicU64::new(0),
        }
    }
}

// Application state shared across handlers
pub struct AppState {
    pub config: Config,
    pub hubble: HubbleService,
    pub k8s: K8sService,
    pub cache: CacheService,
    pub flow_store: Arc<services::flow_store::FlowStore>,
    pub prometheus: PrometheusService,
    pub metrics: AppMetrics,
    pub metrics_platform: Arc<services::metrics_platform::MetricsPlatform>,
}
