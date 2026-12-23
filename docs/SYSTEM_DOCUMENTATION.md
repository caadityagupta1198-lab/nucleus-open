# Nucleus Open — Complete System & Product Documentation

> **Live Deployment:** `https://project-jarvis-ihnf.onrender.com`  
> **Source Repository:** `https://github.com/caadityagupta1198-lab/nucleus-open`  
> **License:** MIT (Open Source)  
> **Stack:** React 19 · Vite · Vanilla CSS · Node.js 22 · Express 5 · PostgreSQL (Neon) / SQLite fallback

---

## 1. Executive Summary

**Nucleus Open** is a full-stack, self-hosted **B2B Trade, Procurement, Purchase Order, Accounts Payable/Receivable, and Banking Operations ERP** built specifically for **Indian MSMEs, commodity traders, wholesale distributors, food processors, and mid-size manufacturers**.

It replaces scattered Excel spreadsheets, WhatsApp approval threads, email PDFs, and manual bank reconciliation with one connected, auditable web workspace — complete with **GST/TDS calculations**, **KYC onboarding**, **PDF/image bill uploads stored permanently in PostgreSQL**, **bulk corporate bank payout CSV generation**, **bank statement auto-matching**, and **Zoho Books mapping & export**.

### Why It Stands Out
- **Zero Per-Seat Vendor Lock-In:** 100% open-source MIT codebase — deploy dedicated instances for yourself or each enterprise client.
- **Zero-Cost Cloud Ready:** Runs permanently on **Render Free Tier + Neon PostgreSQL Free Tier** (no ephemeral disk data loss, no lost bill PDFs).
- **Dual Database Engine:** Automatically switches to **PostgreSQL** when `DATABASE_URL` is configured, and falls back to local **SQLite** (`node:sqlite`) for offline/local development.
- **India-First B2B Workflows:** Native `₹` INR formatting (3-decimal precision on trade totals), GSTIN/PAN/IFSC format validation, HSN codes, CGST/SGST/GST%, TDS (194Q/194C/194J), e-WayBill / e-Invoice flags, `FOR` / `Ex-Factory` / `Ex-Mill` / `FOB` delivery terms, and `+91` Phone OTP auth.

---

## 2. How the System Works (Architecture & Data Flow)

```mermaid
flowchart LR
    User["Browser / Team Members"] --> UI["React 19 + Vite SPA (Vanilla CSS)"]
    UI -->|"/api/* (HTTP-only Cookie Session)"| API["Node.js 22 + Express 5 API"]
    API --> Adapter["Dual-DB Async Adapter (server/db.js)"]
    Adapter -->|"DATABASE_URL set"| PG["PostgreSQL (Neon Cloud — Permanent)"]
    Adapter -->|"DATABASE_URL unset"| SQLite["Local SQLite (data/nucleus.db)"]
    API --> Docs["documents Table (Base64 PDF/Image Storage ≤5 MB)"]
    API --> Ext["External Hooks (Env-Configured)"]
    Ext --> Zoho["Zoho Books API / CSV Export"]
    Ext --> Twilio["Twilio SMS OTP"]
    Ext --> Slack["Slack Outbound Webhooks"]
    Ext --> Bank["Corporate Bank CSV Import & NEFT/RTGS Batch Export"]
```

### End-to-End Business Lifecycle

```mermaid
flowchart TD
    A["1. Onboarding & KYC (/users/onboarding)"] --> B["2. Catalogue / SKUs (/catalog/skus)"]
    B --> C["3. RFQ & Reverse Auction (/purchases/auctions)"]
    C -->|"1-Click Award"| D["4. Purchase Order (/sales/purchase-orders)"]
    A --> D
    D -->|"Record Dispatch"| E["5. Shipping & Challan (/shipping)"]
    D -->|"1-Click Generate"| F["6. Sales Invoice (/sales/invoices)"]
    D -->|"Upload Vendor PDF"| G["7. Purchase Bill + GST/TDS (/purchases/bills)"]
    G --> H["8. Payment Request Approval (/accounts/payment-requests)"]
    H --> I["9. Vendor Payout Execution & Bank Batch CSV (/purchases/payments)"]
    F --> J["10. Customer Payment Receipt & Reconcile (/cashflow/customer-payments)"]
    I --> K["11. Bank Transactions & Statement CSV Match (/accounts/transactions)"]
    J --> K
    K --> L["12. Zoho Books Mapping & Export (/integrations/zoho)"]
```

