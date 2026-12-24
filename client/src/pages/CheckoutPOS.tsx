import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Camera,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { apiClient, Product, Receipt } from '../services/apiClient';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { ReceiptModal } from '../components/ReceiptModal';

interface CartItem {
  product: Product;
  quantity: number;
}

const PAYMENT_OPTIONS: Array<{ value: Receipt['payment_method']; label: string }> = [
  { value: 'CASH', label: 'Cash' },
  { value: 'CARD', label: 'Card' },
  { value: 'MOBILE_PAYMENT', label: 'Mobile Payment' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
];

export const CheckoutPOS: React.FC = () => {
  const [barcodeInput, setBarcodeInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<Receipt['payment_method']>('CASH');
  const [discount, setDiscount] = useState('0');
  const [scanError, setScanError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const barcodeRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    barcodeRef.current?.focus();
  }, [receipt]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      apiClient
        .get<{ products: Product[] }>('/products', {
          params: { search: searchQuery.trim(), active: 'true' },
        })
        .then((res) => setSearchResults(res.data.products.slice(0, 8)))
        .catch(() => setSearchResults([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const addProductToCart = (product: Product) => {
    setScanError(null);
    setCheckoutError(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.product.product_id === product.product_id);
      if (existing) {
        return prev.map((c) =>
          c.product.product_id === product.product_id
            ? { ...c, product, quantity: c.quantity + 1 }
            : c
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const lookupBarcode = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setScanError(null);
    try {
      const res = await apiClient.get<{ product: Product }>(
        `/products/barcode/${encodeURIComponent(trimmed)}`
      );
      addProductToCart(res.data.product);
      setBarcodeInput('');
    } catch {
      setScanError(`Product not found for barcode "${trimmed}". Use manual search below.`);
    } finally {
      barcodeRef.current?.focus();
    }
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    lookupBarcode(barcodeInput);
  };

  const updateQty = (productId: number, delta: number) => {
    setCheckoutError(null);
    setCart((prev) =>
      prev
        .map((c) =>
          c.product.product_id === productId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const removeItem = (productId: number) => {
    setCart((prev) => prev.filter((c) => c.product.product_id !== productId));
  };

  const hasOversell = cart.some((c) => c.quantity > c.product.current_stock);
  const rawSubtotal = cart.reduce(
    (sum, c) => sum + Number(c.product.selling_price) * c.quantity,
    0
  );
  const discountNum = Math.max(0, Number(discount) || 0);
  const grandTotal = Math.max(0, rawSubtotal - discountNum);

  const handleCompleteSale = async () => {
    if (cart.length === 0 || hasOversell) return;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      const res = await apiClient.post<{ sale: Receipt }>('/sales', {
        items: cart.map((c) => ({
          product_id: c.product.product_id,
          quantity: c.quantity,
        })),
        discount_amount: discountNum,
        payment_method: paymentMethod,
      });
      setReceipt(res.data.sale);
      setCart([]);
      setDiscount('0');
      setSearchQuery('');
      setSearchResults([]);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Could not complete sale.';
      setCheckoutError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Left: Scanner, Search & Cart */}
      <div className="space-y-4 lg:col-span-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h1 className="mb-4 text-lg font-bold text-[#143058]">POS Barcode Checkout</h1>

          <form onSubmit={handleBarcodeSubmit} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Barcode className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
              <input
                ref={barcodeRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode or type code (e.g. 6001001001015) and press Enter..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-10 pr-3 text-sm focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#143058] px-4 py-2 text-sm font-medium text-white hover:bg-[#1e4378]"
            >
              Add Barcode
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
            >
              <Camera className="h-4 w-4" />
              Camera Scan
            </button>
          </form>

          {scanError && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
              {scanError}
            </div>
          )}

          {/* Manual Product Search Fallback */}
          <div className="mt-4">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Manual lookup by product name or SKU..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
            </div>
            {searchResults.length > 0 && (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {searchResults.map((p) => (
                  <button
                    key={p.product_id}
                    type="button"
                    onClick={() => {
                      addProductToCart(p);
                      setSearchQuery('');
                      setSearchResults([]);
                    }}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-2.5 text-left text-xs hover:border-[#0F766E] hover:bg-teal-50/40"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-slate-500">
                        {p.sku} • Stock: {p.current_stock}
                      </p>
                    </div>
                    <span className="font-bold text-[#0F766E]">
                      ${Number(p.selling_price).toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Cart Table */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2 font-semibold text-[#143058]">
              <ShoppingCart className="h-4 w-4 text-[#0F766E]" />
              <span>Current Cart ({cart.reduce((s, c) => s + c.quantity, 0)} items)</span>
            </div>
            {cart.length > 0 && (
              <button
                onClick={() => setCart([])}
                className="text-xs font-medium text-red-600 hover:underline"
              >
                Clear Cart
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Scan a barcode or search for a product to start a sale.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Quantity</th>
                    <th className="px-4 py-3">Subtotal</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cart.map(({ product, quantity }) => {
                    const oversell = quantity > product.current_stock;
                    return (
                      <tr key={product.product_id} className={oversell ? 'bg-red-50' : ''}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{product.name}</p>
                          <p className="text-xs text-slate-500">
                            Available: {product.current_stock} {product.unit_of_measure}
                          </p>
                          {oversell && (
                            <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Exceeds remaining stock ({product.current_stock})
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">${Number(product.selling_price).toFixed(2)}</td>
                        <td className="px-4 py-3">
                          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-2 py-1">
                            <button
                              type="button"
                              onClick={() => updateQty(product.product_id, -1)}
                              className="text-slate-600 hover:text-slate-900"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[20px] text-center font-semibold">{quantity}</span>
                            <button
                              type="button"
                              onClick={() => updateQty(product.product_id, 1)}
                              className="text-slate-600 hover:text-slate-900"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          ${(Number(product.selling_price) * quantity).toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => removeItem(product.product_id)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Right: Payment & Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm h-fit space-y-5">
        <h2 className="text-base font-bold text-[#143058]">Payment Summary</h2>

        <div>
          <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
            Payment Method
          </label>
          <div className="grid grid-cols-2 gap-2">
            {PAYMENT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPaymentMethod(opt.value)}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  paymentMethod === opt.value
                    ? 'border-[#0F766E] bg-teal-50 text-[#0F766E]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">
            Discount ($)
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-4 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span>${rawSubtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Discount</span>
            <span>-${discountNum.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-lg font-bold text-[#143058] pt-2 border-t border-slate-200">
            <span>Grand Total</span>
            <span>${grandTotal.toFixed(2)}</span>
          </div>
        </div>

        {checkoutError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            {checkoutError}
          </div>
        )}

        <button
          type="button"
          disabled={cart.length === 0 || hasOversell || submitting}
          onClick={handleCompleteSale}
          className="w-full rounded-lg bg-[#0F766E] py-3 text-sm font-bold text-white transition hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {submitting ? 'Processing Sale...' : 'Complete Sale & Print Receipt'}
        </button>
      </div>

      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={lookupBarcode}
      />

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};
