import React from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import { Receipt } from '../services/apiClient';

interface ReceiptModalProps {
  receipt: Receipt | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ receipt, onClose }) => {
  if (!receipt) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="no-print mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-emerald-700 font-semibold">
            <CheckCircle2 className="h-5 w-5" />
            <span>Sale Completed</span>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/50 p-4 font-mono text-xs text-slate-800">
          <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
            <p className="text-sm font-bold text-[#143058]">RETAILFLOW LOCAL MART</p>
            <p>Receipt #{receipt.receipt_number}</p>
            <p>{new Date(receipt.created_at).toLocaleString()}</p>
            <p>Cashier: {receipt.cashier_name}</p>
          </div>

          <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3 mb-3">
            {receipt.items.map((item) => (
              <div key={item.product_id} className="flex justify-between gap-2">
                <span className="truncate">
                  {item.name} x{item.quantity}
                </span>
                <span className="shrink-0">${Number(item.subtotal).toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>${Number(receipt.subtotal).toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Discount</span>
              <span>-${Number(receipt.discount_amount).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-slate-950 pt-1 border-t border-slate-300">
              <span>TOTAL ({receipt.payment_method})</span>
              <span>${Number(receipt.total_amount).toFixed(2)}</span>
            </div>
          </div>

          <p className="mt-4 text-center text-[11px] text-slate-500">Thank you for shopping with us!</p>
        </div>

        <div className="no-print mt-5 flex justify-end gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
          >
            <Printer className="h-4 w-4" />
            Print Receipt
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            New Sale
          </button>
        </div>
      </div>
    </div>
  );
};
