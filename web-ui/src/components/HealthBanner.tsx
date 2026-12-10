// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { useEffect, useState } from 'react';
import { checkHealth } from '../services/api';
import { healthMessage, type Health } from './healthMessage';

const KEY = 'paqtra-health-dismissed';

/** A single slim strip for platform-level problems, instead of a warning on every page. */
export default function HealthBanner() {
  const [msg, setMsg] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(KEY));

  useEffect(() => {
    let live = true;
    const poll = () => {
      checkHealth()
        .then((r) => live && setMsg(healthMessage(r.data as Health)))
        .catch(() => live && setMsg('Paqtra cannot reach its API right now.'));
    };
    poll();
    const t = setInterval(poll, 30_000);
    return () => { live = false; clearInterval(t); };
  }, []);

  if (!msg || dismissed === msg) return null;
  return (
    <div className="health-banner" role="status">
      <span>{msg}</span>
      <button type="button" aria-label="Dismiss" onClick={() => { sessionStorage.setItem(KEY, msg); setDismissed(msg); }}>Dismiss</button>
    </div>
  );
}
