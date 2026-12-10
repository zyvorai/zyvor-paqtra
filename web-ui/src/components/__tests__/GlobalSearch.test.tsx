// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import GlobalSearch from '../GlobalSearch';

const open = (onClose = vi.fn(), run = vi.fn()) =>
  render(
    <MemoryRouter>
      <GlobalSearch isOpen onClose={onClose} actions={[{ label: 'Toggle light / dark theme', run }]} />
    </MemoryRouter>,
  );

describe('GlobalSearch command palette', () => {
  it('lists actions first and finds the new flow insights page', () => {
    open();
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Toggle light / dark theme');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'insights' } });
    expect(screen.getByRole('option', { name: /Flow History & Insights/ })).toBeInTheDocument();
  });

  it('runs the highlighted action on Enter and closes', () => {
    const onClose = vi.fn();
    const run = vi.fn();
    open(onClose, run);
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    expect(run).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('shows an empty state', () => {
    open();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zzzz' } });
    expect(screen.getByText(/No results/)).toBeInTheDocument();
  });
});
