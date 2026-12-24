import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/authGuard.js';
import * as authCtrl from '../controllers/authCtrl.js';
import * as userCtrl from '../controllers/userCtrl.js';
import * as productCtrl from '../controllers/productCtrl.js';
import * as salesCtrl from '../controllers/salesCtrl.js';
import * as inventoryCtrl from '../controllers/inventoryCtrl.js';
import * as supplierCtrl from '../controllers/supplierCtrl.js';
import * as poCtrl from '../controllers/poCtrl.js';
import * as analyticsCtrl from '../controllers/analyticsCtrl.js';

const router = Router();

// Health check
router.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'inventory-system-api' });
});

// Auth
router.post('/auth/login', authCtrl.login);
router.get('/auth/me', authenticate, authCtrl.getMe);

// Users & Audit Logs (OWNER, ADMIN)
router.get('/users', authenticate, requireRole('OWNER', 'ADMIN'), userCtrl.listUsers);
router.post('/users', authenticate, requireRole('OWNER', 'ADMIN'), userCtrl.createUser);
router.patch('/users/:id', authenticate, requireRole('OWNER', 'ADMIN'), userCtrl.updateUser);
router.get('/audit-logs', authenticate, requireRole('OWNER', 'ADMIN'), userCtrl.listAuditLogs);

// Categories & Products
router.get('/categories', authenticate, productCtrl.listCategories);
router.get('/products', authenticate, productCtrl.listProducts);
router.get('/products/barcode/:code', authenticate, productCtrl.getProductByBarcode);
router.post('/products', authenticate, requireRole('OWNER', 'ADMIN', 'INVENTORY_CLERK'), productCtrl.createProduct);
router.patch('/products/:id', authenticate, requireRole('OWNER', 'ADMIN', 'INVENTORY_CLERK'), productCtrl.updateProduct);
router.patch(
  '/products/:id/deactivate',
  authenticate,
  requireRole('OWNER', 'ADMIN', 'INVENTORY_CLERK'),
  productCtrl.deactivateProduct
);
router.post(
  '/products/:id/generate-barcode',
  authenticate,
  requireRole('OWNER', 'ADMIN', 'INVENTORY_CLERK'),
  productCtrl.generateBarcodeForProduct
);

// Sales & POS
router.post('/sales', authenticate, requireRole('CASHIER', 'OWNER'), salesCtrl.createSale);
router.get('/sales', authenticate, salesCtrl.listSales);
router.get('/sales/:id', authenticate, salesCtrl.getSaleById);

// Inventory Operations & Alerts
router.post(
  '/inventory/stock-in',
  authenticate,
  requireRole('INVENTORY_CLERK', 'OWNER'),
  inventoryCtrl.stockIn
);
router.post(
  '/inventory/adjustments',
  authenticate,
  requireRole('INVENTORY_CLERK', 'OWNER'),
  inventoryCtrl.adjustStock
);
router.get(
  '/inventory/movements',
  authenticate,
  requireRole('INVENTORY_CLERK', 'OWNER', 'ADMIN'),
  inventoryCtrl.listMovements
);
router.get(
  '/alerts',
  authenticate,
  requireRole('INVENTORY_CLERK', 'OWNER', 'ADMIN'),
  inventoryCtrl.listAlerts
);
router.post(
  '/alerts/:alertId/create-po',
  authenticate,
  requireRole('INVENTORY_CLERK', 'OWNER', 'ADMIN'),
  poCtrl.createPOFromAlert
);

// Suppliers
router.get(
  '/suppliers',
  authenticate,
  requireRole('OWNER', 'ADMIN', 'INVENTORY_CLERK'),
  supplierCtrl.listSuppliers
);
router.post('/suppliers', authenticate, requireRole('OWNER', 'ADMIN'), supplierCtrl.createSupplier);
router.patch('/suppliers/:id', authenticate, requireRole('OWNER', 'ADMIN'), supplierCtrl.updateSupplier);
router.get(
  '/suppliers/:id/history',
  authenticate,
  requireRole('OWNER', 'ADMIN', 'INVENTORY_CLERK'),
  supplierCtrl.getSupplierHistory
);

// Purchase Orders
router.get(
  '/purchase-orders',
  authenticate,
  requireRole('OWNER', 'ADMIN', 'INVENTORY_CLERK'),
  poCtrl.listPurchaseOrders
);
router.post(
  '/purchase-orders',
  authenticate,
  requireRole('OWNER', 'ADMIN', 'INVENTORY_CLERK'),
  poCtrl.createPurchaseOrder
);
router.patch(
  '/purchase-orders/:id/status',
  authenticate,
  requireRole('OWNER', 'ADMIN', 'INVENTORY_CLERK'),
  poCtrl.changePOStatus
);
router.post(
  '/purchase-orders/:id/receive',
  authenticate,
  requireRole('INVENTORY_CLERK', 'OWNER'),
  poCtrl.receivePO
);

// Analytics & Exports (OWNER, ADMIN)
router.get('/analytics/dashboard', authenticate, requireRole('OWNER', 'ADMIN'), analyticsCtrl.dashboardAnalytics);
router.get('/analytics/products', authenticate, requireRole('OWNER', 'ADMIN'), analyticsCtrl.productAnalytics);
router.get('/analytics/export', authenticate, requireRole('OWNER', 'ADMIN'), analyticsCtrl.exportReport);

export default router;