### Key Automated Triggers Built Into the Backend
| Action | Automatic System Side Effect |
| :--- | :--- |
| **Award Reverse Auction Bid** | Generates a confirmed/approved **Purchase Order** with line items, GST, and activity log; marks bid awarded. |
| **PO Above Auto-Approval Threshold** | Automatically routes status to **`pending_approval`** instead of auto-approving. |
| **Record Dispatch / Challan on PO** | Creates a `CHN-xxxx` shipment row, increments `dispatched_qty`, and flips PO to **`in_transit`** (or **`delivered`** once 100% fulfilled). |
| **Generate Invoice from PO** | Creates a GST tax invoice (`INV-xxxx`) with 15-day due date linked to the PO and logs the event on the PO timeline. |
| **Execute Vendor Payout (`processed`)** | Auto-marks linked **Payment Request** as **`processed`** with UTR, applies gross amount to linked **Purchase Bill** (`partially_paid` / `paid`), and inserts a linked **Bank Withdrawal Transaction**. |
| **Reconcile Customer Payment** | Matches against the selected open **Sales Invoice** and automatically updates `paid_amount` and status (`partial` / `paid`). |
| **Import Bank Statement CSV** | Skips duplicate UTRs, parses Debit/Credit amounts, scans narration for existing Invoice/Bill numbers, and routes matched rows to **`review`**. |
| **Save Zoho Mapping** | Stores the mapping in `zoho_mappings` and mirrors the Zoho ID directly onto `parties`, `skus`, `purchase_bills`, or `invoices`. |

---

## 3. Complete Functional Matrix (Every Module & Route)

### Authentication & Access (`/` · `/login`)
- **Phone (`+91`) + OTP:** Generates cryptographically random 6-digit OTP (`crypto.randomInt`), expires in 10 minutes, one-time use. Sends live SMS via **Twilio** when `TWILIO_*` env vars are configured, or shows inline demo OTP when `DISABLE_DEMO_OTP` is not `true`.
- **Email & Password:** `scrypt` password hashing with per-user 16-byte random salt + timing-safe comparison (`crypto.timingSafeEqual`).
- **Self-Registration:** Creates new team accounts directly in `users` table.
- **1-Click Demo Workspace:** Controlled via `DISABLE_DEMO_LOGIN=true` env flag.
- **Session Security:** 32-byte random hex tokens stored in SQLite/PostgreSQL `sessions` table, delivered via `HttpOnly; SameSite=Lax` cookie (`Secure` enabled when `COOKIE_SECURE=true`), instant revocation on **Log Out**.

### Users & Network
| Module | Route | Key Functionalities |
| :--- | :--- | :--- |
| **Onboarding & KYC** | `/users/onboarding` | Status tabs (`All`, `Approved`, `Pending Application`, `In Review`, `Rejected`); Legal/Trade name, Entity Role (`Buyer`/`Supplier`/`Both`), Distribution Channel; **real regex validation** for GSTIN (15-char), PAN (10-char), IFSC (11-char); Udyam/MSME #; Credit Limit & Payment Terms; Beneficiary Bank Details for NEFT/RTGS; **persistent KYC PDF/Image uploads** (`GST Certificate`, `PAN Card`, `Cancelled Cheque`, `MSME Certificate`); reviewer notes & Approve/Reject workflow. |
| **Customers & Vendors** | `/catalog/parties` | Full business directory with GSTIN, contact details, city/state, payment terms, PO count, lifetime trade volume, and credit limit. |

