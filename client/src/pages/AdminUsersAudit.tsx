import React, { useEffect, useState } from 'react';
import { Plus, ShieldCheck, X } from 'lucide-react';
import { apiClient, UserRole } from '../services/apiClient';

interface StaffUser {
  user_id: number;
  full_name: string;
  username: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

interface AuditLog {
  log_id: number;
  user_name: string;
  username: string;
  action_type: string;
  entity_name: string;
  entity_id: number | null;
  details: Record<string, unknown>;
  created_at: string;
}

export const AdminUsersAudit: React.FC = () => {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    full_name: '',
    username: '',
    email: '',
    password: '',
    role: 'CASHIER' as UserRole,
  });

  const loadData = async () => {
    const [uRes, aRes] = await Promise.all([
      apiClient.get<{ users: StaffUser[] }>('/users'),
      apiClient.get<{ logs: AuditLog[] }>('/audit-logs', { params: { limit: 40 } }),
    ]);
    setUsers(uRes.data.users);
    setLogs(aRes.data.logs);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await apiClient.post('/users', form);
      setModalOpen(false);
      setForm({ full_name: '', username: '', email: '', password: '', role: 'CASHIER' });
      await loadData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Could not create user.';
      setFormError(msg);
    }
  };

  const handleRoleChange = async (userId: number, role: UserRole) => {
    await apiClient.patch(`/users/${userId}`, { role });
    await loadData();
  };

  const handleToggleActive = async (u: StaffUser) => {
    await apiClient.patch(`/users/${u.user_id}`, { is_active: !u.is_active });
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#143058]">Users &amp; Immutable Audit Trail</h1>
          <p className="text-xs text-slate-500">
            Manage staff accounts, RBAC roles, and inspect tamper-proof audit logs
          </p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
        >
          <Plus className="h-4 w-4" />
          Add Staff User
        </button>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 font-semibold text-[#143058]">
          Staff Accounts
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Username / Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((u) => (
                <tr key={u.user_id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{u.full_name}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="block font-mono text-slate-700">{u.username}</span>
                    <span className="text-slate-500">{u.email}</span>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u.user_id, e.target.value as UserRole)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[#143058]"
                    >
                      <option value="OWNER">OWNER</option>
                      <option value="INVENTORY_CLERK">INVENTORY_CLERK</option>
                      <option value="CASHIER">CASHIER</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleToggleActive(u)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        u.is_active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 font-semibold text-[#143058]">
          <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
          <span>Audit Logs (Read-Only / Append-Only)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {logs.map((l) => (
                <tr key={l.log_id}>
                  <td className="px-4 py-2.5 text-slate-500">
                    {new Date(l.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">
                    {l.user_name} ({l.username})
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#143058]">{l.action_type}</td>
                  <td className="px-4 py-2.5">
                    {l.entity_name}
                    {l.entity_id ? ` #${l.entity_id}` : ''}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 max-w-md truncate">
                    {JSON.stringify(l.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143058]">Create Staff Account</h2>
              <button onClick={() => setModalOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            {formError && (
              <div className="mb-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{formError}</div>
            )}
            <form onSubmit={handleCreateUser} className="space-y-3 text-sm">
              <input required placeholder="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
              <input required placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
              <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
              <input required type="password" minLength={8} placeholder="Password (min 8 chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })} className="w-full rounded-lg border px-3 py-2">
                <option value="CASHIER">CASHIER</option>
                <option value="INVENTORY_CLERK">INVENTORY_CLERK</option>
                <option value="OWNER">OWNER</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border px-4 py-2">Cancel</button>
                <button type="submit" className="rounded-lg bg-[#0F766E] px-4 py-2 text-white font-semibold">Create User</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
