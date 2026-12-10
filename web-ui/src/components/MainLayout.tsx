// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Nav from './Nav';
import GlobalSearch, { RECENT_KEY } from './GlobalSearch';
import HealthBanner from './HealthBanner';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import PageHero from './PageHero';
import { useAuthStore } from '../stores/authStore';
import { heroForPath } from '../navConfig';
import { applyTheme, readStoredTheme, toggleTheme, type Theme } from '../theme';

export default function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const [theme, setTheme] = useState<Theme>(() => {
    const t = readStoredTheme();
    applyTheme(t);
    return t;
  });

  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => {
    if (location.pathname === '/') return;
    try {
      const prev = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[];
      localStorage.setItem(RECENT_KEY, JSON.stringify([location.pathname, ...prev.filter((p) => p !== location.pathname)].slice(0, 5)));
    } catch { /* storage unavailable: recents are a nicety */ }
  }, [location.pathname]);
  useKeyboardShortcuts({ onToggleSearch: () => setPaletteOpen((o) => !o), navigate });
  const actions = useMemo(
    () => [
      { label: 'Toggle light / dark theme', run: () => setTheme((t) => toggleTheme(t)) },
      { label: 'Sign out', run: () => { logout(); navigate('/'); } },
    ],
    [logout, navigate],
  );

  const isOverview = location.pathname === '/';
  const hero = isOverview ? null : heroForPath(location.pathname);

  return (
    <>
      <Nav
        theme={theme}
        onToggleTheme={() => setTheme((t) => toggleTheme(t))}
        onLogout={() => {
          logout();
          navigate('/');
        }}
      />
      <GlobalSearch isOpen={paletteOpen} onClose={() => setPaletteOpen(false)} actions={actions} />
      <HealthBanner />
      <main>
        <div key={location.pathname}>
          {!isOverview && hero && <PageHero eyebrow={hero.eyebrow} title={hero.title} lede={hero.lede} tint={hero.tint} />}
          <div className={isOverview ? undefined : 'view-board'}>
            <Outlet />
          </div>
        </div>
      </main>
    </>
  );
}
