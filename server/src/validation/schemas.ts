import { z } from 'zod';

export const ROLES = ['OWNER', 'INVENTORY_CLERK', 'CASHIER', 'ADMIN'] as const;
export const PAYMENT_METHODS = ['CASH', 'CARD', 'MOBILE_PAYMENT', 'BANK_TRANSFER'] as const;
export const ADJUSTMENT_TYPES = ['DAMAGED', 'EXPIRED', 'LOST', 'RETURN'] as const;
export const PO_STATUSES = ['DRAFT', 'SENT', 'PARTIALLY_RECEIVED', 'COMPLETED', 'CANCELLED'] as const;

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const createUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  username: z.string().trim().min(3).max(60),
  email: z.string().trim().email().max(150),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(ROLES),
});

export const updateUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(ROLES).optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(8).optional(),
});

export const createProductSchema = z.object({
  category_id: z.coerce.number().int().positive(),
  supplier_id: z.coerce.number().int().positive().nullable().optional(),
  sku: z.string().trim().min(1).max(50),
  barcode: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(160),
  unit_of_measure: z.string().trim().min(1).max(30).default('piece'),
  cost_price: z.coerce.number().min(0),
  selling_price: z.coerce.number().min(0),
  current_stock: z.coerce.number().int().min(0).default(0),
  reorder_level: z.coerce.number().int().min(0).default(10),
  expiry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export const updateProductSchema = z.object({
  category_id: z.coerce.number().int().positive().optional(),
  supplier_id: z.coerce.number().int().positive().nullable().optional(),
  sku: z.string().trim().min(1).max(50).optional(),
  barcode: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  unit_of_measure: z.string().trim().min(1).max(30).optional(),
  cost_price: z.coerce.number().min(0).optional(),
  selling_price: z.coerce.number().min(0).optional(),
  reorder_level: z.coerce.number().int().min(0).optional(),
  expiry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  is_active: z.boolean().optional(),
});

export const createSaleSchema = z.object({
  items: z
    .array(
      z.object({
        product_id: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .min(1, 'At least one item is required'),
  discount_amount: z.coerce.number().min(0).default(0),
  payment_method: z.enum(PAYMENT_METHODS),
});

export const stockInSchema = z.object({
  product_id: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive(),
  reason: z.string().trim().min(1, 'Reason is required').max(500).default('Direct stock intake'),
});

export const adjustmentSchema = z.object({
  product_id: z.coerce.number().int().positive(),
  adjustment_type: z.enum(ADJUSTMENT_TYPES),
  quantity: z.coerce.number().int().positive(),
  reason: z.string().trim().min(1, 'A non-empty reason is required for stock adjustments').max(500),
});

export const supplierSchema = z.object({
  company_name: z.string().trim().min(1).max(150),
  contact_name: z.string().trim().max(120).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email().max(150).nullable().optional().or(z.literal('')),
  address: z.string().trim().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
});

export const createPOSchema = z.object({
  supplier_id: z.coerce.number().int().positive(),
  notes: z.string().trim().max(1000).nullable().optional(),
  status: z.enum(['DRAFT', 'SENT']).default('DRAFT'),
  items: z
    .array(
      z.object({
        product_id: z.coerce.number().int().positive(),
        ordered_qty: z.coerce.number().int().positive(),
        unit_cost: z.coerce.number().min(0),
      })
    )
    .min(1, 'At least one PO line item is required'),
});

export const updatePOStatusSchema = z.object({
  status: z.enum(['SENT', 'CANCELLED']),
});

export const receivePOSchema = z.object({
  items: z
    .array(
      z.object({
        po_item_id: z.coerce.number().int().positive(),
        received_now: z.coerce.number().int().min(0),
        damaged_now: z.coerce.number().int().min(0).default(0),
        expiry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      })
    )
    .min(1, 'At least one item receipt line is required'),
});
