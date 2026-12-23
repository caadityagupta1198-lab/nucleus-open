# Nucleus Open

An open-source (MIT) full-stack **B2B Trade, Procurement, Purchase Order, Accounts Payable/Receivable, Banking & Zoho Books ERP** built for Indian MSMEs, commodity traders, wholesale distributors, and mid-size manufacturers.

Built with **React 19 + Vite + Vanilla CSS** on the frontend and **Node.js 22 + Express 5 + PostgreSQL (Neon) / SQLite (`node:sqlite`)** on the backend.

## Documentation

- **Complete System & Product Documentation:** [docs/SYSTEM_DOCUMENTATION.md](./docs/SYSTEM_DOCUMENTATION.md) — architecture diagrams, 12-step lifecycle, all modules & routes, 6 real-world use cases, 23 database tables, environment variables, REST API endpoints, and commercial launch checklist.
- **Sales & Go-To-Market (GTM) Kit:** [docs/SALES_AND_GTM_KIT.md](./docs/SALES_AND_GTM_KIT.md) — positioning, pricing tiers (INR), landing page copy, 10-slide pitch deck outline, outreach templates, 15-minute live demo script, objection handling, and 7-day client onboarding SOP.
- **In-App End-User Guide:** Available inside the running app at `/guide`.

## Key Modules

- **Authentication (`/` · `/login`):**
  - `+91` Phone OTP sign-in (Twilio live SMS when configured; demo OTP toggleable via `DISABLE_DEMO_OTP=true`)
  - Email/Password login & account registration (`scrypt` salted password hashing + `HttpOnly` DB-backed sessions)
  - Optional 1-click Demo Workspace (toggleable via `DISABLE_DEMO_LOGIN=true`)
- **Users & Network:**
  - **Onboarding & KYC** (`/users/onboarding`) — GSTIN/PAN/IFSC validation, beneficiary bank setup, persistent KYC PDF/image uploads, approve/reject queue
  - **Customers & Vendors** (`/catalog/parties`) — directory with GSTIN, credit limits, payment terms & trade volume
- **Catalogue & Procurement:**
  - **Products & SKUs** (`/catalog/skus`) — HSN codes, quality specs, GST %, stock levels & reorder alerts
  - **RFQs & Reverse Auctions** (`/purchases/auctions`) — L1 vendor ranking, ceiling savings & 1-click **Award → Auto-create PO**
- **Sales:**
  - **Purchase Orders** (`/sales/purchase-orders`) — dual PO#, 3-decimal INR totals, `Bill To`/`Ship To` previews, lifecycle drawer, Invoice & Dispatch creation, CSV export, print view
  - **Invoices** (`/sales/invoices`) — receivables tracking, KPI summary & status tabs
  - **Deal Settings** (`/sales/deal-settings`) — 5 tabs: Company & Bank, 7 Numbering Series, Trade/GST/TDS/Approval Thresholds, Zoho & Workspace Links, Data & Security
- **Purchases & Logistics:**
  - **Purchase Bills** (`/purchases/bills`) — persistent PDF/PNG/JPG/WEBP uploads (≤5 MB stored in DB), live GST & TDS (`194Q`/`194C`/`194J`) calculation, balance due, Zoho CSV export
  - **Vendor Payouts** (`/purchases/payments`) — NEFT/RTGS/IMPS/UPI payout execution, auto-settlement of Payment Requests & Bills, **Corporate Bank Bulk Payout CSV** export
  - **Shipping & Challans** (`/shipping`) — FTL dispatch tracking, vehicle/driver details & delivery status
- **Accounts, Cashflow & Insights:**
  - **Payment Requests** (`/accounts/payment-requests`) — 10-stage approval queue, pendencies counter, credits/advances, sticky actions & CSV export
  - **Transactions** (`/accounts/transactions`) — bank ledger with deposit/withdrawal & review status controls
  - **Customer Payments** (`/cashflow/customer-payments`) — receipt recording & real open-invoice reconciliation drawer
  - **Insights** (`/insights`) & **Conversations** (`/conversations`)
- **Integrations & Banking Hub:**
  - **Tools & API Hub** (`/integrations`) — 13 cloud/DB/ERP/comms/docs integrations paired with free/open-source options, live Slack webhook test & activity logs
  - **Zoho Books Sync** (`/integrations/zoho`) — live connection test, 5 Zoho-ready CSV exports (`contacts`, `items`, `bills`, `invoices`, `payments`) & ID mapping table
  - **Bank Modules** (`/integrations/bank`) — multi-bank corporate account master & Bank Statement CSV auto-matcher (duplicate UTR skipping)

## Quick Start (Local)

Requires **Node.js 22+**.

```bash
npm install
npm run dev
```

- Web UI: `http://localhost:5173`
- API Server: `http://localhost:3001`
- Local DB: `./data/nucleus.db` (auto-created on first start; clean slate by default unless `SEED_DEMO_DATA=true`)

## Production / Self-Hosting

```bash
npm run build
npm start
```

### Docker

```bash
docker build -t nucleus-open .
docker run -p 3001:3001 -e DATABASE_URL="postgresql://..." nucleus-open
```

## Permanent Free Cloud Database (PostgreSQL)

On Render's free tier (no Persistent Disk), local SQLite resets whenever the container restarts. To keep your data and uploaded bill/KYC PDFs permanently for free:

1. Create a free PostgreSQL database on **Neon** (`https://neon.tech`) or **Supabase** (`https://supabase.com`).
2. Copy the PostgreSQL connection string (`postgresql://...`).
3. In Render → **Environment**, add `DATABASE_URL` = your connection string.
4. Click **Save Changes** — Render redeploys and **Nucleus Open** automatically connects via IPv4-first TLS PostgreSQL with retry backoff and creates all **23 tables**.

Check **Sales → Deal Settings → Data & Security** (or `GET /api/health`) to confirm **`PostgreSQL`**.

## License

MIT — see [LICENSE](./LICENSE).
