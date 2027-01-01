# Operating Paqtra: data, upgrade, rollback, uninstall

For a Paqtra installed with Helm (`helm install paqtra ./chart` or the OCI chart; see [install.md](install.md) and [web-deployment.md](web-deployment.md)). **Observed** means seen on a live install (Helm release `paqtra`, chart 2.3.0, K3s, Cilium cluster); **not tested** means read from the chart or docs and not run.

## What is stored and where

| What | Where | Notes |
|---|---|---|
| Flow history | `flows.db` (SQLite) in `PAQTRA_DATA_DIR` (`/data`) | Default retention 7 days (`PAQTRA_FLOW_RETENTION_DAYS`) |
| Users, settings | `paqtra.db` (SQLite) in the same directory | |
| Metrics tiers | `metrics/` in the same directory | Per-second 1 h, per-minute 14 d, per-hour 365 d by default ([metrics.md](metrics.md)) |
| Admin password, JWT key, TLS | Secrets `paqtra-secret`, `paqtra-jwt`, `paqtra-ui-tls` | Created by the chart; the admin password is generated on first run and kept across upgrades ([install.md](install.md)) |

The directory is the PVC `<release>-api-data` (default 1Gi, `ReadWriteOnce`, set under `api.persistence`). Without persistence, flows live in memory and are gone after a pod restart.

## Disk use: watch the file, not the retention setting

**Observed:** on a live install running 8 days, `flows.db` was **12.3 GB** while the volume was requested as 1Gi. The default K3s `local-path` storage class does not enforce the requested size, so nothing stopped the growth. Retention deletes old rows, but a SQLite file does not give space back to the filesystem after deletes, which is the likely reason; **that cause was not confirmed**. What to do:

- Check it: `kubectl -n paqtra exec deploy/paqtra-api -- ls -la /data`.
- If tiles say "Unavailable" or history queries time out, that is the same cause seen from the dashboard: see [Dashboard tiles say "Unavailable" and history queries time out](web-deployment.md#dashboard-tiles-say-unavailable-and-history-queries-time-out).
- Use a storage class that enforces size, and size the PVC for the largest file you expect, not for 7 days of rows.
- Lower `PAQTRA_FLOW_RETENTION_DAYS` if the file keeps growing. **Not tested:** whether that, or a SQLite `VACUUM`, shrinks an existing file.

## Backup

The databases are SQLite in WAL mode (`flows.db-wal`, `-shm` files sit beside them). Copying the files while the API runs can give an inconsistent copy.

- Safest: scale the API to zero, copy `/data`, scale back up: `kubectl -n paqtra scale deploy/paqtra-api --replicas=0`, then `--replicas=1`. **Not tested** as a procedure.
- Or use a CSI snapshot if your storage class supports it.
- Back up the three Secrets too (`kubectl -n paqtra get secret ... -o yaml`, store as a secret). Without `paqtra-jwt` existing sessions end; without `paqtra-secret` the generated credentials are lost.

## Upgrade

```bash
helm upgrade paqtra oci://ghcr.io/zyvorai/charts/paqtra --version <X.Y.Z> -n paqtra
# or helm upgrade paqtra ./chart; a checkout can be ahead of the published images, so set the image tags
kubectl -n paqtra rollout status deploy/paqtra-api deploy/paqtra-ui
kubectl -n paqtra rollout status ds/paqtra-agent
```

Back up first. Read [CHANGELOG.md](../CHANGELOG.md) for the target version. **Observed:** one live release carried 12 Helm revisions, so `helm upgrade` is the normal path and Helm keeps the history. **Not tested:** an upgrade that changes the database schema.

## Rollback

```bash
helm history paqtra -n paqtra
helm rollback paqtra <REVISION> -n paqtra
```

Helm restores the chart's resources, not the data. If the new version migrated the databases, restore your backup of `/data` as well. **Not tested.**

## Uninstall

```bash
helm uninstall paqtra -n paqtra
```

The chart creates the PVC without a keep policy, so Helm deletes it with the release: **flow history, users and metrics are removed**. To keep them, back up first, or install with `api.persistence.existingClaim=<your PVC>` so the volume is not part of the release. Paqtra never writes Cilium state, so uninstalling it leaves Cilium and Hubble untouched ([cilium-brotherhood.md](cilium-brotherhood.md)).
