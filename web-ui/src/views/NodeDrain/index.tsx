// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import React, { useState, useEffect, useCallback } from 'react';
import { ServerOff, RefreshCw, Loader2 } from 'lucide-react';
import { fetchNodeDrainStatus, NodeDrainStatus } from '../../services/api';
import { isAxiosError } from 'axios';
import { usePageTitle } from '../../hooks/usePageTitle';
import PagePulse from '../../components/kit/PagePulse';
import { useChanged } from '../../components/kit/useSeries';

const STATUS_BADGE: Record<string, string> = { ready: 'bg-green-500/15 text-green-400 border-green-500/30', draining: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30', cordoned: 'bg-orange-500/15 text-orange-400 border-orange-500/30', drained: 'bg-blue-500/15 text-blue-400 border-blue-500/30' };

const NodeDrain: React.FC = () => {
  usePageTitle('Node Scheduling');
  const [nodes, setNodes] = useState<NodeDrainStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true); setError(null);
    try { setNodes((await fetchNodeDrainStatus()).data.nodes ?? []); }
    catch (err) { setError(isAxiosError(err) ? err.response?.data?.message ?? err.message : 'Failed'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const tick = useChanged(nodes);
  return (
    <div className="netra-page">
      <div className="page-chrome flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-gradient-to-br from-red-500 to-red-700 flex items-center justify-center shadow-lg shadow-red-500/20"><ServerOff className="w-5 h-5 text-white" /></div><div role="presentation" className="text-2xl font-bold text-white">Node Scheduling</div></div>
          <p className="text-sm text-slate-400 mt-1">Read-only. To drain or uncordon a node, use kubectl drain and kubectl uncordon.</p>
        </div>
        <button onClick={fetchData} disabled={loading} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-700/50 text-sm text-slate-400 hover:text-white hover:bg-slate-700/30 transition-colors"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>
      {error && <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{error}</div>}
      <PagePulse
        headline={tick ? `${nodes.length} node${nodes.length === 1 ? '' : 's'}, ${nodes.filter((n) => n.cordon).length} cordoned.` : undefined}
        tick={tick}
        error={error || undefined}
        figures={[
          { label: 'nodes', value: tick ? nodes.length : undefined },
          { label: 'cordoned', value: tick ? nodes.filter((n) => n.cordon).length : undefined },
          { label: 'pods remaining', value: tick ? nodes.reduce((n, x) => n + (x.pods_remaining || 0), 0) : undefined },
        ]}
      />
      {loading && <Loader2 className="w-6 h-6 animate-spin text-blue-400 mx-auto my-8" />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {nodes.map((n) => (
          <div key={n.node} className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-5">
            <div className="flex items-center justify-between mb-4">
              <span className="font-semibold text-white text-lg">{n.node}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs border ${STATUS_BADGE[n.status] ?? ''}`}>{n.status}</span>
            </div>
            <div className="space-y-2 text-sm mb-4">
              <div className="flex justify-between"><span className="text-slate-400">Cordoned</span><span className={n.cordon ? 'text-orange-400' : 'text-green-400'}>{n.cordon ? 'Yes' : 'No'}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Pods Remaining</span><span className="text-white">{n.pods_remaining}</span></div>
              {n.started_at && <div className="flex justify-between"><span className="text-slate-400">Started</span><span className="text-white">{new Date(n.started_at).toLocaleTimeString()}</span></div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default NodeDrain;
