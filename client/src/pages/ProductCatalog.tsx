import React, { useEffect, useState } from 'react';
import { Barcode, Edit2, Plus, Printer, Search, X } from 'lucide-react';
import { apiClient, Category, Product, Supplier } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { StockBadge } from '../components/StockBadge';
import { BarcodeLabelSheet } from '../components/BarcodeLabelSheet';

export const ProductCatalog: React.FC = () => {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [labelSheetProducts, setLabelSheetProducts] = useState<Product[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    category_id: '',
    supplier_id: '',
    unit_of_measure: 'piece',
    cost_price: '0',
    selling_price: '0',
    current_stock: '0',
    reorder_level: '10',
    expiry_date: '',
  });

  const isCashier = user?.role === 'CASHIER';
  const canManageCatalog = user?.role !== 'CASHIER';
  const canEditCost = user?.role === 'OWNER' || user?.role === 'ADMIN';

  const loadData = async () => {
    setLoading(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        apiClient.get<{ products: Product[] }>('/products', {
          params: {
            search: search || undefined,
            category_id: categoryFilter || undefined,
            low_stock: lowStockOnly ? 'true' : undefined,
          },
        }),
        apiClient.get<{ categories: Category[] }>('/categories'),
      ]);
      setProducts(prodRes.data.products);
      setCategories(catRes.data.categories);

      if (canManageCatalog) {
        const supRes = await apiClient.get<{ suppliers: Supplier[] }>('/suppliers');
        setSuppliers(supRes.data.suppliers);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [search, categoryFilter, lowStockOnly]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormError(null);
    setForm({
      name: '',
      sku: '',
      barcode: '',
      category_id: categories[0] ? String(categories[0].category_id) : '',
      supplier_id: '',
      unit_of_measure: 'piece',
      cost_price: '0',
      selling_price: '0',
      current_stock: '0',
      reorder_level: '10',
      expiry_date: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setFormError(null);
    setForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category_id: String(p.category_id),
      supplier_id: p.supplier_id ? String(p.supplier_id) : '',
      unit_of_measure: p.unit_of_measure,
      cost_price: p.cost_price !== undefined ? String(p.cost_price) : '0',
      selling_price: String(p.selling_price),
      current_stock: String(p.current_stock),
      reorder_level: String(p.reorder_level),
      expiry_date: p.expiry_date || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        sku: form.sku,
        barcode: form.barcode || undefined,
        category_id: Number(form.category_id),
        supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
        unit_of_measure: form.unit_of_measure,
        selling_price: Number(form.selling_price),
        reorder_level: Number(form.reorder_level),
        expiry_date: form.expiry_date || null,
      };

      if (editingProduct) {
        if (canEditCost) {
          payload.cost_price = Number(form.cost_price);
        }
        await apiClient.patch(`/products/${editingProduct.product_id}`, payload);
      } else {
        payload.cost_price = Number(form.cost_price);
        payload.current_stock = Number(form.current_stock);
        await apiClient.post('/products', payload);
      }

      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to save product.';
      setFormError(msg);
    }
  };

  const handleGenerateBarcode = async (p: Product) => {
    await apiClient.post(`/products/${p.product_id}/generate-barcode`);
    await loadData();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#143058]">
            {isCashier ? 'Price Lookup' : 'Product Catalog'}
          </h1>
          <p className="text-xs text-slate-500">
            Search inventory by name, SKU, or barcode and manage Code 128 labels
          </p>
        </div>

        {canManageCatalog && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setLabelSheetProducts(products.filter((p) => p.is_active))}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              Print Label Sheet
            </button>
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, SKU, or barcode..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.category_id} value={c.category_id}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
            className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
          />
          Low Stock Only
        </label>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">SKU / Barcode</th>
                <th className="px-4 py-3">Category</th>
                {!isCashier && <th className="px-4 py-3">Cost</th>}
                <th className="px-4 py-3">Selling</th>
                <th className="px-4 py-3">Stock</th>
                {canManageCatalog && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Loading products...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No matching products found.
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p.product_id} className={!p.is_active ? 'opacity-50 bg-slate-50' : ''}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      {p.expiry_date && (
                        <p className="text-xs text-slate-500">Exp: {p.expiry_date}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <span className="block font-semibold text-slate-700">{p.sku}</span>
                      <span className="text-slate-500">{p.barcode}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.category_name}</td>
                    {!isCashier && (
                      <td className="px-4 py-3 text-slate-600">
                        ${Number(p.cost_price ?? 0).toFixed(2)}
                      </td>
                    )}
                    <td className="px-4 py-3 font-semibold text-[#143058]">
                      ${Number(p.selling_price).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <StockBadge currentStock={p.current_stock} reorderLevel={p.reorder_level} />
                    </td>
                    {canManageCatalog && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            title="Generate Code 128 Barcode"
                            onClick={() => handleGenerateBarcode(p)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#143058]"
                          >
                            <Barcode className="h-4 w-4" />
                          </button>
                          <button
                            title="Print Single Label"
                            onClick={() => setLabelSheetProducts([p])}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F766E]"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                          <button
                            title="Edit Product"
                            onClick={() => openEditModal(p)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F766E]"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143058]">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">Product Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">SKU</label>
                <input
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Barcode (optional — auto Code 128)
                </label>
                <input
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Category</label>
                <select
                  required
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {categories.map((c) => (
                    <option key={c.category_id} value={c.category_id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Preferred Supplier</label>
                <select
                  value={form.supplier_id}
                  onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="">None</option>
                  {suppliers.map((s) => (
                    <option key={s.supplier_id} value={s.supplier_id}>
                      {s.company_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Cost Price ($) {editingProduct && !canEditCost && '(Read-Only)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={Boolean(editingProduct && !canEditCost)}
                  value={form.cost_price}
                  onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Selling Price ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.selling_price}
                  onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              {!editingProduct && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Initial Stock</label>
                  <input
                    type="number"
                    min="0"
                    value={form.current_stock}
                    onChange={(e) => setForm({ ...form, current_stock: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Reorder Level</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={form.reorder_level}
                  onChange={(e) => setForm({ ...form, reorder_level: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Expiry Date</label>
                <input
                  type="date"
                  value={form.expiry_date}
                  onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="col-span-2 mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {labelSheetProducts && (
        <BarcodeLabelSheet
          products={labelSheetProducts}
          onClose={() => setLabelSheetProducts(null)}
        />
      )}
    </div>
  );
};
