import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  DollarSign,
  Download,
  FileText,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../services/apiClient';

interface DashboardData {
  total_revenue: number;
  transaction_count: number;
  gross_profit: number;
  inventory_valuation: number;
  low_stock_count: number;
  near_expiry_count: number;
  daily_series: Array<{ day: string; revenue: number; transactions: number }>;
}

interface ProductAnalyticsData {
  top_selling: Array<{ product_id: number; sku: string; name: string; units_sold: number; revenue: number }>;
  slow_moving: Array<{ product_id: number; sku: string; name: string; current_stock: number; stock_value: number }>;
  near_expiry: Array<{ product_id: number; sku: string; name: string; current_stock: number; expiry_date: string; days_remaining: number }>;
}

interface LowStockAlert {
  alert_id: number;
  product_id: number;
  product_name: string;
  sku: string;
  current_stock: number;
  reorder_level: number;
  supplier_name: string | null;
}

export const AnalyticsView: React.FC = () => {
  const navigate = useNavigate();
  const [range, setRange] = useState<'today' | 'week' | 'month' | 'custom'>('week');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [prodAnalytics, setProdAnalytics] = useState<ProductAnalyticsData | null>(null);
  const [alerts, setAlerts] = useState<LowStockAlert[]>([]);
  const [insightTab, setInsightTab] = useState<'top' | 'slow' | 'expiry'>('top');
  const [message, setMessage] = useState<string | null>(null);

  const loadAnalytics = async () => {
    const [dRes, pRes, aRes] = await Promise.all([
      apiClient.get<DashboardData>('/analytics/dashboard', {
        params: { range, from: from || undefined, to: to || undefined },
      }),
      apiClient.get<ProductAnalyticsData>('/analytics/products'),
      apiClient.get<{ low_stock: LowStockAlert[] }>('/alerts'),
    ]);
    setDashboard(dRes.data);
    setProdAnalytics(pRes.data);
    setAlerts(aRes.data.low_stock);
  };

  useEffect(() => {
    if (range === 'custom' && (!from || !to)) return;
    loadAnalytics();
  }, [range, from, to]);

  const handleReorder = async (alertId: number) => {
    setMessage(null);
    try {
      const res = await apiClient.post<{ purchase_order: { po_number: string } }>(
        `/alerts/${alertId}/create-po`
      );
      setMessage(`Draft Purchase Order ${res.data.purchase_order.po_number} created!`);
      setTimeout(() => navigate('/suppliers'), 900);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Could not create PO from alert.';
      setMessage(msg);
    }
  };

  const handleExport = async (type: 'sales' | 'inventory' | 'slow_moving', format: 'csv' | 'pdf') => {
    const res = await apiClient.get('/analytics/export', {
      params: { type, format, from: from || undefined, to: to || undefined },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `retailflow_${type}.${format}`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#143058]">Dashboard &amp; Sales Analytics</h1>
          <p className="text-xs text-slate-500">
            Real-time revenue, gross profit, reorder alerts, and exportable reports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-semibold">
            {(['today', 'week', 'month', 'custom'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`rounded-md px-3 py-1.5 capitalize ${
                  range === r ? 'bg-[#143058] text-white' : 'text-slate-600'
                }`}
              >
                {r === 'week' ? 'This Week' : r === 'month' ? 'This Month' : r}
              </button>
            ))}
          </div>
          <button
            onClick={() => handleExport('sales', 'csv')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => handleExport('sales', 'pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <FileText className="h-3.5 w-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {range === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-xs">
          <span className="font-semibold text-slate-600">Custom Range:</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded border px-2 py-1" />
          <span>to</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded border px-2 py-1" />
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-[#0F766E]">
          {message}
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Sales Revenue</span>
            <DollarSign className="h-4 w-4 text-[#0F766E]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#143058]">
            ${(dashboard?.total_revenue ?? 0).toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {dashboard?.transaction_count ?? 0} transactions
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Gross Profit</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            ${(dashboard?.gross_profit ?? 0).toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Inv. Value: ${(dashboard?.inventory_valuation ?? 0).toFixed(2)}
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-amber-700 text-xs font-semibold uppercase">
            <span>Low Stock Alerts</span>
            <AlertTriangle className="h-4 w-4 text-[#D97706]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#D97706]">
            {dashboard?.low_stock_count ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Items at or below reorder level</p>
        </div>

        <div className="rounded-xl border border-red-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-red-700 text-xs font-semibold uppercase">
            <span>Expiring Soon</span>
            <Clock className="h-4 w-4 text-[#DC2626]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#DC2626]">
            {dashboard?.near_expiry_count ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Within next 14 days</p>
        </div>
      </div>

      {/* Chart + Active Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="mb-4 text-sm font-bold text-[#143058]">Daily Sales Revenue</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard?.daily_series ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#0F766E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#143058]">
            <AlertTriangle className="h-4 w-4 text-[#D97706]" />
            Active Low-Stock Alerts
          </h2>
          <div className="space-y-2.5 max-h-64 overflow-y-auto">
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-400">All products are above reorder levels.</p>
            ) : (
              alerts.map((a) => (
                <div
                  key={a.alert_id}
                  className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{a.product_name}</p>
                    <p className="text-slate-500">
                      Stock: <strong className="text-red-600">{a.current_stock}</strong> / {a.reorder_level}
                    </p>
                  </div>
                  <button
                    onClick={() => handleReorder(a.alert_id)}
                    className="rounded-lg bg-[#0F766E] px-3 py-1.5 font-semibold text-white hover:bg-[#115E59]"
                  >
                    Reorder
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Product Insights Tabs */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="flex gap-2 text-xs font-semibold">
            <button
              onClick={() => setInsightTab('top')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                insightTab === 'top' ? 'bg-[#143058] text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Top-Selling
            </button>
            <button
              onClick={() => setInsightTab('slow')}
              className={`rounded-lg px-3 py-1.5 ${
                insightTab === 'slow' ? 'bg-[#143058] text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              Slow-Moving (30d)
            </button>
            <button
              onClick={() => setInsightTab('expiry')}
              className={`rounded-lg px-3 py-1.5 ${
                insightTab === 'expiry' ? 'bg-[#143058] text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              Near-Expiry (14d)
            </button>
          </div>
          <button
            onClick={() => handleExport('inventory', 'csv')}
            className="text-xs font-semibold text-[#0F766E] hover:underline"
          >
            Download Inventory Valuation CSV
          </button>
        </div>

        {insightTab === 'top' && (
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 uppercase">
              <tr>
                <th className="py-2">Product</th>
                <th className="py-2">SKU</th>
                <th className="py-2">Units Sold</th>
                <th className="py-2">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {prodAnalytics?.top_selling.map((p) => (
                <tr key={p.product_id}>
                  <td className="py-2 font-semibold text-slate-900">{p.name}</td>
                  <td className="py-2 font-mono">{p.sku}</td>
                  <td className="py-2">{p.units_sold}</td>
                  <td className="py-2 font-semibold text-[#0F766E]">${p.revenue.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {insightTab === 'slow' && (
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 uppercase">
              <tr>
                <th className="py-2">Product</th>
                <th className="py-2">SKU</th>
                <th className="py-2">On Hand</th>
                <th className="py-2">Tied-Up Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {prodAnalytics?.slow_moving.map((p) => (
                <tr key={p.product_id}>
                  <td className="py-2 font-semibold text-slate-900">{p.name}</td>
                  <td className="py-2 font-mono">{p.sku}</td>
                  <td className="py-2">{p.current_stock}</td>
                  <td className="py-2 text-amber-700 font-semibold">${p.stock_value.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {insightTab === 'expiry' && (
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 uppercase">
              <tr>
                <th className="py-2">Product</th>
                <th className="py-2">Stock</th>
                <th className="py-2">Expiry Date</th>
                <th className="py-2">Days Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {prodAnalytics?.near_expiry.map((p) => (
                <tr key={p.product_id}>
                  <td className="py-2 font-semibold text-slate-900">{p.name}</td>
                  <td className="py-2">{p.current_stock}</td>
                  <td className="py-2">{p.expiry_date}</td>
                  <td className="py-2 font-bold text-red-600">{p.days_remaining} days</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
