// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchFlowDrops, fetchFlowSpikes, fetchFlowTimeline, fetchFlowTop, fetchSLOs, fetchSloBurnRate } from '../../services/api';
import ToneDot from '../../components/kit/ToneDot';
import type { Tone } from '../../components/kit/tone';
import { compact } from '../../components/kit/format';
import Sparkline from '../../components/kit/Spark';

type Tile = { eyebrow: string; headline: string; detail: string; tone: Tone; to: string; bars?: { label: string; share: number }[]; spark?: number[] };

const idle = (eyebrow: string, to: string, detail = 'No stored flows yet.'): Tile => ({ eyebrow, headline: '—', detail, tone: 'idle', to });
const hoursAgo = (h: number) => {
  const to = new Date();
  return { from: new Date(to.getTime() - h * 3600_000).toISOString(), to: to.toISOString() };
};
const pct = (v: number) => `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`;

async function topTile(): Promise<Tile> {
  const { data } = await fetchFlowTop({ ...hoursAgo(1), granularity: 'workload' });
  const rows = data.sources.entries.slice(0, 3);
  if (!data.total_flows || !rows.length) return idle('Top talkers · 1 h', '/flows/history');
  return {
    eyebrow: 'Top talkers · 1 h',
    headline: rows[0].name,
    detail: `${pct(rows[0].share)} of ${compact(data.total_flows)} flows`,
    tone: 'ok',
    to: '/flows/history',
    bars: rows.map((r) => ({ label: r.name, share: r.share })),
  };
}

async function dropsTile(): Promise<Tile> {
  const { data } = await fetchFlowDrops({ ...hoursAgo(24), granularity: 'workload' });
  if (!data.total_flows) return idle('Drops by cause · 24 h', '/flows/history');
  if (!data.total_dropped) return { eyebrow: 'Drops by cause · 24 h', headline: 'None', detail: 'No drops in stored flows.', tone: 'ok', to: '/flows/history' };
  const top = data.reasons.slice(0, 3);
  const spark = await fetchFlowTimeline(hoursAgo(24)).then((r) => r.data.buckets.map((b) => b.dropped)).catch(() => undefined);
  return {
    spark,
    eyebrow: 'Drops by cause · 24 h',
    headline: `${compact(data.total_dropped)} dropped`,
    detail: `${top[0]?.reason ?? 'unknown'} leads · ${pct(top[0]?.share ?? 0)}`,
    tone: 'warn',
    to: '/flows/history',
    bars: top.map((r) => ({ label: r.reason, share: r.share })),
  };
}

async function spikesTile(): Promise<Tile> {
  const { data } = await fetchFlowSpikes(hoursAgo(24));
  if (data.status !== 'ok' && !data.episodes.length) return idle('Drop spikes · 24 h', '/flows/history', 'Not enough history to judge spikes.');
  if (!data.episodes.length) return { eyebrow: 'Drop spikes · 24 h', headline: 'Calm', detail: 'No unusual drop bursts.', tone: 'ok', to: '/flows/history' };
  const peak = Math.max(...data.episodes.map((e) => e.peak_vs_typical ?? 0));
  return {
    eyebrow: 'Drop spikes · 24 h',
    headline: `${data.episodes_total} episode${data.episodes_total === 1 ? '' : 's'}`,
    detail: peak ? `Peak ${peak.toFixed(1)}× the typical rate` : 'Above the typical rate',
    tone: 'warn',
    to: '/flows/history',
  };
}

async function sloTile(): Promise<Tile> {
  const { data } = await fetchSLOs();
  const slos = (data.slos ?? []).filter((s) => s.id).slice(0, 5);
  if (!slos.length) return idle('SLO burn', '/slo', 'No SLO targets yet.');
  const reports = (await Promise.allSettled(slos.map((s) => fetchSloBurnRate(s.id as string)))).flatMap((r) => (r.status === 'fulfilled' ? [r.value.data] : []));
  const worst = reports.find((r) => r.burn_rate.status === 'page') ?? reports.find((r) => r.burn_rate.status === 'ticket');
  if (worst) {
    return { eyebrow: 'SLO burn', headline: worst.burn_rate.status === 'page' ? 'Paging' : 'Ticket', detail: `${worst.name} is spending budget fast`, tone: worst.burn_rate.status === 'page' ? 'bad' : 'warn', to: '/slo' };
  }
  const judged = reports.some((r) => r.burn_rate.status === 'ok');
  return judged
    ? { eyebrow: 'SLO burn', headline: 'On budget', detail: `${reports.length} SLO${reports.length === 1 ? '' : 's'} within budget`, tone: 'ok', to: '/slo' }
    : idle('SLO burn', '/slo', 'Waiting for enough flow history.');
}

const LOADERS: (() => Promise<Tile>)[] = [topTile, dropsTile, spikesTile, sloTile];
const FALLBACK: Tile[] = [idle('Top talkers · 1 h', '/flows/history'), idle('Drops by cause · 24 h', '/flows/history'), idle('Drop spikes · 24 h', '/flows/history'), idle('SLO burn', '/slo')];

/** At-a-glance answers from stored flow history. Read-only; a failing tile shows as idle. */
export default function InsightTiles() {
  const [tiles, setTiles] = useState<(Tile | null)[]>([null, null, null, null]);

  useEffect(() => {
    let live = true;
    LOADERS.forEach((load, i) => {
      load()
        .catch(() => ({ ...FALLBACK[i], detail: 'Unavailable right now.' }))
        .then((t) => live && setTiles((prev) => prev.map((p, j) => (j === i ? t : p))));
    });
    return () => { live = false; };
  }, []);

  return (
    <section className="insight-tiles" aria-label="At a glance">
      {tiles.map((t, i) =>
        t ? (
          <Link key={i} to={t.to} className={`insight-tile tone-${t.tone}`}>
            <p className="insight-tile__eyebrow"><ToneDot tone={t.tone} />{t.eyebrow}</p>
            <b className="insight-tile__headline">{t.headline}</b>
            <span className="insight-tile__detail">{t.detail}</span>
            {t.spark && t.spark.length > 1 ? <div className="insight-tile__spark"><Sparkline values={t.spark} width={220} height={36} fill /></div> : null}
            {t.bars ? (
              <ul className="insight-tile__bars" aria-hidden="true">
                {t.bars.map((b) => (
                  <li key={b.label} title={`${b.label} · ${pct(b.share)}`}><i style={{ width: `${Math.max(4, Math.round(b.share * 100))}%` }} /></li>
                ))}
              </ul>
            ) : null}
          </Link>
        ) : (
          <div key={i} className="insight-tile insight-tile--loading" aria-busy="true"><span /><span /><span /></div>
        ),
      )}
    </section>
  );
}