### Catalogue & Procurement
| Module | Route | Key Functionalities |
| :--- | :--- | :--- |
| **Products & SKUs** | `/catalog/skus` | Commodity/SKU master with code, category, HSN code, quality grade/moisture spec, unit (`MT` etc.), base rate, GST %, warehouse, reorder level indicator, and inline `±10` stock adjustments. |
| **RFQs & Reverse Auctions** | `/purchases/auctions` | Publish procurement RFQs with quantity, ceiling rate, and delivery location; capture competing vendor bids sorted by **L1 (lowest landed rate)**; real-time **savings vs. ceiling** calculation; **1-click Award → auto-generates Purchase Order**. |

### Sales
| Module | Route | Key Functionalities |
| :--- | :--- | :--- |
| **Purchase Orders** | `/sales/purchase-orders` | Exact B2B table layout: dual PO number (`Cust:` + `PO:`), pastel status pills, 3-line customer (`GSTIN, State` / Name / `Owner:`), **3-decimal INR totals**, underlined clickable item & file counts, expiry date, delivery type (`FOR` / `Ex-Factory` / `Ex-Mill` / `FOB`), sticky `Action` icons, fullscreen expand, CSV export. **Create/Edit right-side slide-over drawer** with `Bill To`/`Ship To` previews, live GST calculation, `Reset`/`Submit`. **Detail drawer** with lifecycle transitions, activity timeline, internal notes, **Create Invoice**, **Record Dispatch**, delete, and print-friendly CSS view. |
| **Invoices** | `/sales/invoices` | KPI summary (Total Invoiced, Collected, Outstanding, Overdue), status tabs (`Unpaid`, `Partial`, `Paid`, `Overdue`), linked PO #, quick `Mark 50%` and `Mark Paid` actions. |
| **Deal Settings** | `/sales/deal-settings` | 5-tab settings hub: **Company & Bank**, **Numbering Series** (all 7 prefixes), **Trade, GST & Approvals** (default terms, delivery type, GST%, TDS% 194Q/194C/194J, auto-approval threshold, partial dispatch, e-WayBill & e-Invoice flags), **Zoho & Workspace Links** (Zoho Org ID/region + Jira/Confluence/Coda/Figma/Retool/Frappe/Doppler URLs), and **Data & Security** (DB engine badge, auth flag status, live row counts, and `CLEAN` confirmation wipe). |

### Purchases & Logistics
| Module | Route | Key Functionalities |
| :--- | :--- | :--- |
| **Purchase Bills** | `/purchases/bills` | 4 KPI tiles (Total Bills, Billed Amount, Paid Amount, Outstanding); **Upload Purchase Bill** slide-over drawer with **persistent PDF/PNG/JPG/WEBP attachment (≤5 MB)**, Vendor Invoice #, linked PO #, live **GST + TDS (194Q/194C/194J)** breakdown, Net Payable preview, Balance Due sub-line, inline **View** attachment link, Mark Paid, Delete, and **Zoho CSV** export. |
| **Vendor Payouts** | `/purchases/payments` | Execute payouts linked to approved Payment Requests or Purchase Bills; modes: `NEFT`, `RTGS`, `IMPS`, `UPI`, `Cheque`; source bank account, TDS deducted, UTR #; auto-updates PR, bill, and bank ledger; **Corporate Bank Bulk Payout CSV** + **Zoho Payments CSV** export. |
| **Shipping & Challans** | `/shipping` | Track FTL dispatches, challan #, vehicle #, transporter, driver name/phone, dispatched qty, route, dispatch/ETA dates, and mark `Delivered`. |

