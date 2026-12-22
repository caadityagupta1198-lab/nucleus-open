# Nucleus Open

An open-source (MIT) full-stack B2B **Purchase Orders & Agri-Commodity Trade SaaS** workspace inspired by Nucleus (`nucleus.poshn.app`).

Built with **React 19 + Vite + Vanilla CSS** on the frontend and **Node.js + Express + native SQLite (`node:sqlite`)** on the backend — zero external database server required.

## Key Features

- **Authentication**:
  - Faithful split-screen login matching the `nucleus` brand palette (`#623922` espresso brown + `#f59e0b` amber)
  - `+91` Phone Number + OTP sign-in (demo OTP returned inline for self-hosted testing; swap in Twilio/MSG91 for live SMS)
  - Email/Password login & account registration (`scrypt` password hashing + HTTP-only cookie sessions stored in SQLite)
  - 1-click Demo Workspace (`demo@nucleus-open.local` / `nucleus123`)
- **Purchase Orders (`/sales/purchase-orders`)**:
  - KPI strip (Active Trade Value, Open Fulfillment, Pending Approval, Delivered MT)
  - Live status tabs (`Draft`, `Pending Approval`, `Confirmed`, `In Transit`, `Delivered`, `Cancelled`)
  - Search, category, deal type filters, sorting, and real **CSV export**
  - Dynamic **Create / Edit PO** modal with SKU autofill and real-time GST calculations
  - **Slide-over Detail Drawer** with status transitions, activity timeline, internal notes, **Create Invoice**, **Record Dispatch / Challan**, and print layout
- **Connected Modules**:
  - **Invoices & Receivables** (`/sales/invoices`)
  - **Reverse Auctions** (`/purchases/auctions`) — competitive vendor bids with 1-click **Award → Auto-create PO**
  - **Shipping & Challans** (`/shipping`)
  - **SKUs & Stocks** (`/catalog/skus`)
  - **Parties & Buyers** (`/catalog/parties`)
  - **Trade Insights** (`/insights`)
  - **Conversations** (`/conversations`)
  - **Deal Settings** (`/sales/deal-settings`)

## Quick Start

Requires **Node.js 22+**.

```bash
npm install
npm run dev
```

- Web UI: `http://localhost:5173`
- API Server: `http://localhost:3001`
- SQLite DB: `./data/nucleus.db` (auto-created and seeded on first start)

## Production / Self-Hosting

```bash
npm run build
npm start
```

Express serves both the REST API and the compiled frontend on `http://localhost:3001`.

### Docker

```bash
docker build -t nucleus-open .
docker run -p 3001:3001 -v $(pwd)/data:/app/data nucleus-open
```

## License

MIT — see [LICENSE](./LICENSE).
