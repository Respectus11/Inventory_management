# Automated Inventory & Supply Chain Tracking System for Local Retailers (SEng 2206 — Group 03)

Full-stack retail inventory, barcode POS, supplier & purchase order lifecycle, and analytics application built with **React 18 + TypeScript + Tailwind CSS**, **Node.js 20 + Express + TypeScript**, and **PostgreSQL 16** (11 normalized tables).

---

## Demo Login Accounts

All seeded accounts use password: **`Password123!`**

| Role | Username | Email | Landing Module |
| :--- | :--- | :--- | :--- |
| **Owner** | `owner` | `owner@localshop.com` | Dashboard & Analytics |
| **Inventory Clerk** | `clerk` | `clerk@localshop.com` | Product Catalog |
| **Cashier** | `cashier` | `cashier@localshop.com` | POS Checkout |
| **Admin** | `admin` | `admin@localshop.com` | Users & Audit Logs |

---

## Option A: Docker Compose (Recommended for Production / Demo)

1. Copy `.env.example` to `.env` (optional; defaults are provided in `docker-compose.yml`).
2. Start all 4 containers (`postgres_db`, `api_server`, `web_proxy`, `db_backup`):
   ```bash
   docker compose up --build
   ```
3. Open **http://localhost** in your browser. Migrations and demo seed data run idempotently on `api_server` startup.

---

## Option B: Local Development (`npm run dev`)

### Prerequisites
- Node.js 20+
- PostgreSQL 16 running locally (or `docker compose up -d postgres_db`)

### 1. Backend (`server/`)
```bash
cd server
cp ../.env.example .env   # Adjust DATABASE_URL if needed
npm install
npm run migrate           # Runs 001_schema.sql, 002_indexes.sql, and demo_shop.sql
npm run dev               # Starts Express API on http://localhost:4000
```

### 2. Frontend (`client/`)
```bash
cd client
npm install
npm run dev               # Starts Vite dev server on http://localhost:5173
```

---

## Running Automated Tests

Ensure PostgreSQL 16 is running and `DATABASE_URL` is configured in `server/.env` (or environment):

```bash
cd server
npm test
```

Test suites:
- `tests/unit.test.ts` — Cart math, gross profit, Code 128 barcode formatting, PO state transitions, RBAC checks.
- `tests/api.integration.test.ts` — JWT auth, `CASHIER` `403` & `cost_price` hiding, `<500ms` barcode lookup, mandatory adjustment reason, PO creation from alert, partial PO receipt + damaged goods, CSV/PDF export.
- `tests/stockTx.test.ts` — Simultaneous `POST /api/sales` race condition on last remaining unit (`201` vs `409 Conflict`, stock = `0`, single `OPEN` alert).

---

## Live Presentation Demo Script

1. **POS Checkout (`cashier`)**: Log in as `cashier`. Scan or enter barcode `6001001001015` (Cooking Oil 1L) or search by name. Try increasing quantity past available stock to show the red oversell guard. Complete a sale and print the receipt. Verify navigating to `/analytics` shows **Access Denied**.
2. **Product Catalog & Barcodes (`clerk`)**: Log in as `clerk`. Notice `cost_price` is read-only. Create a new local product and click **Generate Code 128** + **Print Label Sheet**.
3. **Partial PO Receiving (`clerk`)**: Open **Suppliers & POs → Receive Supplier Delivery**, select **`#PO1042`** (Rift Valley Wholesale), enter partial `received_now` and `damaged_now` quantities plus an expiry date, and confirm receipt. Verify good units increment stock while damaged units are tracked separately and the PO moves to `PARTIALLY_RECEIVED`.
4. **Analytics & One-Click Reorder (`owner`)**: Log in as `owner`. View KPIs, Weekly Sales Bar Chart, Near-Expiry & Slow-Moving tabs, click **Reorder** on an active Low-Stock Alert to generate a draft PO, and export both **CSV** and **PDF** reports.
5. **Users & Immutable Audit Trail (`admin`)**: Log in as `admin`. Toggle a user's active status or role and inspect the immutable `audit_logs` table.
