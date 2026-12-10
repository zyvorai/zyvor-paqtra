// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import App from '../App';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      status: 401,
      ok: false,
      headers: { get: () => 'application/json' },
    }),
  );
});

describe('App', () => {
  it('renders without crashing', async () => {
    const { container } = render(<App />);
    await waitFor(() => expect(container.firstChild).toBeTruthy());
  });

  it('shows the login page when there is no session', async () => {
    render(<App />);
    await waitFor(() => {
      expect(document.body.querySelector('.login-shell')).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: /Sign in/i })).toBeTruthy();
    // No default credentials are advertised: the admin password is set per install.
    expect(screen.queryByText(/Admin@321/)).toBeNull();
    // ...but the page says who the default user is and where the password comes from.
    expect(screen.getByText(/Don’t have the password/)).toBeTruthy();
    expect(screen.getByText(/get secret paqtra-secret/)).toBeTruthy();
  });
});
