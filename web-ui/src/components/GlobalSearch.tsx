// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X, ArrowRight, Network, Shield, Bug, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface SearchResult {
  label: string;
  path: string;
  category: string;
  icon: React.ReactNode;
}

const ALL_RESULTS: SearchResult[] = [
  // Overview
  { label: 'Dashboard', path: '/', category: 'Overview', icon: <Zap className="w-4 h-4" /> },
  { label: 'Events', path: '/events', category: 'Overview', icon: <Zap className="w-4 h-4" /> },
  { label: 'Nodes', path: '/nodes', category: 'Overview', icon: <Zap className="w-4 h-4" /> },
  { label: 'Cilium Endpoints', path: '/endpoints', category: 'Overview', icon: <Zap className="w-4 h-4" /> },
  // Observability
  { label: 'Flow History & Insights', path: '/flows/history', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  { label: 'Flow Monitoring', path: '/flows', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  { label: 'Network Topology', path: '/topology', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  { label: 'Traffic Heatmap', path: '/heatmap', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  { label: 'Service Dependencies', path: '/dependencies', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  { label: 'API Metrics', path: '/metrics', category: 'Observability', icon: <Zap className="w-4 h-4" /> },
  // Security
  { label: 'Policy Management', path: '/policies', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'Anomaly Detection', path: '/anomalies', category: 'Security', icon: <Bug className="w-4 h-4" /> },
  { label: 'Security Dashboard', path: '/security', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'Compliance', path: '/compliance', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  // Intelligence
  { label: 'AutoPolicy Engine', path: '/autopolicy', category: 'Intelligence', icon: <Zap className="w-4 h-4" /> },
  { label: 'Network Healer', path: '/healer', category: 'Intelligence', icon: <Zap className="w-4 h-4" /> },
  { label: 'Root Cause Analysis', path: '/rootcause', category: 'Intelligence', icon: <Zap className="w-4 h-4" /> },
  { label: 'Host Information', path: '/host', category: 'Overview', icon: <Zap className="w-4 h-4" /> },
  // Observability (continued)
  { label: 'Service Map', path: '/servicemap', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  { label: 'DNS Monitor', path: '/dns', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  { label: 'Bandwidth Manager', path: '/bandwidth', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  // Security (continued)
  { label: 'Policy Templates', path: '/templates', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'Security Identities', path: '/identities', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'Audit Log', path: '/audit', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'Alerts', path: '/alerts', category: 'Security', icon: <Bug className="w-4 h-4" /> },
  // Intelligence (continued)
  { label: 'Network Diagnostics', path: '/diagnostics', category: 'Intelligence', icon: <Zap className="w-4 h-4" /> },
  // Operations
  { label: 'Chaos Engineering', path: '/chaos', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'Canary Deployments', path: '/canary', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'Flow Replay', path: '/replay', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'Packet Capture', path: '/capture', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'Multi-Cluster', path: '/multicluster', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'Cluster Mesh', path: '/clustermesh', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'BGP Peering', path: '/bgp', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'Traffic Mirroring', path: '/mirror', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'eBPF Profiler', path: '/ebpf', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  // Networking
  { label: 'Load Balancer', path: '/loadbalancer', category: 'Networking', icon: <Network className="w-4 h-4" /> },
  { label: 'Ingress & Gateway', path: '/ingress', category: 'Networking', icon: <Network className="w-4 h-4" /> },
  { label: 'IP Address Management', path: '/ipam', category: 'Networking', icon: <Network className="w-4 h-4" /> },
  { label: 'Network Interfaces', path: '/interfaces', category: 'Networking', icon: <Network className="w-4 h-4" /> },
  // Observability (more)
  { label: 'Latency Analysis', path: '/latency', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  // Security (more)
  { label: 'Encryption Status', path: '/encryption', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'RBAC Visualizer', path: '/rbac', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  // Intelligence (more)
  { label: 'Troubleshoot', path: '/troubleshoot', category: 'Intelligence', icon: <Zap className="w-4 h-4" /> },
  { label: 'Capacity Forecasting', path: '/forecast', category: 'Intelligence', icon: <Zap className="w-4 h-4" /> },
  { label: 'Cluster Health', path: '/clusterhealth', category: 'Overview', icon: <Zap className="w-4 h-4" /> },
  // FinOps
  { label: 'Cost Analytics', path: '/costs', category: 'FinOps', icon: <Zap className="w-4 h-4" /> },
  // Batch 5
  { label: 'WireGuard Peers', path: '/wireguard', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'Cilium Agent Status', path: '/cilium-status', category: 'Overview', icon: <Zap className="w-4 h-4" /> },
  { label: 'Policy Editor', path: '/policy-editor', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'Policy Rules', path: '/policy-rules', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'Cilium Insights', path: '/cilium-insights', category: 'Overview', icon: <Shield className="w-4 h-4" /> },
  { label: 'Flow Exporter', path: '/flow-export', category: 'Observability', icon: <Network className="w-4 h-4" /> },
  { label: 'SLO Dashboard', path: '/slo', category: 'Observability', icon: <Zap className="w-4 h-4" /> },
  { label: 'Incident Timeline', path: '/incidents', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'Change Log', path: '/changelog', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'Node Drain', path: '/node-drain', category: 'Operations', icon: <Zap className="w-4 h-4" /> },
  { label: 'Pod Security Standards', path: '/pod-security', category: 'Security', icon: <Shield className="w-4 h-4" /> },
  { label: 'Egress Gateway', path: '/egress', category: 'Networking', icon: <Network className="w-4 h-4" /> },
  { label: 'Service Mesh', path: '/service-mesh', category: 'Networking', icon: <Network className="w-4 h-4" /> },
  { label: 'KubeProxy Replacement', path: '/kpr', category: 'Networking', icon: <Network className="w-4 h-4" /> },
  // System
  { label: 'Settings', path: '/settings', category: 'System', icon: <Zap className="w-4 h-4" /> },
];

export const RECENT_KEY = 'paqtra-recent';

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export interface PaletteAction {
  label: string;
  run: () => void;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  actions?: PaletteAction[];
}

type Item = { key: string; label: string; tag: string; icon: React.ReactNode; run: () => void };

/** Rank: label prefix, then word prefix, then substring; category matches last. */
function score(label: string, category: string, q: string): number {
  const l = label.toLowerCase();
  if (l.startsWith(q)) return 0;
  if (l.split(/[\s&/-]+/).some((w) => w.startsWith(q))) return 1;
  if (l.includes(q)) return 2;
  return category.toLowerCase().includes(q) ? 3 : -1;
}

/** ⌘K palette: pages and quick actions, frosted like the rest of the shell. */
const GlobalSearch: React.FC<Props> = ({ isOpen, onClose, actions = [] }) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const items: Item[] = [
    ...ALL_RESULTS.map((r) => ({ key: r.path, label: r.label, tag: r.category, icon: r.icon, run: () => navigate(r.path) })),
    ...actions.map((a) => ({ key: `action:${a.label}`, label: a.label, tag: 'Action', icon: <Zap className="w-4 h-4" />, run: a.run })),
  ];
  const q = query.trim().toLowerCase();
  const filtered = q
    ? items
        .map((it) => ({ it, s: score(it.label, it.tag, q) }))
        .filter((x) => x.s >= 0)
        .sort((a, b) => a.s - b.s)
        .map((x) => x.it)
    : (() => {
        const recent = isOpen ? readRecent() : [];
        const recents = recent.flatMap((p) => items.filter((i) => i.key === p)).map((i) => ({ ...i, key: `recent:${i.key}`, tag: 'Recent' }));
        return [...items.filter((i) => i.tag === 'Action'), ...recents, ...items.filter((i) => i.tag !== 'Action')];
      })();

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      const t = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedIndex]);

  const choose = useCallback(
    (it: Item) => {
      it.run();
      onClose();
    },
    [onClose],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (filtered[selectedIndex]) choose(filtered[selectedIndex]);
        break;
      case 'Escape':
        e.preventDefault();
        onClose();
        break;
    }
  };

  if (!isOpen) return null;

  const kbd = { background: 'var(--bg-elevated-2)', color: 'var(--text-secondary)', border: '1px solid var(--border)' };
  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[14vh]" onClick={onClose} role="dialog" aria-modal="true" aria-label="Command palette">
      <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }} />
      <div
        className="relative w-full max-w-xl mx-4 overflow-hidden animate-scale-in"
        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 18, boxShadow: '0 24px 80px rgba(0,0,0,0.45)', color: 'var(--text-primary)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <Search className="w-5 h-5" style={{ color: 'var(--text-tertiary)' }} />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            className="flex-1 bg-transparent focus:outline-none text-base"
            style={{ color: 'var(--text-primary)' }}
            placeholder="Search pages and actions"
          />
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg" style={{ color: 'var(--text-tertiary)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div id="palette-list" ref={listRef} role="listbox" className="max-h-96 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm" style={{ color: 'var(--text-tertiary)' }}>
              No results for “{query}”
            </div>
          ) : (
            filtered.map((it, i) => (
              <button
                key={it.key}
                role="option"
                aria-selected={i === selectedIndex}
                data-active={i === selectedIndex}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-left rounded-xl"
                style={{
                  background: i === selectedIndex ? 'var(--bg-elevated-2)' : 'transparent',
                  color: i === selectedIndex ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
                onClick={() => choose(it)}
                onMouseEnter={() => setSelectedIndex(i)}
              >
                <span style={{ color: 'var(--text-tertiary)' }}>{it.icon}</span>
                <span className="flex-1 text-sm">{it.label}</span>
                <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>{it.tag}</span>
                {i === selectedIndex ? <ArrowRight className="w-3 h-3" style={{ color: 'var(--text-tertiary)' }} /> : null}
              </button>
            ))
          )}
        </div>

        <div className="px-5 py-3 flex items-center gap-4 text-xs" style={{ borderTop: '1px solid var(--border)', color: 'var(--text-tertiary)' }}>
          <span><kbd className="px-1.5 py-0.5 rounded" style={kbd}>&uarr;&darr;</kbd> navigate</span>
          <span><kbd className="px-1.5 py-0.5 rounded" style={kbd}>Enter</kbd> open</span>
          <span><kbd className="px-1.5 py-0.5 rounded" style={kbd}>Esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
};

export default GlobalSearch;