### Accounts, Cashflow & Insights
| Module | Route | Key Functionalities |
| :--- | :--- | :--- |
| **Payment Requests** | `/accounts/payment-requests` | 10 workflow tabs (`All`, `Payment Requests`, `Sent for Approvals`, `Approved`, `Partially Approved`, `On Hold`, `Initiated`, `Processed`, `Rejected`, `Cancelled`); `Total Pendencies` counter; `Row: Partially Approved` amber highlight legend; sticky `Action` column; **Generate PR** drawer (auto-fills balance from linked Purchase Bill); **Detail & Workflow drawer** (adjust Applied Credits, Vendor Advance, Remarks, transition statuses, Delete); CSV export. |
| **Transactions** | `/accounts/transactions` | Bank ledger with `All`, `Unlinked`, `Review`, `Linked`, `Ignored` tabs; green `Deposit` / amber `Withdrawal` pills; manual Add Transaction drawer; inline link-status switcher; delete control. |
| **Customer Payments** | `/cashflow/customer-payments` | Record incoming NEFT/RTGS/UPI receipts; real **Reconcile** slide-over drawer with dropdown picker of actual open **Sales Invoices** (updates invoice paid balance & status automatically). |
| **Insights / Home** | `/insights` | Live SQLite/Postgres aggregates: Total GMV, Volume Traded (MT), Open vs. Collected Receivables, Live Auctions, PO Value by Status bar chart, Commodity Category Mix, and Top Counterparties. |
| **Conversations / Inbox** | `/conversations` | PO-linked message threads between internal trade ops and counterparties, persisted in DB. |

### Integrations & Banking Hub
| Module | Route | Key Functionalities |
| :--- | :--- | :--- |
| **Tools & API Hub** | `/integrations` | Live status dashboard for all 13 vendor tools (grouped under Cloud, DB/Secrets, ERP/Accounting, Comms/OTP, Docs/PM) paired with free/open-source alternatives & exact env var names; **live Slack Incoming Webhook tester**; persistent **Integration Activity Log**. |
| **Zoho Books Sync** | `/integrations/zoho` | Live Zoho API connection test (`ZOHO_ACCESS_TOKEN` + `ZOHO_ORG_ID`), **5 Zoho-ready CSV exports** (`contacts`, `items`, `bills`, `invoices`, `payments`), and persistent **Entity ID Mapping Table**. |
| **Bank Modules** | `/integrations/bank` | Multi-bank corporate account master (IFSC validation, default account, Zoho Bank Account ID mapping) + **Bank Statement CSV Importer** with duplicate UTR skipping and invoice/bill auto-matching. |

---

## 4. Detailed Real-World Use Cases

### Use Case 1: Wholesale Agri-Commodity & Food Trading House
- **Problem:** Brokers quote over WhatsApp, POs are typed in Word, trucks leave without tracked balances, and accounts chases bills every week.
- **How Nucleus Open Solves It:** Operations launches a **Reverse Auction RFQ** (`1121 Steam Basmati Rice, 35 MT`), compares L1 vendor bids, awards with 1 click → auto-creates a **PO** with `FOR` delivery and GST → records partial FTL truck challans → generates the GST tax invoice → collects buyer RTGS and reconciles it in **Customer Payments**.
- **Outcome:** Full audit trail from quote to cash; measurable procurement savings vs. ceiling price.

### Use Case 2: Accounts Payable (AP) Control & Multi-Step Payout Approval
- **Problem:** Duplicate vendor bills, missed TDS deductions (Sec 194Q/194C), unapproved payouts, and manual typing of bank NEFT rows.
- **How Nucleus Open Solves It:** Accounts uploads the **Purchase Bill PDF** with Vendor Invoice # + PO link (GST & TDS auto-calculated) → generates a **Payment Request** → Finance Manager reviews credits/advances and clicks **Partially Approve** or **Approve** → Treasury executes the payout in **Vendor Payouts**, exports the **Bank Bulk Payout CSV** straight into HDFC/ICICI/Axis corporate banking, and updates the UTR to auto-settle the bill.
- **Outcome:** Zero duplicate payments, clean TDS ledger, minutes instead of hours per payout run.

### Use Case 3: Vendor & Buyer KYC Compliance Onboarding
- **Problem:** Invalid GSTIN/IFSC codes cause failed NEFT transfers and lost GST input tax credit (ITC).
- **How Nucleus Open Solves It:** Sales/Procurement submits new parties via **Onboarding & KYC**, which rejects malformed GSTIN, PAN, and IFSC codes upfront, stores the **Cancelled Cheque / GST Cert / PAN** PDFs permanently in PostgreSQL, and gates approval behind `In Review → Approved`.
- **Outcome:** Clean master data, zero bounced payouts, audit-ready KYC archive.

