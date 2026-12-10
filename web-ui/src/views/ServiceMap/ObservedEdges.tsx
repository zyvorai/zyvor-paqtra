// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { useEffect, useState } from 'react';
import { apiErrorMessage, fetchFlowEdges, type EdgesResponse } from '../../services/api';
import { Card, Eyebrow, Warning } from '../../components/Board';
import EmptyState from '../../components/EmptyState';

const pct = (v: number | null) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`);

/** Who talked to whom in the last hour, from stored flows, with drop ratio per edge. */
export default function ObservedEdges() {
  const [d, setD] = useState<EdgesResponse | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    const to = new Date();
    const from = new Date(to.getTime() - 3600_000);
    fetchFlowEdges({ from: from.toISOString(), to: to.toISOString(), granularity: 'workload' })
      .then((r) => live && setD(r.data))
      .catch((e) => live && setErr(apiErrorMessage(e, 'Failed to load observed edges')));
    return () => { live = false; };
  }, []);

  return (
    <Card span={3}>
      <Eyebrow>OBSERVED TRAFFIC · LAST HOUR</Eyebrow>
      {err ? <Warning>{err}</Warning> : null}
      {d && d.edges.length === 0 ? (
        <EmptyState title="No traffic stored for the last hour" description="Flows are captured from Hubble. If this cluster has no Cilium or Hubble yet, connect one and edges will appear here." />
      ) : null}
      {d && d.edges.length > 0 ? (
        <div className="viz-table-wrap" style={{ maxHeight: 'none' }}>
          <table className="viz-table">
            <thead><tr><th>Edge</th><th className="num">Flows</th><th className="num">Per sec</th><th className="num">Dropped</th></tr></thead>
            <tbody>
              {d.edges.slice(0, 25).map((e, i) => (
                <tr key={i}>
                  <td className="strong">{e.source} → {e.destination} ({e.protocol})</td>
                  <td className="num">{e.total.toLocaleString()}</td>
                  <td className="num">{e.flows_per_sec.toFixed(2)}</td>
                  <td className="num">{e.dropped.toLocaleString()} ({pct(e.drop_ratio)})</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Card>
  );
}
