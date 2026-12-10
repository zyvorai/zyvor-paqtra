// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';

const WRONG = 'Wrong username or password.';

const PASSWORD_CMD = "kubectl -n paqtra get secret paqtra-secret -o jsonpath='{.data.ADMIN_PASSWORD}' | base64 -d";

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const login = useAuthStore((s) => s.login);
  const host = window.location.host || window.location.hostname;

  useEffect(() => {
    const saved = localStorage.getItem('paqtra-username');
    if (saved) setUsername(saved);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError(WRONG);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await login(username.trim(), password);
    } catch (e: unknown) {
      const msg =
        e && typeof e === 'object' && 'response' in e
          ? (e as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined;
      setError(msg || WRONG);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-info">
        <img src="/paqtra-mark.svg" alt="Paqtra" className="login-logo" />
        <p className="eyebrow">Paqtra</p>
        <h1>Trace every flow.</h1>
        <p>
          See where network traffic goes and why it is allowed or dropped — full-stack observability for Kubernetes
          networks powered by Cilium eBPF.
        </p>
        <p className="login-host">
          Connecting to <code>{host}</code>
        </p>
      </div>
      <form className="card login-card" onSubmit={submit} noValidate>
        <h1>Sign in.</h1>
        <label className="tokenbox">
          Username
          <input
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (error) setError('');
            }}
            autoFocus
            autoComplete="username"
            disabled={busy}
            aria-invalid={Boolean(error)}
          />
        </label>
        <label className="tokenbox">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError('');
            }}
            autoComplete="current-password"
            disabled={busy}
            aria-invalid={Boolean(error)}
          />
        </label>
        {error ? (
          <p className="login-error" role="alert" aria-live="assertive">
            {error}
          </p>
        ) : null}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <details className="login-help" open={Boolean(error)}>
          <summary>Don’t have the password?</summary>
          <p>
            The default user is <code>admin</code>. There is no fixed default password: it is set when Paqtra is installed.
          </p>
          <ul>
            <li>
              <b>On Kubernetes</b>, read it from the cluster:
              <code className="login-cmd">{PASSWORD_CMD}</code>
              <button type="button" className="login-copy" onClick={() => void navigator.clipboard?.writeText(PASSWORD_CMD)}>
                Copy command
              </button>
            </li>
            <li>The deploy script prints it at the end, and saves it on the host in <code>~/paqtra-admin-password</code>.</li>
            <li>Installed with Helm or Docker Compose? It is the <code>auth.adminPassword</code> value or the <code>ADMIN_PASSWORD</code> variable you set.</li>
          </ul>
          <p>Copy and paste it rather than typing it: look-alike characters such as <code>I</code>, <code>l</code>, <code>O</code> and <code>0</code> are easy to confuse.</p>
        </details>
      </form>
    </div>
  );
}
