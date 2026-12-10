// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  apiErrorMessage, fetchFlowAudit, fetchFlowDiff, fetchFlowDrops, fetchFlowFanout, fetchFlowSpikes, fetchFlowTop,
  type AuditResponse, type DiffResponse, type DropsResponse, type FanoutResponse, type FlowHistoryParams,
  type SpikesResponse, type TopResponse,
} from '../../services/api';
import { Card, Empty, Eyebrow, Warning } from '../../components/Board';

type Range = Omit<FlowHistoryParams, 'limit' | 'offset'>;
const TABS = ['top', 'drops', 'spikes', 'diff', 'audit', 'fanout'] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = {
  top: 'Top talkers', drops: 'Drops by cause', spikes: 'Drop spikes', diff: 'Changes', audit: 'Policy audit', fanout: 'Fan-out',
};

const n = (v: number) => v.toLocaleString();
const pct = (v: number | null | undefined) => (v == null ? '–' : `${(v * 100).toFixed(v < 0.01 && v > 0 ? 2 : 1)}%`);
const at = (unix: number) => new Date(unix * 1000).toLocaleString();

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="viz-table-wrap" style={{ maxHeight: 'none' }}>
      <table className="viz-table">
        <thead><tr>{head.map((h, i) => <th key={h} className={i > 0 && h !== 'Edge' ? 'num' : undefined}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j > 0 ? 'num' : j === 0 ? 'strong' : undefined}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
const edge = (e: { source: string; destination: string; protocol?: string }) => `${e.source} → ${e.destination}${e.protocol ? ` (${e.protocol})` : ''}`;

type Data = TopResponse | DropsResponse | SpikesResponse | DiffResponse | AuditResponse | FanoutResponse;

function load(tab: Tab, r: Range): Promise<{ data: Data }> {
  switch (tab) {
    case 'top': return fetchFlowTop(r);
    case 'drops': return fetchFlowDrops(r);
    case 'spikes': return fetchFlowSpikes(r);
    case 'diff': return fetchFlowDiff(r);
    case 'audit': return fetchFlowAudit(r);
    case 'fanout': return fetchFlowFanout(r);
  }
}

function Body({ tab, d }: { tab: Tab; d: Data }) {
  if (tab === 'top') {
    const t = d as TopResponse;
    if (!t.total_flows) return <Empty>No stored flows in this range.</Empty>;
    const rank = (title: string, r: TopResponse['sources']) => (
      <div key={title}>
        <Eyebrow>{title.toUpperCase()}</Eyebrow>
        <Table head={['Name', 'Flows', 'Share', 'Dropped']} rows={r.entries.map((e) => [e.name, n(e.flows), pct(e.share), `${n(e.dropped)} (${pct(e.drop_ratio)})`])} />
      </div>
    );
    return <>{rank('Sources', t.sources)}{rank('Destinations', t.destinations)}{rank('Ports', t.ports)}<p>{t.note}</p></>;
  }
  if (tab === 'drops') {
    const x = d as DropsResponse;
    if (!x.total_dropped) return <Empty>No drops in this range.</Empty>;
    return (
      <>
        <p>{n(x.total_dropped)} of {n(x.total_flows)} flows dropped ({pct(x.drop_ratio)}).</p>
        <Table head={['Class', 'Dropped', 'Share']} rows={x.classes.map((c) => [c.class, n(c.dropped), pct(c.share)])} />
        <Table head={['Reason', 'Dropped', 'Share', 'Worst edge']} rows={x.reasons.map((r) => [r.reason, n(r.dropped), pct(r.share), r.top_edges[0] ? `${edge(r.top_edges[0])}:${r.top_edges[0].port}` : '–'])} />
        <p>{x.caveat}</p>
      </>
    );
  }
  if (tab === 'spikes') {
    const x = d as SpikesResponse;
    if (!x.episodes.length) return <Empty>No drop spikes found ({x.status}).</Empty>;
    return (
      <>
        <Table head={['Start', 'Dropped', 'Peak bucket', 'Peak vs typical']} rows={x.episodes.map((e) => [at(e.start), n(e.dropped), n(e.peak_dropped), e.peak_vs_typical ? `${e.peak_vs_typical.toFixed(1)}×` : '–'])} />
        <p>{x.note}</p>
      </>
    );
  }
  if (tab === 'diff') {
    const x = d as DiffResponse;
    const c = x.counts;
    return (
      <>
        <p>
          Against the previous window of the same length: {c.new_edges} new edges, {c.gone_edges} gone, {c.drop_regressions} drop regressions, {c.rate_changes} rate changes.
        </p>
        {x.new_edges.length ? <Table head={['New edge', 'Flows', 'Dropped']} rows={x.new_edges.map((e) => [edge(e.edge), n(e.flows), n(e.dropped)])} /> : null}
        {x.drop_regressions.length ? <Table head={['Drop regression', 'Before', 'Now']} rows={x.drop_regressions.map((e) => [edge(e.edge), pct(e.baseline_drop_ratio), pct(e.current_drop_ratio)])} /> : null}
        {x.rate_changes.length ? <Table head={['Rate change', 'Before /s', 'Now /s', 'Factor']} rows={x.rate_changes.map((e) => [edge(e.edge), e.baseline_flows_per_sec.toFixed(2), e.current_flows_per_sec.toFixed(2), `${e.factor.toFixed(1)}×`])} /> : null}
        {x.gone_edges.length ? <Table head={['Gone edge', 'Earlier flows']} rows={x.gone_edges.map((e) => [edge(e.edge), n(e.flows)])} /> : null}
      </>
    );
  }
  if (tab === 'audit') {
    const x = d as AuditResponse;
    if (!x.audit_flows) return <Empty>No AUDIT-verdict flows: nothing would be newly denied.</Empty>;
    return (
      <>
        <p>{n(x.audit_flows)} audit flows across {n(x.edges_total)} edges would be denied if enforced.</p>
        <Table head={['Edge', 'Flows', 'Ports']} rows={x.edges.map((e) => [edge(e), n(e.flows), e.ports.join(', ') + (e.port_count > e.ports.length ? '…' : '')])} />
        <p>{x.guidance}</p>
      </>
    );
  }
  const x = d as FanoutResponse;
  if (!x.sources.length) return <Empty>No sources over the fan-out threshold.</Empty>;
  return (
    <>
      <p>{x.suspects} suspect of {x.sources_seen} sources.</p>
      <Table head={['Source', 'Destinations', 'Flows', 'Drop ratio', 'Verdict']} rows={x.sources.map((s) => [s.source, n(s.destinations), n(s.flows), pct(s.drop_ratio), s.suspect ? 'suspect' : 'wide'])} />
      <p>{x.caveat}</p>
    </>
  );
}

/** Read-only reports over the searched range. Notifies only; never applies policy. */
export default function FlowInsights({ range }: { range: Range }) {
  const [tab, setTab] = useState<Tab>('top');
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    const id = ++latest.current;
    setLoading(true);
    setErr('');
    load(tab, range)
      .then((r) => { if (id === latest.current) setData(r.data); })
      .catch((e) => { if (id === latest.current) { setData(null); setErr(apiErrorMessage(e, `Failed to load ${LABEL[tab].toLowerCase()}`)); } })
      .finally(() => { if (id === latest.current) setLoading(false); });
  }, [tab, range]);

  return (
    <Card span={3}>
      <Eyebrow>INSIGHTS</Eyebrow>
      <div role="tablist" className="filters board-toolbar" aria-label="Flow insights">
        {TABS.map((t) => (
          <button key={t} role="tab" type="button" aria-selected={tab === t} className={tab === t ? 'primary' : 'btn-refresh'} onClick={() => setTab(t)}>
            {LABEL[t]}
          </button>
        ))}
      </div>
      {err ? <Warning>{err}</Warning> : null}
      <div role="tabpanel" style={{ opacity: loading ? 0.5 : 1, transition: 'opacity .2s' }}>
        {data && !err ? <Body tab={tab} d={data} /> : loading ? <p>Loading…</p> : null}
      </div>
    </Card>
  );
}
