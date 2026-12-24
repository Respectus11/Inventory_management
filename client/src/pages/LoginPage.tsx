import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Lock, User } from 'lucide-react';
import { getDefaultRouteForRole, useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Cashier', username: 'cashier', role: 'POS Checkout' },
  { label: 'Clerk', username: 'clerk', role: 'Inventory & POs' },
  { label: 'Owner', username: 'owner', role: 'Full Analytics' },
  { label: 'Admin', username: 'admin', role: 'Users & Audit' },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(identifier, password);
      navigate(getDefaultRouteForRole(user.role), { replace: true });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Login failed. Check your credentials.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (username: string) => {
    setIdentifier(username);
    setPassword('Password123!');
    setError(null);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#143058] text-white">
            <ClipboardList className="h-6 w-6 text-teal-400" />
          </div>
          <h1 className="text-2xl font-bold text-[#143058]">RetailFlow</h1>
          <p className="mt-1 text-sm text-slate-500">
            Automated Inventory &amp; Supply Chain System
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Username or Email
            </label>
            <div className="relative">
              <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. cashier or owner@localshop.com"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#0F766E] py-2.5 text-sm font-semibold text-white transition hover:bg-[#115E59] disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-2.5 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">
            Quick Demo Role Fill (Password123!)
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                onClick={() => quickFill(acc.username)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-[#0F766E] hover:bg-teal-50/40"
              >
                <span className="block text-xs font-bold text-[#143058]">{acc.label}</span>
                <span className="block text-[11px] text-slate-500">{acc.role}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
