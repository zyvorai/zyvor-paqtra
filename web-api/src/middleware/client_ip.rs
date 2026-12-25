// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

//! The address a request came from, for rate limiting and login lockout.
//!
//! Behind the UI nginx every connection comes from the proxy, so the proxy
//! reports the client in `X-Real-IP`. That header is believed only when the
//! request also carries the secret shared with the proxy
//! (`PAQTRA_PROXY_SECRET`). The proxy overwrites both headers on every
//! forwarded request, and a client that connects to the API directly does not
//! know the secret, so neither path lets a client choose its own address.

use axum::http::HeaderMap;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};

use crate::services::users::secrets_equal;

pub const PROXY_SECRET_HEADER: &str = "x-paqtra-proxy-secret";
pub const REAL_IP_HEADER: &str = "x-real-ip";

pub fn client_ip(headers: &HeaderMap, peer: Option<SocketAddr>, proxy_secret: &str) -> IpAddr {
    let peer = peer
        .map(|p| p.ip())
        .unwrap_or(IpAddr::V4(Ipv4Addr::UNSPECIFIED));
    let header = |name: &str| headers.get(name).and_then(|v| v.to_str().ok());
    let from_proxy = !proxy_secret.is_empty()
        && header(PROXY_SECRET_HEADER).is_some_and(|got| secrets_equal(got, proxy_secret));
    if !from_proxy {
        return peer;
    }
    header(REAL_IP_HEADER)
        .and_then(|v| v.trim().parse().ok())
        .unwrap_or(peer)
}
