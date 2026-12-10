// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

export type Health = {
  status?: string;
  subsystems?: {
    flow_ingest?: { connected?: boolean; status?: string };
    hubble_relay?: string;
    kubernetes?: string;
    cache?: string;
  };
};

/** One plain sentence for what is wrong, or null when nothing is. */
export function healthMessage(h: Health | null): string | null {
  if (!h || h.status === 'ok' || h.status === 'healthy') return null;
  const s = h.subsystems ?? {};
  if (s.kubernetes && s.kubernetes !== 'ok') return 'Paqtra cannot reach the Kubernetes API. Cluster views may be out of date.';
  if (s.hubble_relay === 'unavailable' || s.flow_ingest?.status === 'unavailable' || s.flow_ingest?.connected === false) {
    return 'Hubble is not reachable, so flow views and insights stay empty. Check that Cilium and Hubble Relay are running.';
  }
  if (s.cache && s.cache !== 'ok') return 'The cache is unhealthy. Some pages may load slowly.';
  return 'Paqtra reports a degraded state. Open Cluster Health for details.';
}
