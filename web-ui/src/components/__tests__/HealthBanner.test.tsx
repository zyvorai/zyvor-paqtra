// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../services/api';
import HealthBanner from '../HealthBanner';
import { healthMessage } from '../healthMessage';

vi.mock('../../services/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../services/api')>()), checkHealth: vi.fn() }));
const m = vi.mocked(api);

describe('healthMessage', () => {
  it('is silent when healthy', () => expect(healthMessage({ status: 'ok' })).toBeNull());
  it('names Hubble when flow ingest is unavailable', () =>
    expect(healthMessage({ status: 'degraded', subsystems: { hubble_relay: 'unavailable', kubernetes: 'ok' } })).toMatch(/Hubble/));
  it('puts Kubernetes first', () =>
    expect(healthMessage({ status: 'degraded', subsystems: { kubernetes: 'error', hubble_relay: 'unavailable' } })).toMatch(/Kubernetes/));
});

describe('HealthBanner', () => {
  beforeEach(() => { vi.resetAllMocks(); sessionStorage.clear(); });
  it('shows a strip when degraded and nothing when ok', async () => {
    m.checkHealth.mockResolvedValue({ data: { status: 'degraded', subsystems: { hubble_relay: 'unavailable' } } } as never);
    const { unmount } = render(<HealthBanner />);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Hubble/));
    unmount();
    m.checkHealth.mockResolvedValue({ data: { status: 'ok' } } as never);
    render(<HealthBanner />);
    await waitFor(() => expect(m.checkHealth).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
