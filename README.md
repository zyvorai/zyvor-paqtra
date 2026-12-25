<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/social/paqtra-banner-dark.png">
  <img src="docs/social/paqtra-banner-light.png" width="840" alt="Paqtra: trace every flow in your cluster. Cilium-native network observability for Kubernetes.">
</picture>

[![CI](https://github.com/zyvorai/zyvor-paqtra/actions/workflows/ci.yml/badge.svg)](https://github.com/zyvorai/zyvor-paqtra/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/zyvorai/zyvor-paqtra?label=release&color=0071e3)](https://github.com/zyvorai/zyvor-paqtra/releases)
[![License: Zyvor Production Licence v2.0](https://img.shields.io/badge/license-Zyvor_Production_Licence_v2.0-0071e3)](LICENSE)

[Quickstart](#quickstart) &nbsp;·&nbsp; [Documentation](https://zyvorai.github.io/zyvor-paqtra/) &nbsp;·&nbsp; [Gallery](https://zyvorai.github.io/zyvor-paqtra/gallery/) &nbsp;·&nbsp; [Changelog](CHANGELOG.md)

</div>

![The Paqtra overview page: top talkers, drops by cause, drop spikes and SLO burn from a live cluster.](docs/ux/00-overview.png)

## Quickstart

You need a Kubernetes cluster and a kube-context. Paqtra also needs Cilium with Hubble Relay; `paqtra install --with-cilium` sets it up if it is missing.

```bash
# Install the CLI (downloads, verifies and installs the latest release)
curl -fsSL https://raw.githubusercontent.com/zyvorai/zyvor-paqtra/main/install.sh | sh

# Install Paqtra into the current kube-context (the Helm chart is built in)
paqtra install            # add --with-cilium if the cluster has no Cilium yet
paqtra status --wait
paqtra ui                 # open the console

# Something wrong?
paqtra doctor
```

Sign in as `admin`. There is no fixed default password: it is generated at install. Read it with:

```bash
kubectl -n paqtra get secret paqtra-secret -o jsonpath='{.data.ADMIN_PASSWORD}' | base64 -d
```

Step by step: [tutorial](docs/tutorial.md). Build from source, Docker and Helm: [install guide](docs/install.md).

## What you get

| Feature | What it does |
|---|---|
| **Flows that stay** | A continuous Hubble follow-stream into a local SQLite flow store, queried by time window, with live flows, a service map and topology. [Capabilities](docs/capabilities.md) |
| **Why denied?** | Path explain on any flow, with evidence labelled observed, inferred or unavailable, and drop analytics by Cilium reason. [Investigate](docs/investigate.md) · [Root cause](docs/rootcause.md) |
| **Policy preview** | Simulate a `CiliumNetworkPolicy` against indexed flows before you apply it, or draft one with AutoPolicy. Cilium enforces. [Simulator](docs/simulator.md) · [AutoPolicy](docs/autopolicy.md) |
| **Metrics and alerts** | Per-second node, pod and app metrics next to the flows, anomaly detection, and alerts that notify but never apply policy. [Metrics](docs/metrics.md) · [Alerts](docs/metric-alerts.md) |
| **Flow insights** | SLO burn rate, window-to-window diffs, drops by cause, top talkers and a fan-out scan heuristic, all read-only. [Flow insights](docs/flow-insights.md) |
| **CLI, TUI and API** | `install`, `upgrade`, `status`, `doctor`, a terminal UI and a REST API. [CLI](docs/cli.md) · [TUI](docs/tui.md) · [REST API](docs/rest-api.md) |
| **MCP server** | `paqtra-mcp` lets an AI agent read a Paqtra deployment with your own API credentials. Its tools change nothing in the cluster. [MCP](docs/mcp-integration.md) |

## How it works

![Hubble in, answers out, Cilium still decides](docs/ux/readme-how-it-works.jpg)

| Component | Port | Role |
|---|---|---|
| API (`ghcr.io/zyvorai/paqtra-api`) | `9191` | Rust + Axum REST API: Hubble ingest into the flow store, investigate, drops, policy, JWT auth |
| UI (`ghcr.io/zyvorai/paqtra-ui`) | `8443` | React dashboard, served over TLS by default |
| Node agent (`ghcr.io/zyvorai/paqtra`) | `9192` | DaemonSet on every node: health and read-only map and program inventory |
| `paqtra` CLI | none | Install, upgrade, status, doctor, `ui`, `hubble enable` |

Ports are the Helm chart defaults in [chart/values.yaml](chart/values.yaml). Flows come from Hubble; node-local enrichment may read the BPF map inventory. **Enforcement stays with Cilium.**

### What Paqtra never does

- Never writes Cilium BPF maps or pins over `cil_*` programs.
- Never attaches, detaches or replaces Cilium (or Netra) programs. Attachment inventory is **read-only** classification (`cil_*` / `netra_*` / other).
- Does not collect application payloads, argv/cmdline, or Secret contents.
- Does not introduce a second CNI or compete with Cilium's datapath.

Details: [Cilium boundaries](docs/cilium-brotherhood.md) · [eBPF integration](docs/ebpf-integration.md).

## Security

JWT authentication (HS256, 32+ char secret) with no default credentials, RBAC-ready middleware, input validation on all kubectl-bound fields, an explicit CORS origin allowlist, rate limiting and confirmation dialogs on destructive operations.

Report vulnerabilities through [SECURITY.md](SECURITY.md). Deeper reading: [security whitepaper](docs/client/security-whitepaper.html).

## Documentation

| Topic | Pages |
|---|---|
| Start | [Docs site](https://zyvorai.github.io/zyvor-paqtra/) · [Tutorial](docs/tutorial.md) · [Install guide](docs/install.md) · [Features](docs/features.md) |
| Operate | [Operations](docs/operations.md) · [Deploy options](docs/web-deployment.md) · [App collectors](docs/app-collectors.md) · [Anomaly detection](docs/anomaly-detection.md) |
| Design | [Architecture](docs/architecture.md) · [Web architecture](docs/web-architecture.md) · [Paqtra or Netra?](docs/suite-placement.md) · [Repository layout](docs/repository-layout.md) |
| Contribute | [CONTRIBUTING.md](CONTRIBUTING.md) · [AGENTS.md](AGENTS.md) |

## Maturity

Paqtra's boundary is fixed by design: it observes, investigates and authors `CiliumNetworkPolicy`; Cilium enforces. Kernel attribution, custom eBPF probes, threat detection and containment are not part of Paqtra; they are in PacketWolf, Zyvor's commercial superset of it. Sibling projects: [Netra](https://github.com/zyvorai/zyvor-netra) (CNI-independent eBPF observe) and [Rivora](https://github.com/zyvorai/zyvor-rivora) (eBPF L4 load balancer).

## Support

Under the [Free Use Addendum](FREE-USE-ADDENDUM.md), evaluation is free for 60 days on any number of nodes (no production use), and use on up to 3 nodes for your own internal operations, production included, is free; beyond that a paid Order is needed. If it helps you, you can donate any amount you like: <https://rzp.io/rzp/utwdYh3>. A donation is voluntary and supports development and maintenance. It is not a purchase: it buys no support, SLA, features, priority or license, and it is not tax-deductible (Zyvor AI Labs Private Limited is a company, not a charity). Zyvor Enterprise (supported releases, SLAs, a named contact and enterprise features) is separate: sales@zyvor.dev.

## License

**Free, with no order** ([Paqtra Free Use Addendum](FREE-USE-ADDENDUM.md)): evaluate on any number of nodes for 60 days (no production use), or run up to 3 nodes, production included. This applies where other text here says a paid order is needed.

Paqtra is source-available under the **[Zyvor Production Licence v2.0](LICENSE)** (SPDX `LicenseRef-Zyvor-Production-2.0`; see [NOTICE](NOTICE)). Under the [Free Use Addendum](FREE-USE-ADDENDUM.md), evaluation is free for 60 days on any number of nodes (no production use), and use on up to 3 nodes for your own internal operations, production included, is free; beyond that a paid Order is needed. Contributions are accepted under the same license.

**Price:** INR 25,499 per node per year incl. 18% GST in India; US$257 per node per year excl. tax elsewhere. Buy: [zyvor.dev/buy](https://zyvor.dev/buy). Orders of USD 5,000 or more and quotes are invoiced in USD through Skydo.

**Zyvor Enterprise** adds what production teams ask for: supported releases, deployment and upgrade guidance, priority incident triage, a named technical contact and 24x7 critical intake. Plans and terms: [docs/SUBSCRIPTION-MODEL.md](docs/SUBSCRIPTION-MODEL.md) · [Pricing](https://zyvor.dev/pricing?utm_source=github&utm_medium=paqtra&utm_campaign=readme_license) · [sales@zyvor.dev](mailto:sales@zyvor.dev).

Report vulnerabilities privately per [SECURITY.md](SECURITY.md). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md).

Built on [Cilium](https://cilium.io/), [Hubble](https://docs.cilium.io/en/stable/observability/hubble/), [Ratatui](https://ratatui.rs/), [Axum](https://github.com/tokio-rs/axum), [React](https://react.dev/) and [Tailwind CSS](https://tailwindcss.com/).
