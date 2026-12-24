import { describe, expect, it } from 'vitest';
import {
  calculateCartTotals,
  generateInternalBarcode,
  isValidPOStatusTransition,
} from '../src/services/stockTxSvc.js';
import { hasRole } from '../src/middleware/authGuard.js';

describe('Unit Tests: Business Math, Barcodes, PO Transitions & RBAC', () => {
  it('calculates cart subtotal, clamped discount, total, and estimated gross profit accurately', () => {
    const totals = calculateCartTotals(
      [
        { unit_price: 3.25, unit_cost: 2.4, quantity: 2 }, // 6.50 rev, 4.80 cost
        { unit_price: 1.1, unit_cost: 0.65, quantity: 3 }, // 3.30 rev, 1.95 cost
      ],
      1.0
    );

    expect(totals.subtotal).toBe(9.8);
    expect(totals.discount_amount).toBe(1.0);
    expect(totals.total_amount).toBe(8.8);
    expect(totals.estimated_profit).toBe(2.05);
  });

  it('clamps discount so total_amount never becomes negative', () => {
    const totals = calculateCartTotals([{ unit_price: 2.0, unit_cost: 1.0, quantity: 1 }], 50);
    expect(totals.discount_amount).toBe(2.0);
    expect(totals.total_amount).toBe(0);
  });

  it('generates deterministic Code 128 internal barcodes with LOC prefix and check digits', () => {
    const b1 = generateInternalBarcode(1);
    const b42 = generateInternalBarcode(42);
    expect(b1).toMatch(/^LOC\d{9}$/);
    expect(b42).toMatch(/^LOC\d{9}$/);
    expect(b1).not.toBe(b42);
  });

  it('validates Purchase Order state transitions', () => {
    expect(isValidPOStatusTransition('DRAFT', 'SENT')).toBe(true);
    expect(isValidPOStatusTransition('DRAFT', 'CANCELLED')).toBe(true);
    expect(isValidPOStatusTransition('SENT', 'CANCELLED', 0)).toBe(true);
    expect(isValidPOStatusTransition('SENT', 'CANCELLED', 5)).toBe(false);
    expect(isValidPOStatusTransition('COMPLETED', 'SENT')).toBe(false);
  });

  it('enforces RBAC role membership checks', () => {
    expect(hasRole('CASHIER', ['CASHIER', 'OWNER'])).toBe(true);
    expect(hasRole('CASHIER', ['OWNER', 'ADMIN'])).toBe(false);
    expect(hasRole('INVENTORY_CLERK', ['OWNER', 'ADMIN', 'INVENTORY_CLERK'])).toBe(true);
  });
});
