// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../../services/api';
import InsightTiles from '../InsightTiles';

vi.mock('../../../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../services/api')>();
  return { ...actual, fetchFlowTop: vi.fn(), fetchFlowDrops: vi.fn(), fetchFlowSpikes: vi.fn(), fetchSLOs: vi.fn(), fetchSloBurnRate: vi.fn() };
});
const m = vi.mocked(api);
const ok = <T,>(data: T) => Promise.resolve({ data } as never);
const entry = (name: string, share: number) => ({ name, flows: 10, share, dropped: 0, drop_ratio: 0 });

beforeEach(() => {
  vi.resetAllMocks();
  m.fetchFlowTop.mockImplementation(() => ok({ total_flows: 1200, sources: { entries: [entry('shop/web', 0.6), entry('pay/gw', 0.3)], distinct: 2 } }));
  m.fetchFlowDrops.mockImplementation(() => ok({ total_flows: 1200, total_dropped: 40, drop_ratio: 0.03, classes: [], reasons: [{ reason: 'Policy denied', class: 'policy', dropped: 40, share: 1, edges: 1, top_edges: [] }], caveat: '' }));
  m.fetchFlowSpikes.mockImplementation(() => ok({ status: 'ok', episodes: [], episodes_total: 0, note: '' }));
  m.fetchSLOs.mockImplementation(() => ok({ slos: [{ id: 'a', name: 'checkout' }] }));
  m.fetchSloBurnRate.mockImplementation(() => ok({ id: 'a', name: 'checkout', burn_rate: { status: 'page', tiers: [] } }));
});

const view = () => render(<MemoryRouter><InsightTiles /></MemoryRouter>);

describe('InsightTiles', () => {
  it('answers from stored flows: top talker, drop cause, calm spikes, paging SLO', async () => {
    view();
    expect(await screen.findByText('shop/web')).toBeInTheDocument();
    expect(await screen.findByText('40 dropped')).toBeInTheDocument();
    expect(await screen.findByText('Calm')).toBeInTheDocument();
    expect(await screen.findByText('Paging')).toBeInTheDocument();
  });

  it('shows an idle tile instead of failing when a source errors', async () => {
    m.fetchFlowTop.mockImplementation(() => Promise.reject(new Error('down')));
    view();
    await waitFor(() => expect(screen.getByText('Unavailable right now.')).toBeInTheDocument());
    expect(await screen.findByText('Calm')).toBeInTheDocument();
  });
});
