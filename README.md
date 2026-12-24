# RetailFlow: Automated Inventory & Supply Chain Tracking System

**SEng 2206 | Group 03**

RetailFlow is a full-stack retail inventory, barcode Point of Sale (POS), supplier and purchase order management, and sales analytics platform built for local retailers. It is designed with a three-tier layered architecture, strict role-based access control (RBAC), atomic PostgreSQL transactions to prevent overselling, and an immutable audit trail.

---

## Key Features

- **POS Barcode Checkout:** USB/Bluetooth barcode scanner support, webcam/mobile scanning via `html5-qrcode`, manual SKU/name search fallback, real-time oversell prevention, multiple payment methods, discounts, and printable receipts.
- **Product Catalog & Code 128 Labels:** Fast indexed barcode lookup (`< 500 ms`), category and stock-level filtering, automatic internal Code 128 barcode generation, and printable sticker label sheets via `jsbarcode`.
- **Atomic Stock & Inventory Operations:** Row-locked (`FOR UPDATE`) PostgreSQL transactions for sales, direct stock-in, and mandatory-reason stock adjustments (`DAMAGED`, `EXPIRED`, `LOST`, `RETURN`) with a complete stock movement ledger.
- **Suppliers & Partial Purchase Order Receiving:** Supplier directory with average delivery lead-time tracking, draft/sent PO workflows, partial delivery receiving, separate damaged-goods tracking, and perishable expiry updates.
- **Automated Alerts & One-Click Reorder:** Real-time low-stock alerts (guaranteed duplicate-free via partial unique index), near-expiry tracking, and one-click draft PO generation from active alerts.
- **Analytics & Report Exports:** Revenue, gross profit, inventory valuation, daily sales charts (Recharts), top-selling / slow-moving / near-expiry breakdowns, and RFC-4180 CSV and PDF report downloads.
- **RBAC & Immutable Audit Trail:** Four distinct roles (`OWNER`, `INVENTORY_CLERK`, `CASHIER`, `ADMIN`) with server-side `cost_price` redaction for cashiers and a database trigger preventing `UPDATE` or `DELETE` on `audit_logs`.

---

## Screenshots

### POS Barcode Checkout (`CASHIER` / `OWNER`)
![POS Barcode Checkout](docs/screenshots/pos-checkout.jpg)

### Price Lookup (`CASHIER` View with Cost Price Hidden)
![Cashier Price Lookup](docs/screenshots/price-lookup.jpg)

### Product Catalog (`INVENTORY_CLERK` / `OWNER` / `ADMIN`)
![Product Catalog](docs/screenshots/product-catalog.jpg)

### Printable Code 128 Barcode Label Sheet
![Printable Code 128 Barcode Label Sheet](docs/screenshots/barcode-labels.jpg)

### Inventory Operations, Alerts & Stock Movement Ledger
![Inventory Operations and Alerts](docs/screenshots/inventory-ops.jpg)

---

## Architecture & Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`client/`)** | React 18, TypeScript, Vite, Tailwind CSS, Axios, React Router v6, Recharts, `html5-qrcode`, `jsbarcode`, Lucide Icons |
| **Backend (`server/`)** | Node.js 20, Express, TypeScript, `pg` (`pg.Pool`), Zod, `bcryptjs`, `jsonwebtoken`, Helmet, CORS, Nodemailer, PDFKit, `csv-stringify` |
| **Database** | PostgreSQL 16 (11 normalized tables, B-Tree and partial unique indexes, ACID transactions, immutability trigger) |
| **Testing** | Vitest + Supertest (unit, API integration, and concurrent oversell tests) |
| **Deployment** | Docker + Docker Compose (`web_proxy`, `api_server`, `postgres_db`, `db_backup`) and Render Blueprint (`render.yaml`) |

### Backend Layering
`routes` -> `middleware` -> `controllers` -> `services` -> `db` (parameterized SQL)

---

## Seeded Role Accounts

The database seed (`server/db/seeds/demo_shop.sql`) provisions four role-based accounts for demonstration. Credentials are configured during seeding (`server/db/runMigrations.ts`):

| Role | Username | Email | Landing Module |
| :--- | :--- | :--- | :--- |
| **Owner** | `owner` | `owner@localshop.com` | Dashboard & Analytics |
| **Inventory Clerk** | `clerk` | `clerk@localshop.com` | Product Catalog |
| **Cashier** | `cashier` | `cashier@localshop.com` | POS Checkout |
| **Admin** | `admin` | `admin@localshop.com` | Users & Audit Logs |

---

## Getting Started

### Option 1: Docker Compose (Recommended)

1. Copy `.env.example` to `.env` (optional; defaults are configured in `docker-compose.yml`).
2. Build and start all four containers (`postgres_db`, `api_server`, `web_proxy`, `db_backup`):
   ```bash
   docker compose up --build -d
   ```
3. Open **http://localhost** in your browser. Database migrations and demo seed data run idempotently on `api_server` startup.

### Option 2: Render Blueprint Deployment

1. Push this repository to GitHub.
2. In the Render Dashboard, open **New -> Blueprint**, select the repository, and apply `render.yaml` to provision `retail-inventory-db` (PostgreSQL 16), `retailflow-api` (Node Web Service), and `retailflow-web` (Static Site).

### Option 3: Local Development (`npm run dev`)

**Prerequisites:** Node.js 20+ and PostgreSQL 16.

1. **Backend (`server/`):**
   ```bash
   cd server
   cp ../.env.example .env
   npm install
   npm run migrate
   npm run dev
   ```
   The API listens on `http://localhost:4000`.

2. **Frontend (`client/`):**
   ```bash
   cd client
   npm install
   npm run dev
   ```
   The SPA runs on `http://localhost:5173` and proxies `/api` requests to port `4000`.

---

## Automated Tests

With PostgreSQL 16 running and `DATABASE_URL` configured:

```bash
cd server
npm test
```

Test coverage across `server/tests/`:
- `unit.test.ts`: Cart subtotal and discount math, gross profit calculation, internal Code 128 barcode formatting, PO state transitions, and RBAC helpers.
- `api.integration.test.ts`: JWT authentication, `CASHIER` `403` and `cost_price` redaction, indexed barcode lookup (`< 500 ms`), mandatory adjustment reason validation, alert-to-PO creation, partial PO receipt with damaged goods exclusion, and CSV/PDF export headers.
- `stockTx.test.ts`: Simultaneous `POST /api/sales` race condition on the last remaining unit (verifies one `201` sale, one `409 Conflict`, final stock of `0`, and a single `OPEN` low-stock alert).
