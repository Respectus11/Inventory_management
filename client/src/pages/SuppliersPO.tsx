import React, { useEffect, useState } from 'react';
import { Barcode, CheckCircle2, History, PackageCheck, Plus, Send, Truck, X } from 'lucide-react';
import { apiClient, Product, Supplier } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';

interface POItem {
  po_item_id: number;
  product_id: number;
  product_name: string;
  sku: string;
  barcode: string;
  ordered_qty: number;
  received_qty: number;
  damaged_qty: number;
  unit_cost: string | number;
}

interface PurchaseOrder {
  po_id: number;
  po_number: string;
  supplier_id: number;
  supplier_name: string;
  status: 'DRAFT' | 'SENT' | 'PARTIALLY_RECEIVED' | 'COMPLETED' | 'CANCELLED';
  order_date: string;
  received_date: string | null;
  notes: string | null;
  items: POItem[];
}

interface ReceiveLineState {
  received_now: number;
  damaged_now: number;
  expiry_date: string;
}

export const SuppliersPO: React.FC = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<'pos' | 'receive' | 'suppliers'>('pos');
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Create PO form
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [newPO, setNewPO] = useState({
    supplier_id: '',
    notes: '',
    status: 'DRAFT' as 'DRAFT' | 'SENT',
    items: [{ product_id: '', ordered_qty: '10', unit_cost: '1.00' }],
  });

  // Receive Delivery state
  const [selectedPoId, setSelectedPoId] = useState<string>('');
  const [scanCode, setScanCode] = useState('');
  const [receiveLines, setReceiveLines] = useState<Record<number, ReceiveLineState>>({});

  // Supplier modal & history
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [supForm, setSupForm] = useState({
    company_name: '',
    contact_name: '',
    phone: '',
    email: '',
    address: '',
  });
  const [historyData, setHistoryData] = useState<{
    supplier: Supplier;
    average_lead_time_days: number | null;
    purchase_orders: Array<{
      po_id: number;
      po_number: string;
      status: string;
      order_date: string;
      received_date: string | null;
      lead_time_days: number | null;
    }>;
  } | null>(null);

  const canManageSuppliers = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const canReceivePO = user?.role === 'INVENTORY_CLERK' || user?.role === 'OWNER';

  const loadAll = async () => {
    const [poRes, supRes, prodRes] = await Promise.all([
      apiClient.get<{ purchase_orders: PurchaseOrder[] }>('/purchase-orders'),
      apiClient.get<{ suppliers: Supplier[] }>('/suppliers'),
      apiClient.get<{ products: Product[] }>('/products', { params: { active: 'true' } }),
    ]);
    setOrders(poRes.data.purchase_orders);
    setSuppliers(supRes.data.suppliers);
    setProducts(prodRes.data.products);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const receivableOrders = orders.filter(
    (o) => o.status === 'SENT' || o.status === 'PARTIALLY_RECEIVED'
  );
  const selectedPO = receivableOrders.find((o) => String(o.po_id) === selectedPoId) || null;

  const selectPOForReceive = (poId: string) => {
    setSelectedPoId(poId);
    const po = receivableOrders.find((o) => String(o.po_id) === poId);
    if (po) {
      const init: Record<number, ReceiveLineState> = {};
      po.items.forEach((it) => {
        init[it.po_item_id] = { received_now: 0, damaged_now: 0, expiry_date: '' };
      });
      setReceiveLines(init);
    }
  };

  const handleReceiveBarcodeScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPO || !scanCode.trim()) return;
    const match = selectedPO.items.find(
      (it) => it.barcode === scanCode.trim() || it.sku === scanCode.trim()
    );
    if (!match) {
      setFeedback({ type: 'err', msg: `Barcode "${scanCode}" is not on PO ${selectedPO.po_number}.` });
      return;
    }
    const remaining = match.ordered_qty - match.received_qty - match.damaged_qty;
    setReceiveLines((prev) => {
      const cur = prev[match.po_item_id] || { received_now: 0, damaged_now: 0, expiry_date: '' };
      if (cur.received_now + cur.damaged_now >= remaining) return prev;
      return {
        ...prev,
        [match.po_item_id]: { ...cur, received_now: cur.received_now + 1 },
      };
    });
    setScanCode('');
    setFeedback(null);
  };

  const confirmReceipt = async () => {
    if (!selectedPO) return;
    setFeedback(null);
    try {
      const itemsPayload = selectedPO.items
        .map((it) => {
          const st = receiveLines[it.po_item_id] || {
            received_now: 0,
            damaged_now: 0,
            expiry_date: '',
          };
          return {
            po_item_id: it.po_item_id,
            received_now: st.received_now,
            damaged_now: st.damaged_now,
            expiry_date: st.expiry_date || null,
          };
        })
        .filter((l) => l.received_now > 0 || l.damaged_now > 0);

      if (itemsPayload.length === 0) {
        setFeedback({ type: 'err', msg: 'Enter at least one received or damaged quantity.' });
        return;
      }

      const res = await apiClient.post<{ purchase_order: PurchaseOrder }>(
        `/purchase-orders/${selectedPO.po_id}/receive`,
        { items: itemsPayload }
      );
      setFeedback({
        type: 'ok',
        msg: `PO ${res.data.purchase_order.po_number} updated to ${res.data.purchase_order.status}.`,
      });
      setSelectedPoId('');
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to confirm receipt.';
      setFeedback({ type: 'err', msg });
    }
  };

  const updateStatus = async (poId: number, status: 'SENT' | 'CANCELLED') => {
    setFeedback(null);
    try {
      await apiClient.patch(`/purchase-orders/${poId}/status`, { status });
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Status update failed.';
      setFeedback({ type: 'err', msg });
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/purchase-orders', {
        supplier_id: Number(newPO.supplier_id),
        notes: newPO.notes || null,
        status: newPO.status,
        items: newPO.items.map((i) => ({
          product_id: Number(i.product_id),
          ordered_qty: Number(i.ordered_qty),
          unit_cost: Number(i.unit_cost),
        })),
      });
      setPoModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to create PO.';
      setFeedback({ type: 'err', msg });
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/suppliers', supForm);
    setSupModalOpen(false);
    setSupForm({ company_name: '', contact_name: '', phone: '', email: '', address: '' });
    await loadAll();
  };

  const openHistory = async (supplierId: number) => {
    const res = await apiClient.get(`/suppliers/${supplierId}/history`);
    setHistoryData(res.data);
  };

  const willBeCompleted =
    selectedPO?.items.every((it) => {
      const st = receiveLines[it.po_item_id];
      return it.received_qty + (st?.received_now ?? 0) >= it.ordered_qty;
    }) ?? false;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#143058]">Suppliers &amp; Purchase Orders</h1>
          <p className="text-xs text-slate-500">
            Manage supplier directory, draft/send POs, and receive partial or full deliveries
          </p>
        </div>

        <div className="flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-semibold">
          <button
            onClick={() => setTab('pos')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
              tab === 'pos' ? 'bg-[#143058] text-white' : 'text-slate-600'
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            Purchase Orders
          </button>
          {canReceivePO && (
            <button
              onClick={() => setTab('receive')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
                tab === 'receive' ? 'bg-[#143058] text-white' : 'text-slate-600'
              }`}
            >
              <PackageCheck className="h-3.5 w-3.5" />
              Receive Delivery
            </button>
          )}
          <button
            onClick={() => setTab('suppliers')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
              tab === 'suppliers' ? 'bg-[#143058] text-white' : 'text-slate-600'
            }`}
          >
            Suppliers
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

      {tab === 'pos' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => {
                setNewPO({
                  supplier_id: suppliers[0] ? String(suppliers[0].supplier_id) : '',
                  notes: '',
                  status: 'DRAFT',
                  items: [
                    {
                      product_id: products[0] ? String(products[0].product_id) : '',
                      ordered_qty: '20',
                      unit_cost: products[0] ? String(products[0].cost_price ?? '1.00') : '1.00',
                    },
                  ],
                });
                setPoModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
            >
              <Plus className="h-4 w-4" />
              Create Purchase Order
            </button>
          </div>

          <div className="space-y-3">
            {orders.map((po) => (
              <div
                key={po.po_id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <span className="text-base font-bold text-[#143058]">{po.po_number}</span>
                    <span className="ml-3 text-sm text-slate-600">{po.supplier_name}</span>
                    <p className="text-xs text-slate-400">
                      Order Date: {po.order_date}
                      {po.received_date ? ` • Completed: ${po.received_date}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-[#143058]">
                      {po.status}
                    </span>
                    {po.status === 'DRAFT' && (
                      <button
                        onClick={() => updateStatus(po.po_id, 'SENT')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#115E59]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send PO
                      </button>
                    )}
                    {(po.status === 'SENT' || po.status === 'PARTIALLY_RECEIVED') && canReceivePO && (
                      <button
                        onClick={() => {
                          setTab('receive');
                          selectPOForReceive(String(po.po_id));
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#143058] px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Receive Delivery
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500 uppercase">
                      <tr>
                        <th className="py-1.5">Product</th>
                        <th className="py-1.5">Ordered</th>
                        <th className="py-1.5">Received</th>
                        <th className="py-1.5">Damaged</th>
                        <th className="py-1.5">Unit Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {po.items.map((it) => (
                        <tr key={it.po_item_id}>
                          <td className="py-2 font-medium text-slate-900">{it.product_name}</td>
                          <td className="py-2">{it.ordered_qty}</td>
                          <td className="py-2 text-emerald-700 font-semibold">{it.received_qty}</td>
                          <td className="py-2 text-red-600">{it.damaged_qty}</td>
                          <td className="py-2">${Number(it.unit_cost).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'receive' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
                Select Open Purchase Order
              </label>
              <select
                value={selectedPoId}
                onChange={(e) => selectPOForReceive(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">-- Select SENT or PARTIALLY_RECEIVED PO --</option>
                {receivableOrders.map((po) => (
                  <option key={po.po_id} value={po.po_id}>
                    {po.po_number} — {po.supplier_name} ({po.status})
                  </option>
                ))}
              </select>
            </div>

            {selectedPO && (
              <form onSubmit={handleReceiveBarcodeScan}>
                <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
                  Scan Arriving Barcode (+1 Good Unit)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Barcode className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={scanCode}
                      onChange={(e) => setScanCode(e.target.value)}
                      placeholder="Scan barcode on delivery box..."
                      className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#143058] px-4 py-2 text-sm font-medium text-white"
                  >
                    +1
                  </button>
                </div>
              </form>
            )}
          </div>

          {selectedPO && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Product</th>
                      <th className="px-3 py-2.5">Ordered / Prev</th>
                      <th className="px-3 py-2.5">Good Received Now</th>
                      <th className="px-3 py-2.5">Damaged Now</th>
                      <th className="px-3 py-2.5">Expiry Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedPO.items.map((it) => {
                      const st = receiveLines[it.po_item_id] || {
                        received_now: 0,
                        damaged_now: 0,
                        expiry_date: '',
                      };
                      const remaining = it.ordered_qty - it.received_qty - it.damaged_qty;
                      return (
                        <tr key={it.po_item_id}>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-slate-900">{it.product_name}</p>
                            <p className="text-slate-500 font-mono">{it.barcode}</p>
                          </td>
                          <td className="px-3 py-3">
                            Ordered: <strong>{it.ordered_qty}</strong> • Remaining:{' '}
                            <strong>{remaining}</strong>
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min="0"
                              max={remaining}
                              value={st.received_now}
                              onChange={(e) =>
                                setReceiveLines({
                                  ...receiveLines,
                                  [it.po_item_id]: {
                                    ...st,
                                    received_now: Math.max(0, Number(e.target.value)),
                                  },
                                })
                              }
                              className="w-24 rounded border border-slate-300 px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min="0"
                              max={remaining}
                              value={st.damaged_now}
                              onChange={(e) =>
                                setReceiveLines({
                                  ...receiveLines,
                                  [it.po_item_id]: {
                                    ...st,
                                    damaged_now: Math.max(0, Number(e.target.value)),
                                  },
                                })
                              }
                              className="w-24 rounded border border-slate-300 px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="date"
                              value={st.expiry_date}
                              onChange={(e) =>
                                setReceiveLines({
                                  ...receiveLines,
                                  [it.po_item_id]: { ...st, expiry_date: e.target.value },
                                })
                              }
                              className="rounded border border-slate-300 px-2 py-1 text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <CheckCircle2
                    className={`h-4 w-4 ${willBeCompleted ? 'text-emerald-600' : 'text-amber-600'}`}
                  />
                  <span>
                    Status Preview:{' '}
                    <span className={willBeCompleted ? 'text-emerald-700' : 'text-amber-700'}>
                      {willBeCompleted ? 'COMPLETED (Full Match)' : 'PARTIALLY_RECEIVED'}
                    </span>
                  </span>
                </div>
                <button
                  onClick={confirmReceipt}
                  className="rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59]"
                >
                  Confirm Receipt &amp; Update Stock
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-4">
          {canManageSuppliers && (
            <div className="flex justify-end">
              <button
                onClick={() => setSupModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
              >
                <Plus className="h-4 w-4" />
                Add Supplier
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {suppliers.map((s) => (
              <div key={s.supplier_id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="font-bold text-[#143058]">{s.company_name}</h3>
                <p className="mt-1 text-xs text-slate-600">Contact: {s.contact_name || '—'}</p>
                <p className="text-xs text-slate-500">{s.phone || '—'}</p>
                <p className="text-xs text-slate-500">{s.email || '—'}</p>
                <button
                  onClick={() => openHistory(s.supplier_id)}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  <History className="h-3.5 w-3.5" />
                  View Lead-Time &amp; PO History
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create PO Modal */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143058]">Create Purchase Order</h2>
              <button onClick={() => setPoModalOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreatePO} className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Supplier</label>
                <select
                  required
                  value={newPO.supplier_id}
                  onChange={(e) => setNewPO({ ...newPO, supplier_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {suppliers.map((s) => (
                    <option key={s.supplier_id} value={s.supplier_id}>{s.company_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Initial Status</label>
                <select
                  value={newPO.status}
                  onChange={(e) => setNewPO({ ...newPO, status: e.target.value as 'DRAFT' | 'SENT' })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="SENT">SENT</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Product Line</label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={newPO.items[0].product_id}
                    onChange={(e) => {
                      const prod = products.find((p) => String(p.product_id) === e.target.value);
                      setNewPO({
                        ...newPO,
                        items: [{
                          ...newPO.items[0],
                          product_id: e.target.value,
                          unit_cost: String(prod?.cost_price ?? '1.00'),
                        }],
                      });
                    }}
                    className="col-span-2 rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  >
                    {products.map((p) => (
                      <option key={p.product_id} value={p.product_id}>{p.name}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={newPO.items[0].ordered_qty}
                    onChange={(e) =>
                      setNewPO({
                        ...newPO,
                        items: [{ ...newPO.items[0], ordered_qty: e.target.value }],
                      })
                    }
                    className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setPoModalOpen(false)} className="rounded-lg border px-4 py-2">Cancel</button>
                <button type="submit" className="rounded-lg bg-[#0F766E] px-4 py-2 text-white font-semibold">Create PO</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Add Modal */}
      {supModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143058]">Add Supplier</h2>
              <button onClick={() => setSupModalOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreateSupplier} className="space-y-3 text-sm">
              <input required placeholder="Company Name" value={supForm.company_name} onChange={(e) => setSupForm({ ...supForm, company_name: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
              <input placeholder="Contact Name" value={supForm.contact_name} onChange={(e) => setSupForm({ ...supForm, contact_name: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
              <input placeholder="Phone" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
              <input type="email" placeholder="Email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} className="w-full rounded-lg border px-3 py-2" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSupModalOpen(false)} className="rounded-lg border px-4 py-2">Cancel</button>
                <button type="submit" className="rounded-lg bg-[#0F766E] px-4 py-2 text-white font-semibold">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier History Modal */}
      {historyData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#143058]">{historyData.supplier.company_name}</h2>
                <p className="text-xs text-slate-500">
                  Average Delivery Lead Time:{' '}
                  <strong>
                    {historyData.average_lead_time_days !== null
                      ? `${historyData.average_lead_time_days} days`
                      : 'No completed POs yet'}
                  </strong>
                </p>
              </div>
              <button onClick={() => setHistoryData(null)}><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {historyData.purchase_orders.map((po) => (
                <div key={po.po_id} className="flex justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-bold text-[#143058]">{po.po_number}</p>
                    <p className="text-slate-500">Ordered: {po.order_date}</p>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold">{po.status}</span>
                    {po.lead_time_days !== null && (
                      <p className="text-emerald-700">{po.lead_time_days}d lead time</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
