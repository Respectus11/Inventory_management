import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { Printer, X } from 'lucide-react';
import { Product } from '../services/apiClient';

interface BarcodeLabelSheetProps {
  products: Product[];
  onClose: () => void;
}

const BarcodeSvg: React.FC<{ value: string }> = ({ value }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (svgRef.current && value) {
      try {
        JsBarcode(svgRef.current, value, {
          format: 'CODE128',
          width: 1.5,
          height: 44,
          displayValue: true,
          fontSize: 11,
          margin: 4,
        });
      } catch {
        // Ignore invalid barcode render
      }
    }
  }, [value]);

  return <svg ref={svgRef} className="mx-auto max-w-full" />;
};

export const BarcodeLabelSheet: React.FC<BarcodeLabelSheetProps> = ({ products, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="no-print mb-5 flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#143058]">Printable Code 128 Barcode Label Sheet</h2>
            <p className="text-xs text-slate-500">
              {products.length} product label(s) ready for thermal or A4 sticker printing
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
            >
              <Printer className="h-4 w-4" />
              Print Labels
            </button>
            <button
              onClick={onClose}
              className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {products.map((p) => (
            <div
              key={p.product_id}
              className="flex flex-col items-center justify-between rounded-lg border border-slate-300 p-3 text-center"
            >
              <p className="text-xs font-bold text-slate-900 line-clamp-1">{p.name}</p>
              <p className="text-[11px] text-slate-500">
                {p.sku} • ${Number(p.selling_price).toFixed(2)}
              </p>
              <BarcodeSvg value={p.barcode} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
