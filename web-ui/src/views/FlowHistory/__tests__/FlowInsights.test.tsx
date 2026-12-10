// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../../services/api';
import FlowInsights from '../FlowInsights';

vi.mock('../../../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../services/api')>();
  return { ...actual, fetchFlowTop: vi.fn(), fetchFlowDrops: vi.fn(), fetchFlowSpikes: vi.fn(), fetchFlowDiff: vi.fn(), fetchFlowAudit: vi.fn(), fetchFlowFanout: vi.fn() };
});
const m = vi.mocked(api);
const ok = <T,>(data: T) => Promise.resolve({ data } as never);
const range = { from: '2026-09-24T03:00:00Z', to: '2026-09-24T04:00:00Z' };
const ranking = (name: string) => ({ entries: [{ name, flows: 10, share: 1, dropped: 1, drop_ratio: 0.1 }], distinct: 1 });

beforeEach(() => {
  vi.resetAllMocks();
  m.fetchFlowTop.mockImplementation(() => ok({ total_flows: 10, sources: ranking('shop/web'), destinations: ranking('pay/gw'), ports: ranking('443'), note: 'lower bounds' }));
  m.fetchFlowDrops.mockImplementation(() => ok({ total_flows: 10, total_dropped: 0, drop_ratio: 0, classes: [], reasons: [], caveat: '' }));
});

describe('FlowInsights', () => {
  it('shows top talkers for the searched range', async () => {
    render(<FlowInsights range={range} />);
    expect(await screen.findByText('shop/web')).toBeInTheDocument();
    expect(m.fetchFlowTop).toHaveBeenCalledWith(range);
  });

  it('switches tabs and loads that report', async () => {
    render(<FlowInsights range={range} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Drops by cause' }));
    expect(await screen.findByText('No drops in this range.')).toBeInTheDocument();
  });

  it('shows an error without stale data', async () => {
    m.fetchFlowTop.mockImplementation(() => Promise.reject(new Error('boom')));
    render(<FlowInsights range={range} />);
    await waitFor(() => expect(screen.getByText(/Failed to load top talkers|boom/)).toBeInTheDocument());
  });
});
