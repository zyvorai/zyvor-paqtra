# Cilium versions

Paqtra needs **Cilium 1.17 or newer** and is written against the 1.19 and 1.20
APIs. `paqtra preflight` fails on anything older and warns below 1.19.

Everything here comes from Cilium's own upgrade notes for 1.20 and its agent
command reference at the v1.20.0 tag. Paqtra only reads Cilium; nothing on this
page changes how it enforces or writes policy.

## What changed in Cilium 1.20 that you may notice in Paqtra

| Cilium 1.20 change | What Paqtra does |
|---|---|
| Mutual authentication (SPIFFE) is deprecated; ztunnel transparent encryption is the replacement | The Cilium features page marks mutual auth as deprecated and lists ztunnel |
| `toServices` with `toPorts` now denies when the Service is missing or has no backends | The Rule Builder and Policy Editor warn when you add a Service rule |
| Kafka-aware policy and Envoy Go extensions (proxylib) are removed | Paqtra never generates `kafka`, `l7` or `l7proto` rules. Existing policies that use them must be edited before upgrading Cilium |
| `CiliumBGPPeeringPolicy` is gone; BGP state is in `CiliumBGPNodeConfig.status` | The BGP page reads node configs, and falls back to the legacy policy with no session state |
| `bpf.datapathMode=auto` (netkit where supported) | Shown on the features page as `datapath-mode` |
| Hubble can name the policy behind a verdict | The features page shows whether policy correlation is on |
| `CiliumNetworkPolicy` with neither `spec` nor `specs` is rejected | Paqtra does not create empty policies |

## Not covered yet

These exist in Cilium 1.20 and are not surfaced in Paqtra: ClusterNetworkPolicy
(Admin and Baseline tiers), Gateway API BackendTLSPolicy, TCPRoute, UDPRoute and
ExternalAuth, weighted Maglev, IPv6 ENI IPAM, and the new agent metrics
(`cilium_policy_missing_proxy_redirects`, `cilium_endpoint_component_status`).
