import React from 'react';

interface StockBadgeProps {
  currentStock: number;
  reorderLevel: number;
}

export const StockBadge: React.FC<StockBadgeProps> = ({ currentStock, reorderLevel }) => {
  if (currentStock <= 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700 border border-red-200">
        Out of Stock (0)
      </span>
    );
  }
  if (currentStock <= reorderLevel) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
        Low Stock ({currentStock})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200">
      In Stock ({currentStock})
    </span>
  );
};
