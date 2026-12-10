// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { useEffect, useState } from 'react';
import { fetchSloBurnRate, type BurnRateResponse } from '../../services/api';

const win = (s: number) => (s >= 86400 ? `${s / 86400}d` : `${s / 3600}h`);
const hours = (h: number | null) => (h == null ? '–' : h >= 48 ? `${(h / 24).toFixed(1)} days` : `${h.toFixed(1)} h`);

/** Multiwindow burn rate from stored flows. Notifies only; never applies policy. */
export default function BurnRate({ id }: { id: string }) {
  const [r, setR] = useState<BurnRateResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    fetchSloBurnRate(id).then((x) => live && setR(x.data)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [id]);

  if (failed) return <div className="text-xs text-slate-500 mt-3">Burn rate unavailable.</div>;
  if (!r) return null;
  const { status, tiers, measurement } = r.burn_rate;
  const tone = status === 'page' ? 'text-red-400' : status === 'ticket' ? 'text-yellow-400' : 'text-green-400';
  return (
    <div className="mt-4 pt-4 border-t border-slate-700/50" aria-label="Burn rate">
      <div className="flex justify-between text-sm mb-2">
        <span className="text-slate-400">Burn rate</span>
        <span className={`font-semibold ${tone}`}>{status.replace('_', ' ')}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {tiers.map((t) => (
          <div key={t.severity + t.long.seconds} className="rounded-lg bg-slate-900/40 p-3 text-xs">
            <div className="text-slate-400">{t.severity} · {win(t.long.seconds)}/{win(t.short.seconds)}</div>
            <div className="text-lg font-semibold text-white">{t.long.burn_rate == null ? '–' : `${t.long.burn_rate}×`}</div>
            <div className="text-slate-500">
              {t.status !== 'evaluated' ? t.status.replace('_', ' ') : `budget lasts ${hours(t.budget_lasts_hours)}${t.firing ? ' · firing' : ''}`}
            </div>
          </div>
        ))}
      </div>
      <div className="text-xs text-slate-500 mt-2">{measurement}</div>
    </div>
  );
}
