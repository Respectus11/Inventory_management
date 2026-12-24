import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowDownUp, Clock, PackagePlus } from 'lucide-react';
import { apiClient, Product } from '../services/apiClient';

interface Movement {
  movement_id: number;
  product_name: string;
  sku: string;
  user_name: string;
  movement_type: string;
  qty_change: number;
  reason: string;
  created_at: string;
}

interface AlertsPayload {
  low_stock: Array<{
    alert_id: number;
    product_id: number;
    product_name: string;
    sku: string;
    current_stock: number;
    reorder_level: number;
    supplier_name: string | null;
  }>;
  near_expiry: Array<{
    product_id: number;
    name: string;
    sku: string;
    current_stock: number;
    expiry_date: string;
    days_remaining: number;
  }>;
}

export const InventoryOps: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [alerts, setAlerts] = useState<AlertsPayload>({ low_stock: [], near_expiry: [] });
  const [activeTab, setActiveTab] = useState<'adjust' | 'stock-in' | 'alerts'>('adjust');

  const [adjForm, setAdjForm] = useState({
    product_id: '',
    adjustment_type: 'DAMAGED' as 'DAMAGED' | 'EXPIRED' | 'LOST' | 'RETURN',
    quantity: '1',
    reason: '',
  });
  const [inForm, setInForm] = useState({
    product_id: '',
    quantity: '1',
    reason: 'Direct supplier intake',
  });

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadAll = async () => {
    const [pRes, mRes, aRes] = await Promise.all([
      apiClient.get<{ products: Product[] }>('/products', { params: { active: 'true' } }),
      apiClient.get<{ movements: Movement[] }>('/inventory/movements'),
      apiClient.get<AlertsPayload>('/alerts'),
    ]);
    setProducts(pRes.data.products);
    setMovements(mRes.data.movements);
    setAlerts(aRes.data);
    if (pRes.data.products.length > 0 && !adjForm.product_id) {
      const firstId = String(pRes.data.products[0].product_id);
      setAdjForm((f) => ({ ...f, product_id: firstId }));
      setInForm((f) => ({ ...f, product_id: firstId }));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiClient.post('/inventory/adjustments', {
        product_id: Number(adjForm.product_id),
        adjustment_type: adjForm.adjustment_type,
        quantity: Number(adjForm.quantity),
        reason: adjForm.reason,
      });
      setFeedback({ type: 'ok', msg: 'Stock adjustment recorded successfully.' });
      setAdjForm((f) => ({ ...f, quantity: '1', reason: '' }));
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Adjustment failed.';
      setFeedback({ type: 'err', msg });
    }
  };

  const submitStockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiClient.post('/inventory/stock-in', {
        product_id: Number(inForm.product_id),
        quantity: Number(inForm.quantity),
        reason: inForm.reason,
      });
      setFeedback({ type: 'ok', msg: 'Direct stock intake recorded.' });
      setInForm((f) => ({ ...f, quantity: '1' }));
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Stock-in failed.';
      setFeedback({ type: 'err', msg });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#143058]">Inventory Operations &amp; Alerts</h1>
          <p className="text-xs text-slate-500">
            Manual stock adjustments, direct intake, active alerts, and movement ledger
          </p>
        </div>

        <div className="flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('adjust')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
              activeTab === 'adjust' ? 'bg-[#143058] text-white' : 'text-slate-600'
            }`}
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            Adjustments
          </button>
          <button
            onClick={() => setActiveTab('stock-in')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
              activeTab === 'stock-in' ? 'bg-[#143058] text-white' : 'text-slate-600'
            }`}
          >
            <PackagePlus className="h-3.5 w-3.5" />
            Direct Stock-In
          </button>
          <button
            onClick={() => setActiveTab('alerts')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
              activeTab === 'alerts' ? 'bg-[#143058] text-white' : 'text-slate-600'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
            Alerts ({alerts.low_stock.length + alerts.near_expiry.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {activeTab === 'adjust' && (
        <form
          onSubmit={submitAdjustment}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm grid grid-cols-1 gap-4 md:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Product</label>
            <select
              required
              value={adjForm.product_id}
              onChange={(e) => setAdjForm({ ...adjForm, product_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {products.map((p) => (
                <option key={p.product_id} value={p.product_id}>
                  {p.name} (Stock: {p.current_stock})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Adjustment Type</label>
            <select
              value={adjForm.adjustment_type}
              onChange={(e) =>
                setAdjForm({
                  ...adjForm,
                  adjustment_type: e.target.value as 'DAMAGED' | 'EXPIRED' | 'LOST' | 'RETURN',
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="DAMAGED">Damaged (-)</option>
              <option value="EXPIRED">Expired (-)</option>
              <option value="LOST">Lost / Shrinkage (-)</option>
              <option value="RETURN">Customer Return (+)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Quantity</label>
            <input
              type="number"
              min="1"
              required
              value={adjForm.quantity}
              onChange={(e) => setAdjForm({ ...adjForm, quantity: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Mandatory Reason *
            </label>
            <input
              type="text"
              required
              value={adjForm.reason}
              onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
              placeholder="e.g. Broken bottle on shelf"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-4 flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#115E59]"
            >
              Record Adjustment
            </button>
          </div>
        </form>
      )}

      {activeTab === 'stock-in' && (
        <form
          onSubmit={submitStockIn}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm grid grid-cols-1 gap-4 md:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Product</label>
            <select
              required
              value={inForm.product_id}
              onChange={(e) => setInForm({ ...inForm, product_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {products.map((p) => (
                <option key={p.product_id} value={p.product_id}>
                  {p.name} (Current: {p.current_stock})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Quantity Added</label>
            <input
              type="number"
              min="1"
              required
              value={inForm.quantity}
              onChange={(e) => setInForm({ ...inForm, quantity: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Note / Reference</label>
            <input
              type="text"
              required
              value={inForm.reason}
              onChange={(e) => setInForm({ ...inForm, reason: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#115E59]"
            >
              Add Stock
            </button>
          </div>
        </form>
      )}

      {activeTab === 'alerts' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-amber-800">
              <AlertTriangle className="h-4 w-4" />
              Active Low-Stock Alerts ({alerts.low_stock.length})
            </h2>
            <div className="space-y-2">
              {alerts.low_stock.map((a) => (
                <div
                  key={a.alert_id}
                  className="flex items-center justify-between rounded-lg bg-amber-50/60 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{a.product_name}</p>
                    <p className="text-slate-500">
                      {a.sku} • Supplier: {a.supplier_name || 'Unassigned'}
                    </p>
                  </div>
                  <span className="font-bold text-red-600">
                    {a.current_stock} / {a.reorder_level}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#143058]">
              <Clock className="h-4 w-4 text-amber-600" />
              Near-Expiry Products (Next 14 Days)
            </h2>
            <div className="space-y-2">
              {alerts.near_expiry.map((e) => (
                <div
                  key={e.product_id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{e.name}</p>
                    <p className="text-slate-500">
                      Expires: {e.expiry_date} ({e.current_stock} units)
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-800">
                    {e.days_remaining}d left
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Movement Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 font-semibold text-[#143058]">
          Stock Movement Ledger
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Change</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {movements.map((m) => (
                <tr key={m.movement_id}>
                  <td className="px-4 py-2.5 text-slate-500">
                    {new Date(m.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{m.product_name}</td>
                  <td className="px-4 py-2.5 font-mono">{m.movement_type}</td>
                  <td
                    className={`px-4 py-2.5 font-bold ${
                      m.qty_change > 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {m.qty_change > 0 ? `+${m.qty_change}` : m.qty_change}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{m.reason}</td>
                  <td className="px-4 py-2.5 text-slate-600">{m.user_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