### Use Case 4: Daily Bank Statement Reconciliation & Zoho Books Month-End Close
- **Problem:** Accountants spend 3–5 days every month matching bank CSV narration strings to invoices/bills and re-keying them into Zoho Books.
- **How Nucleus Open Solves It:** Download the bank CSV → drop into **Integrations → Bank Modules → Import & Auto-Match** (duplicates auto-skipped; matched Invoice/Bill #s flagged under `Review`) → map Parties/SKUs/Accounts once inside **Zoho Books Sync** → export Zoho-formatted CSVs (or connect live Zoho OAuth env vars).
- **Outcome:** Cut month-end close effort dramatically with clean 1-to-1 Zoho Books ID mapping.

### Use Case 5: Mid-Size Manufacturer / Dairy / Flour Mill Procurement
- **Problem:** Raw material procurement needs approval thresholds, quality/moisture specs on POs, and multi-warehouse stock monitoring.
- **How Nucleus Open Solves It:** Configure `auto_approve_threshold` (e.g. ₹5,00,000) in **Deal Settings**; orders above threshold automatically stop at `pending_approval`. Track stock levels & reorder alerts in **SKUs & Stocks** and link moisture/assay notes right on every PO timeline.

### Use Case 6: White-Label / Dedicated ERP for CA Firms & Trade Consultants
- **Problem:** CA firms and ERP consultants want a lightweight, modern, customizable operational layer in front of Zoho Books / Tally without paying ₹2,000+/user/month for bloated ERPs.
- **How Nucleus Open Solves It:** Spin up a clean dedicated Render + Neon instance per client in ~5 minutes using the included `Dockerfile`, customize company name/GSTIN/prefixes in **Deal Settings**, and charge a recurring setup + AMC fee.

---

## 5. Technical Stack & Database Schema Summary

### Core Technologies
- **Frontend:** React 19, React Router 7, Vite 8, `lucide-react`, Vanilla CSS design system (`src/index.css`)
- **Backend:** Node.js 22 (ESM), Express 5, `cookie-parser`, `pg` (PostgreSQL pool) + built-in `node:sqlite` fallback
- **Security:** `scrypt` password hashing (salted + `timingSafeEqual`), `HttpOnly` cookie sessions stored in DB, parameterized SQL queries everywhere, IPv4-first TLS PostgreSQL connection with retry backoff, 5 MB file upload MIME/size enforcement, secrets strictly in env vars

### Database Tables (23 Tables, Dual PostgreSQL & SQLite)
`users`, `sessions`, `otp_codes`, `settings`, `parties`, `skus`, `purchase_orders`, `purchase_order_items`, `po_activities`, `invoices`, `shipments`, `auctions`, `auction_bids`, `conversations`, `purchase_bills`, `payment_requests`, `vendor_payments`, `bank_accounts`, `bank_transactions`, `customer_payments`, `documents`, `zoho_mappings`, `integration_logs`.

### Environment Variables Reference
| Variable | Purpose | Required? |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string (Neon / Supabase / Render) | Recommended (falls back to SQLite) |
| `SESSION_SECRET` | Random secret string for production deployments | Recommended |
| `DISABLE_DEMO_LOGIN` | Set `true` to hide 1-click Demo Workspace button | Recommended for prod |
| `DISABLE_DEMO_OTP` | Set `true` to hide inline demo OTP codes | Recommended for prod |
| `SEED_DEMO_DATA` | Set `true` only if you want sample evaluation data | Optional (default `false`) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | Overrides default first-boot admin credentials | Recommended for prod |
| `COMPANY_NAME` | Default legal name on fresh boot | Optional |
| `ZOHO_ACCESS_TOKEN` / `ZOHO_ORG_ID` / `ZOHO_API_BASE` | Live Zoho Books API test & sync | Optional |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM_NUMBER` | Live SMS OTP delivery (`+91`) | Optional |
| `SLACK_WEBHOOK_URL` | Outbound Slack alert webhook | Optional |
| `COOKIE_SECURE` | Set `true` when enforcing HTTPS-only cookies | Recommended for prod |

---

## 6. Key REST API Endpoints

| Area | Endpoints |
| :--- | :--- |
| **Health & Auth** | `GET /api/health` · `GET /api/auth/config` · `GET /api/auth/me` · `POST /api/auth/login` · `POST /api/auth/register` · `POST /api/auth/otp/request` · `POST /api/auth/otp/verify` · `POST /api/auth/logout` |
| **Purchase Orders** | `GET/POST /api/purchase-orders` · `GET/PUT/DELETE /api/purchase-orders/:id` · `PATCH /api/purchase-orders/:id/status` · `POST .../notes` · `POST .../invoice` · `POST .../shipments` · `GET /api/purchase-orders/export/csv` |
| **Invoices & Shipping** | `GET /api/invoices` · `PATCH /api/invoices/:id/status` · `GET /api/shipments` · `PATCH /api/shipments/:id/status` |
| **Purchase Bills & Docs** | `GET/POST /api/purchase-bills` · `PATCH /api/purchase-bills/:id/status` · `DELETE /api/purchase-bills/:id` · `GET/POST /api/documents` · `GET /api/documents/:id/download` · `DELETE /api/documents/:id` |
| **Payments & Banking** | `GET/POST /api/payment-requests` · `PATCH/DELETE /api/payment-requests/:id` · `GET .../export/csv` · `GET/POST /api/vendor-payments` · `GET .../export/bank-csv` · `GET/POST/DELETE /api/bank-accounts` · `POST /api/bank/import-csv` · `GET/POST/DELETE /api/transactions` · `PATCH /api/transactions/:id` · `GET/POST/DELETE /api/customer-payments` · `PATCH .../reconcile` |
| **Onboarding & Master** | `GET/POST /api/onboarding` · `PATCH /api/onboarding/:id/status` · `GET/POST /api/parties` · `GET/POST /api/skus` · `PATCH /api/skus/:id/stock` |
| **Trade, Chat & Admin** | `GET/POST /api/auctions` · `POST .../bids` · `POST .../award` · `GET/POST /api/conversations` · `GET /api/insights` · `GET/PUT /api/settings` · `GET /api/admin/data-summary` · `POST /api/admin/clean-data` |
| **Integrations & Zoho** | `GET /api/integrations/overview` · `POST /api/integrations/slack/test` · `GET/POST/DELETE /api/zoho/mappings` · `GET /api/zoho/export/:entity` · `POST /api/zoho/test-connection` |

---

## 7. Pre-Commercial Launch Checklist (Recommended Before Selling)

1. **Rebrand before commercial resale:** Pick your own brand name/logo/domain and remove any reference to third-party trademarks.
2. **Rotate database & admin credentials:** Reset the Neon DB password if ever shown in screenshots, set strong `ADMIN_EMAIL` / `ADMIN_PASSWORD`, and set `COOKIE_SECURE=true`.
3. **Lock down demo shortcuts:** Set `DISABLE_DEMO_LOGIN=true` and `DISABLE_DEMO_OTP=true` (and configure Twilio or MSG91 for live OTPs).
4. **Custom Domain & Always-On Hosting:** Point your own domain (`app.yourbrand.in`) to Render Starter (eliminates free-tier 30–50s cold-start sleep) or Docker on any VPS.
5. **Backups:** Enable scheduled PostgreSQL backups (Neon provides point-in-time recovery) and set a recurring monthly `pg_dump` export.
6. **Multi-Tenancy Note:** The current schema is **single-tenant** (one company per deployed instance — ideal for dedicated/self-hosted client deployments or enterprise pricing). To sell as a shared multi-tenant SaaS on a single DB, add `org_id` isolation across tables or spin up isolated Render/Neon pairs per client.
7. **Automated Tests:** Consider adding role-based access control (`Admin`, `Accounts`, `Procurement`, `Viewer`) and Playwright end-to-end checks as your customer base grows.
