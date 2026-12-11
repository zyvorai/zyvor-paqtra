# Install, build, deploy and test

Moved from the README. New to Paqtra? Start with the [tutorial](tutorial.md).

## Quick start

Prerequisites: a Kubernetes cluster and a kube-context. Cilium with Hubble Relay is required too; `paqtra install --with-cilium` sets it up if it is missing.

```bash
# Install the CLI (downloads, verifies and installs the latest release)
curl -fsSL https://raw.githubusercontent.com/zyvorai/paqtra/main/install.sh | sh   # or: brew install zyvorai/tap/paqtra

# Install Paqtra into the current kube-context (the Helm chart is built in)
paqtra install            # add --with-cilium if the cluster has no Cilium yet
paqtra status --wait
paqtra ui                 # open the console

# Something wrong?
paqtra doctor
paqtra connectivity test
paqtra sysdump            # redacted support bundle
```

Full reference: [docs/cli.md](cli.md).

### Build from source

Needs Rust and Node.js (see [Requirements](#requirements)).

```bash
git clone https://github.com/zyvorai/paqtra.git
cd paqtra

# Build everything
cargo build --release                    # TUI binary
cd web-api && cargo build --release      # API server
cd ../web-ui && npm ci && npm run build  # Web dashboard

# Run the TUI
./target/release/paqtra tui              # or: paqtra tui --skip-bootstrap

# Or deploy to a remote K3s cluster
./scripts/deploy-k3s-test.sh <host> <user> <password> --test
```

See [QUICKSTART.md](../QUICKSTART.md) for the Docker Compose and manual web-stack paths.

### Remote deploy over SSH

`scripts/deploy-remote.sh <host> <user> --key` builds the images on the host and installs the chart with Helm. `--stack` decides what it does to the cluster:

| `--stack=` | Behaviour |
|---|---|
| `auto` (default; `--paqtra-only` means `skip`) | Reuse a reachable cluster as is. K3s, the CNI and Cilium are never installed or changed, and Paqtra goes into its own namespace. The full stack is installed only on a bare host. |
| `full` | Always run the K3s + Cilium + Hubble setup (fresh hosts only). |
| `skip` | Never touch the cluster stack. |

Without Cilium the node agent stays off and flow views stay empty. The admin password is generated on the first run, kept across upgrades and saved to `~/paqtra-admin-password` on the host. The sign-in page shows the command that reads it from the cluster.

The UI's self-signed certificate is kept in a Secret (`tls.persist`, default on), so a browser accepts it once and not after every restart. Add the address people browse to with `tls.extraIPs` or `tls.extraDNS`.

## Deployment options

| Method | Command |
|--------|---------|
| **Remote K3s** | `./scripts/deploy-k3s-test.sh <host> <user> <pass> --test` |
| **Docker** | `docker compose -f deployments/docker-compose.yaml up` |
| **CLI (recommended)** | `paqtra install` (chart built in; see [docs/cli.md](cli.md)) |
| **Helm** | `helm install paqtra oci://ghcr.io/zyvorai/charts/paqtra --version <X.Y.Z>` or `./chart` from a checkout |
| **CLI binary** | `curl -fsSL https://raw.githubusercontent.com/zyvorai/paqtra/main/install.sh \| sh`, or `./install.sh --from-source` |

### Environment variables

```bash
PAQTRA_HOST=0.0.0.0        # API listen address
PAQTRA_PORT=9191           # API port
JWT_SECRET=<min-32-chars>  # Required for auth
ADMIN_PASSWORD=<min-12>    # Required when auth is enabled
ADMIN_USERNAME=admin       # Optional (default: admin)
HUBBLE_ADDRESS=localhost:4245
UI_DIST_DIR=/var/lib/paqtra/ui  # Path to built web UI
AUTH_DISABLED=true         # Dev mode only (requires ENVIRONMENT=development|test)
```

## Testing

Run the same gates contributors use before a PR:

```bash
make check-all
make test-all
make build-all
```

CI also exercises the chart, CLI and remote smoke scripts under `scripts/ci-*.sh` when those jobs are enabled. Individual suites: `cargo test`, `cd web-api && cargo test`, `cd web-ui && npm test`.

## Requirements

| Component | Minimum | Recommended |
|-----------|---------|-------------|
| Rust | 1.75 | latest stable |
| Node.js | 18 | 22+ |
| Kubernetes | 1.25 | 1.28+ |
| Cilium | 1.14 | 1.19+ |
| Redis | 6.0 | 7.0+ |
