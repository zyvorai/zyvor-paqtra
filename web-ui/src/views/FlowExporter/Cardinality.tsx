// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { useEffect, useState } from 'react';
import { apiErrorMessage, fetchFlowCardinality, fetchFlowOtlp, type CardinalityResponse } from '../../services/api';

const range = () => {
  const to = new Date();
  return { from: new Date(to.getTime() - 24 * 3600_000).toISOString(), to: to.toISOString() };
};

/** Hubble labelsContext cost advisor and OTLP export of stored flows (last 24 h). Read-only. */
export default function Cardinality() {
  const [d, setD] = useState<CardinalityResponse | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    fetchFlowCardinality(range()).then((r) => live && setD(r.data)).catch((e) => live && setErr(apiErrorMessage(e, 'Failed to load the cardinality advisor')));
    return () => { live = false; };
  }, []);

  const download = async () => {
    setBusy(true);
    try {
      const { data } = await fetchFlowOtlp(range());
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'paqtra-flows.otlp.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr(apiErrorMessage(e, 'OTLP export failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-4 mb-4">
      <div className="flex items-center gap-3 mb-2">
        <div className="flex-1">
          <div className="font-semibold text-white">Hubble metric cost advisor</div>
          <div className="text-xs text-slate-400">Series each labelsContext choice would create for the last 24 h of traffic.</div>
        </div>
        <button type="button" onClick={() => void download()} disabled={busy} className="px-3 py-2 rounded-lg bg-slate-700/50 text-sm text-white hover:bg-slate-600/50 disabled:opacity-50">
          {busy ? 'Exporting…' : 'Download OTLP'}
        </button>
      </div>
      {err ? <div className="text-sm text-red-400">{err}</div> : null}
      {d ? (
        <>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-400"><th>Context</th><th className="text-right">Series</th><th className="text-right">Risk</th></tr></thead>
            <tbody>
              {d.contexts.map((c) => (
                <tr key={c.context} className={c.labels_context === d.recommended_labels_context ? 'text-green-400' : 'text-white'}>
                  <td>{c.context}</td>
                  <td className="text-right">{c.total_series.toLocaleString()}</td>
                  <td className="text-right">{c.fits_budget ? c.risk : `${c.risk} · over budget`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.notes.map((n) => <div key={n} className="text-xs text-slate-500 mt-1">{n}</div>)}
        </>
      ) : null}
    </div>
  );
}
