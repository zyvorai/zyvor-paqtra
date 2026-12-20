// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

// BGP peers from Cilium's BGP control plane (read-only).
//
// Current Cilium reports live session state in `CiliumBGPNodeConfig.status`
// (`status.bgpInstances[].peers[]`). The older `CiliumBGPPeeringPolicy` only
// holds configuration (no session state) and no longer exists in Cilium 1.20,
// so it is used only as a fallback for clusters that have no node configs.

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

fn s<'a>(v: &'a Value, k: &str) -> &'a str {
    v.get(k).and_then(Value::as_str).unwrap_or("")
}

fn n(v: &Value, k: &str) -> i64 {
    v.get(k).and_then(Value::as_i64).unwrap_or(0)
}

/// "established" -> "Established" (the console colors by that spelling).
fn title_case(state: &str) -> String {
    let mut c = state.chars();
    match c.next() {
        Some(f) => f.to_uppercase().collect::<String>() + &c.as_str().to_ascii_lowercase(),
        None => "Unknown".to_string(),
    }
}

/// "3d 4h", "5h 12m", "42s"; empty when the time is missing or in the future.
fn since(established: &str, now: DateTime<Utc>) -> String {
    let Ok(t) = DateTime::parse_from_rfc3339(established) else {
        return String::new();
    };
    let secs = (now - t.with_timezone(&Utc)).num_seconds();
    if secs < 0 {
        return String::new();
    }
    let (d, h, m) = (secs / 86_400, secs % 86_400 / 3_600, secs % 3_600 / 60);
    match (d, h, m) {
        (0, 0, 0) => format!("{secs}s"),
        (0, 0, _) => format!("{m}m"),
        (0, _, _) => format!("{h}h {m}m"),
        _ => format!("{d}d {h}h"),
    }
}

/// One entry per node and peer, from `CiliumBGPNodeConfig` items.
pub fn peers_from_node_configs(items: &[Value], now: DateTime<Utc>) -> Vec<Value> {
    let mut out = Vec::new();
    for item in items {
        let node = item
            .pointer("/metadata/name")
            .and_then(Value::as_str)
            .unwrap_or("");
        let instances = item
            .pointer("/status/bgpInstances")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        for inst in &instances {
            let local_asn = n(inst, "localASN");
            let peers = inst.get("peers").and_then(Value::as_array);
            for p in peers.into_iter().flatten() {
                let routes = p.get("routeCount").and_then(Value::as_array);
                let sum = |k: &str| -> i64 { routes.into_iter().flatten().map(|r| n(r, k)).sum() };
                out.push(json!({
                    "name": format!("{node}/{}", s(p, "name")),
                    "node": node,
                    "peer_address": s(p, "peerAddress"),
                    "peer_asn": n(p, "peerASN"),
                    "local_asn": local_asn,
                    "state": title_case(s(p, "peeringState")),
                    "uptime": since(s(p, "establishedTime"), now),
                    "prefixes_received": sum("received"),
                    "prefixes_advertised": sum("advertised"),
                    "source": "CiliumBGPNodeConfig",
                }));
            }
        }
    }
    out
}

/// Configured neighbors from legacy `CiliumBGPPeeringPolicy` items. These carry
/// no session state, so `state` is "Unknown".
pub fn peers_from_legacy_policies(items: &[Value]) -> Vec<Value> {
    let mut out = Vec::new();
    for item in items {
        let policy = item
            .pointer("/metadata/name")
            .and_then(Value::as_str)
            .unwrap_or("");
        let routers = item
            .pointer("/spec/virtualRouters")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        for r in &routers {
            let local_asn = n(r, "localASN");
            let neighbors = r.get("neighbors").and_then(Value::as_array);
            for nb in neighbors.into_iter().flatten() {
                let addr = s(nb, "peerAddress");
                out.push(json!({
                    "name": format!("{policy}/{addr}"),
                    "node": "",
                    "peer_address": addr,
                    "peer_asn": n(nb, "peerASN"),
                    "local_asn": local_asn,
                    "state": "Unknown",
                    "uptime": "",
                    "prefixes_received": 0,
                    "prefixes_advertised": 0,
                    "source": "CiliumBGPPeeringPolicy (legacy, configuration only)",
                }));
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn now() -> DateTime<Utc> {
        DateTime::parse_from_rfc3339("2026-12-20T12:00:00Z")
            .unwrap()
            .with_timezone(&Utc)
    }

    #[test]
    fn node_config_status_becomes_one_row_per_peer() {
        let items = vec![json!({
            "metadata": {"name": "node-a"},
            "status": {"bgpInstances": [{
                "name": "i1", "localASN": 64512,
                "peers": [
                    {"name": "tor1", "peerAddress": "10.0.0.1", "peerASN": 65000,
                     "peeringState": "established", "establishedTime": "2026-12-17T08:00:00Z",
                     "routeCount": [{"afi":"ipv4","safi":"unicast","received":3,"advertised":2},
                                    {"afi":"ipv6","safi":"unicast","received":1,"advertised":0}]},
                    {"name": "tor2", "peerAddress": "10.0.0.2", "peerASN": 65000,
                     "peeringState": "idle"}
                ]}]}
        })];
        let rows = peers_from_node_configs(&items, now());
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0]["name"], "node-a/tor1");
        assert_eq!(rows[0]["state"], "Established");
        assert_eq!(rows[0]["local_asn"], 64512);
        assert_eq!(rows[0]["prefixes_received"], 4);
        assert_eq!(rows[0]["prefixes_advertised"], 2);
        assert_eq!(rows[0]["uptime"], "3d 4h");
        assert_eq!(rows[1]["state"], "Idle");
        assert_eq!(rows[1]["uptime"], "");
    }

    #[test]
    fn a_node_config_without_status_yields_no_rows() {
        let items = vec![json!({"metadata": {"name": "n"}, "spec": {}})];
        assert!(peers_from_node_configs(&items, now()).is_empty());
    }

    #[test]
    fn legacy_policies_list_configured_neighbors_with_unknown_state() {
        let items = vec![json!({
            "metadata": {"name": "pol"},
            "spec": {"virtualRouters": [{"localASN": 64512,
                "neighbors": [{"peerAddress": "10.0.0.1/32", "peerASN": 65000}]}]}
        })];
        let rows = peers_from_legacy_policies(&items);
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["state"], "Unknown");
        assert_eq!(rows[0]["peer_asn"], 65000);
        assert_eq!(rows[0]["name"], "pol/10.0.0.1/32");
    }

    #[test]
    fn uptime_formats_short_spans_and_ignores_bad_input() {
        assert_eq!(since("2026-12-20T11:59:18Z", now()), "42s");
        assert_eq!(since("2026-12-20T11:55:00Z", now()), "5m");
        assert_eq!(since("2026-12-20T06:48:00Z", now()), "5h 12m");
        assert_eq!(since("not a time", now()), "");
        assert_eq!(since("2027-01-01T00:00:00Z", now()), "");
    }
}
