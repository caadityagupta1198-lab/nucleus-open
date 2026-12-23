# Nucleus Open — Market-Selling & Go-To-Market (GTM) Kit

> **Purpose:** Ready-to-use commercial playbook & copy templates to position, price, demo, and sell **Nucleus Open** (rebranded under your own company/brand name) to Indian MSMEs, commodity traders, wholesale distributors, manufacturers, and CA firms.  
> **Keep Internal:** This kit is stored in `docs/SALES_AND_GTM_KIT.md` and is intentionally excluded from the live end-user web UI.

---

## 1. Pre-Sale Commercialization & Rebrand Checklist

Before pitching or selling under your own brand:
1. **Pick Your Own Brand Name:** Choose a distinct commercial name (e.g., *TradeDesk India*, *VyaparFlow ERP*, *MandiGrid*, *ProcureSync*, *LedgerBridge*) — do **not** market using third-party trademarks.
2. **Respect MIT License:** The codebase is MIT-licensed; you can legally customize, white-label, host, and charge subscription or setup fees. Keep the original `LICENSE` copyright notice in source if redistributed.
3. **Production Security Setup (per client or demo instance):**
   - Rotate DB passwords before sharing client access.
   - Set `DISABLE_DEMO_LOGIN=true` and `DISABLE_DEMO_OTP=true` on paying client instances (keep enabled only on your public sales sandbox).
   - Set `COOKIE_SECURE=true`, strong `ADMIN_EMAIL` / `ADMIN_PASSWORD`, and `SESSION_SECRET`.
   - Point client domains (`erp.clientcompany.in`) to always-on hosting (Render Starter / AWS / GCP / OVH VPS) to avoid free-tier cold-start sleep.

---

## 2. Positioning & Value Proposition

### Core Positioning Statement
> **For** growing Indian B2B traders, wholesale distributors, agri-commodity houses, and mid-size manufacturers (₹5 Cr – ₹500 Cr turnover) **who** lose hours every week to WhatsApp approvals, Excel POs, missed TDS deductions, and messy Zoho/Tally reconciliation, **[Your Brand]** is an **all-in-one India-first Trade & AP/AR Control Platform** that connects **KYC Onboarding → Reverse Auctions → Purchase Orders → Bill Uploads → Approvals → Bank Batch Payouts → Zoho Books Sync** in one auditable workspace — **at a fraction of legacy ERP cost and with zero per-seat lock-in.**

### Tagline Options (Pick One)
1. *"From RFQ to Bank Payout & Zoho Books — One Workspace Built for Indian B2B Trade."*
2. *"Replace WhatsApp Approvals, Excel POs & Manual NEFT Typing in 48 Hours."*
3. *"Dedicated Trade & Accounts Control ERP — Without ₹2,000/User/Month Lock-In."*
4. *"GST, TDS, KYC, Bank Reconciliation & Zoho Sync — Finally Under One Roof."*

### Top 5 Buying Triggers (Why Prospects Say Yes)
1. **Audit & Control Fear:** Duplicate vendor bills, unapproved payments, or missed Sec 194Q/194C TDS deductions.
2. **Time Sink in Accounts:** Team spends 3–5 days/month manually matching bank CSVs and typing NEFT beneficiary details.
3. **GST ITC Risk:** Bad vendor GSTINs or missing cancelled cheques discovered during GSTR-2B reconciliation.
4. **Founder Visibility Gap:** Owner can't see open POs, pending payables, and receivables without asking 3 managers.
5. **ERP Fatigue:** Tally feels too accounting-only; SAP/NetSuite/Oracle are too expensive and slow (6–12 months implementation).

---

## 3. Ideal Customer Profile (ICP) & Buyer Personas

| Segment | Typical Turnover | Why They Buy Fast | Key Modules to Emphasize |
| :--- | :--- | :--- | :--- |
| **Agri-Commodity & Food Traders** (rice, pulses, oilseeds, spices, dairy, dry fruits) | ₹10 Cr – ₹300 Cr | Partial truck dispatches, moisture/quality notes, FOR/Ex-Mill terms, brokered RFQs | Reverse Auctions, POs, Shipping Challans, Bill Uploads |
| **Wholesale Distributors & Stockists** | ₹5 Cr – ₹150 Cr | High PO volume, tight credit limits, receivables follow-up | KYC Onboarding, POs, Invoices, Customer Payment Reconcile |
| **Mid-Size Manufacturers / Mills** | ₹15 Cr – ₹500 Cr | Approval thresholds on raw material buying, multi-warehouse stock | Deal Settings Thresholds, SKUs, Payment Requests, Payouts |
| **CA Firms & Virtual CFO Practices** | 10 – 100 SME clients | Want standardized operational front-end feeding Zoho Books | Dedicated client instances, Bank CSV Auto-Match, Zoho Sync |

### Buyer Personas & Messaging Hooks
- **Founder / MD:** *"Stop chasing status updates on WhatsApp. See live GMV, pending approvals, open receivables, and vendor dues in 10 seconds."*
- **CFO / Head of Accounts:** *"Every payout ties back to an approved bill PDF, valid GSTIN/IFSC, automatic TDS calculation, and clean Zoho Books mapping."*
- **Procurement Head:** *"Run L1 reverse auctions in minutes, award directly into a PO, and prove procurement savings vs. ceiling price."*
- **Operations / Dispatch Manager:** *"Track every truck challan, driver number, vehicle number, and partial dispatch balance against each PO."*

---

## 4. Pricing & Packaging Templates (India — INR)

> Tip: Offer **Dedicated Instance** pricing as your flagship — it leverages the current single-tenant architecture cleanly, keeps each client's data physically isolated in its own PostgreSQL DB, and justifies strong B2B margins!

### Option A: SaaS Subscription (Managed Hosting Included)

| Tier | Best For | Monthly | Annual (Save ~17%) | What's Included |
| :--- | :--- | :--- | :--- | :--- |
| **Starter Trade** | Small traders / single branch (up to 5 users) | ₹4,999 / mo | ₹49,990 / yr | Dedicated cloud instance + PostgreSQL, POs, Invoices, SKUs, Parties, KYC Onboarding, Purchase Bills (PDF upload), Payment Requests |
| **Growth Control** *(Most Popular)* | Scaling MSMEs / distributors (up to 20 users) | ₹11,999 / mo | ₹1,19,990 / yr | Everything in Starter + Reverse Auctions, Shipping Challans, Vendor Payouts + Bulk Bank CSV, Bank Statement Auto-Match, Zoho Books Sync, Slack Webhook Alerts |
| **Enterprise Custom** | Multi-unit / high-volume firms (unlimited users) | ₹24,999+ / mo | Custom Quote | Dedicated VPS/Cloud region (AWS/GCP/OVH India), Custom Domain & Branding, Twilio SMS OTP setup, Priority SLA, Custom Zoho/Bank format adapters |

### Option B: One-Time White-Label / Self-Hosted License (High-Ticket Cashflow)

| Package | One-Time Fee | Annual Maintenance (AMC) | Includes |
| :--- | :--- | :--- | :--- |
| **Turnkey Cloud Setup** | ₹45,000 – ₹75,000 | ₹18,000 / yr | Deploy to client's own cloud (AWS/GCP/Render/OVH + Neon Postgres), logo & brand color setup, GST/numbering config, 2 hrs team training |
| **Full White-Label + Integrations** | ₹1,25,000 – ₹2,50,000 | ₹36,000 – ₹60,000 / yr | Everything above + custom bank CSV templates, live Zoho Books OAuth setup, Twilio OTP setup, custom fields/print templates, dedicated onboarding |

### High-Margin Add-Ons
- **Data Migration (Excel / Tally exports → Clean Master Data):** ₹15,000 – ₹35,000 one-time
- **Custom Corporate Bank Batch Format** (HDFC ENet, ICICI CIB, Axis, Kotak): ₹12,000 per bank template
- **Live SMS OTP (Twilio / MSG91) + WhatsApp Business Wiring:** ₹10,000 – ₹25,000 one-time
- **Dedicated CA / Finance Team Workshop (3 sessions):** ₹9,500

---

## 5. High-Converting Landing Page Copy Template (1-Page Website)

Use this exact section order on your marketing website (Carrd, Framer, Webflow, Next.js, or HTML):

1. **Hero Section**
   - **Eyebrow:** `Built for Indian B2B Trade & Finance Teams`
   - **Headline:** `Run Your Entire Trade, Procurement & Accounts Payable Workflow in One Clean Workspace.`
   - **Subheadline:** `Stop juggling Excel POs, WhatsApp approvals, email bill PDFs, and manual bank reconciliation. Go live in 48 hours with built-in GST/TDS, KYC onboarding, Bank Batch Payouts, and Zoho Books Sync.`
   - **Primary CTA:** `Book a 15-Min Live Demo`
   - **Secondary CTA:** `Try Live Interactive Sandbox`
   - **Trust Strip:** `GSTIN/PAN/IFSC Validated · Dedicated PostgreSQL Storage · Zoho Books Ready · Zero Per-Seat Lock-In`

2. **Problem Section ("Sound Familiar?")**
   - *"POs approved on WhatsApp — impossible to audit 3 months later."*
   - *"Accounts manually re-typing 60 vendor bills & NEFT details every week."*
   - *"Missing TDS deductions or wrong GSTINs turning into audit headaches."*
   - *"Month-end bank reconciliation eating 4 full days of your CA's time."*

3. **Solution Flow (Visual 4-Step Strip)**
   - `1. Onboard & Source` → KYC-verified vendors + L1 Reverse Auctions
   - `2. Trade & Dispatch` → Dual-numbered POs + Truck Challans + GST Invoices
   - `3. Approve & Pay` → Bill PDF Uploads + 10-stage Payment Requests + Bank Bulk CSV
   - `4. Reconcile & Sync` → Bank CSV Auto-Match + Zoho Books Mapping & Exports

4. **Comparison Table (Why Switch?)**

| Capability | Excel + WhatsApp | Tally Alone | Legacy ERP (SAP/Oracle) | **[Your Brand]** |
| :--- | :---: | :---: | :---: | :---: |
| **Go-Live Time** | Instant (chaotic) | 1–2 weeks | 6–12 months | **48 Hours** |
| **Reverse Auctions & L1 Awards** | No | No | Expensive Add-on | **Built-in** |
| **Multi-Stage Payment Approvals** | No | Basic | Yes | **10-Stage Workflow** |
| **KYC PDF Vault + GSTIN/IFSC Validation** | Scattered Drive | No | Add-on | **Built-in (Permanent DB)** |
| **Bank Bulk NEFT CSV + Auto-Match** | Manual | Partial | Custom Dev | **Built-in** |
| **Zoho Books Ready Exports & Mapping** | Manual Re-key | No | Middleware Fee | **Built-in** |
| **Per-User License Trap** | None | Low | ₹2,500–₹8,000/user/mo | **Zero Lock-In / Flat Plan** |

5. **Security & Ownership Strip**
   - *Isolated Database per Company · Salted `scrypt` Password Hashing · `HttpOnly` Sessions · Environment-Managed Secrets · Deploy on Your Own AWS / GCP / Neon / OVH Cloud*

6. **FAQ Section (Pre-handle doubts)**
   - *Q: Do we need to stop using Zoho Books or Tally?* → No! Use this as your operational & approval control layer; export clean Zoho-ready CSVs or connect live API keys.
   - *Q: Where are our uploaded bills and KYC documents stored?* → Permanently inside your dedicated PostgreSQL database — never on temporary disks.
   - *Q: Can we host it on our own cloud account?* → Yes. Dockerized deployment runs on AWS, GCP, OVH, Render, or your own VPC.
   - *Q: How long does onboarding take?* → Usually 2–7 days including numbering series, bank setup, and team training.

7. **Bottom CTA Banner**
   - **Headline:** `See Your Own Trade Workflow Running Live — Not a Slide Deck.`
   - **Button:** `Schedule My 15-Minute Demo`

---

## 6. 10-Slide Sales Pitch Deck Outline

| Slide | Title | Core Talking Points / Visual |
| :--- | :--- | :--- |
| **1** | Cover | Brand logo, *"India-First B2B Trade, AP/AR & Banking Control Platform"*, presenter contact |
| **2** | The Hidden Cost of Chaos | WhatsApp approvals + Excel POs + manual NEFT typing = leaked margins, delayed closes, audit risk |
| **3** | The Connected Operating Loop | Visual flowchart: KYC → RFQ → PO → Dispatch/Bill → Approval → Payout → Bank Match → Zoho Books |
| **4** | Procurement & Trade Control | Screenshot of **Reverse Auctions** & **Purchase Orders** (dual PO#, GST, approval threshold, FOR/Ex-Mill) |
| **5** | Accounts Payable Built Right | Screenshot of **Purchase Bills** (PDF vault + GST/TDS) + **Payment Requests** (10 workflow tabs, sticky actions) |
| **6** | Faster Treasury & Reconciliation | Screenshot of **Vendor Payouts** (NEFT/RTGS Bulk CSV) & **Bank Modules** (CSV auto-match) |
| **7** | Zoho Books & Ecosystem Ready | Screenshot of **Zoho Books Sync** (5 CSV exports + ID mapping) & **Tools & API Hub** (Slack, Twilio, Frappe, etc.) |
| **8** | ROI in 30 Days | Before/After metrics box: time saved, duplicate bill prevention, faster close, procurement savings |
| **9** | Security, Ownership & Deployment | Isolated PostgreSQL, `scrypt` auth, Docker self-hosting or managed cloud in 48 hours |
| **10** | Pricing & Next Steps | 3 clean packages + *"Start a 7-Day Guided Pilot with 1 Real Purchase Cycle"* CTA |

---

## 7. Ready-to-Send Outreach Templates

### A. Cold Email (Founder / MD / CFO)
**Subject:** Cutting PO-to-payout & Zoho reconciliation time for {{Company Name}}

> Hi {{First Name}},
>
> Most growing B2B {{commodity/distribution/manufacturing}} teams I speak with run procurement and vendor payouts across WhatsApp, Excel POs, email PDFs, and manual bank CSV typing — and spend 3–5 days every month reconciling into Zoho Books.
>
> We built **{{Your Brand}}**, a lightweight India-first Trade & Accounts Control workspace that puts the entire loop in one place:
> - **KYC Onboarding** (auto-validates GSTIN/PAN/IFSC + stores PDFs)
> - **RFQs / Reverse Auctions → Purchase Orders** (approval thresholds + dispatch tracking)
> - **Purchase Bills (PDF upload + GST/TDS)** → **10-stage Payment Requests** → **Bulk Bank Payout CSV**
> - **Bank Statement Auto-Match** + **Zoho Books Mapping & Exports**
>
> Teams usually go live in **48 hours** on their own dedicated database — with **zero per-seat ERP lock-in**.
>
> Open to a quick 15-minute live walkthrough this Thursday or Friday?
>
> Best,  
> {{Your Name}}  
> {{Phone / WhatsApp}} · {{Website}}

### B. Follow-Up Email (Day 4)
**Subject:** Re: {{Company Name}} — quick 1-minute workflow preview

> Hi {{First Name}},
>
> Bubbling this up in case it got buried during month-end.
>
> Happy to share a live sandbox link so your Accounts or Procurement lead can click through a real **Bill Upload → Payment Approval → Bulk Bank CSV → Zoho Export** cycle themselves — no signup form needed.
>
> Should I send it over?
>
> Best,  
> {{Your Name}}

### C. WhatsApp Message (Indian MSME Owners — Short & Direct)
> Hi {{First Name}} ji, {{Your Name}} here. We help B2B trading & distribution businesses replace WhatsApp PO approvals, manual NEFT typing & messy bank-to-Zoho reconciliation with one simple system (GST/TDS, KYC vault, Reverse Auctions, Bill Uploads & Bulk Bank CSV built-in). Goes live in 48 hrs with dedicated DB & flat pricing. Can I share a quick 15-min live demo slot this week?

### D. LinkedIn DM (CA Firms / Virtual CFOs — Partner Channel!)
> Hi {{First Name}}, noticed your practice handles multiple SME/trading clients. We built a clean, white-labelable **PO → Bill PDF → Approval → Bank CSV Auto-Match → Zoho Books** front-end designed for Indian MSMEs. CAs are using it to cut monthly reconciliation time and offer a turnkey operational stack alongside Zoho Books. Worth a 10-min peek for your client portfolio?

---

## 8. 15-Minute Live Demo Script (Click-by-Click Routes)

> **Golden Rule:** Never show empty screens! Prepare a clean demo instance with `SEED_DEMO_DATA=true` OR pre-load 2–3 realistic sample records matching the prospect's industry (e.g., their own commodity names).

| Time | Screen / Route | What to Show & Say |
| :--- | :--- | :--- |
| **0:00–1:30** | **Discovery First** | Ask: *"Where do POs & bills currently get stuck — approvals, TDS/GST, bank NEFT typing, or Zoho reconciliation?"* Tailor the demo to their top pain. |
| **1:30–3:00** | `/users/onboarding` | Show GSTIN/PAN/IFSC validation & permanent KYC document uploads (`Cancelled Cheque`, `GST Cert`). *"Zero bounced NEFTs or bad ITC."* |
| **3:00–4:30** | `/purchases/auctions` | Show L1 vendor ranking + savings vs ceiling. Click **Award** → *"One click creates the Purchase Order automatically."* |
| **4:30–7:00** | `/sales/purchase-orders` | Highlight dual PO#, 3-decimal INR totals, click **+ Create PO** drawer (`Bill To`/`Ship To` previews + live GST), open Detail drawer → **Create Invoice** / **Record Dispatch**. |
| **7:00–9:00** | `/purchases/bills` | Open **Upload Purchase Bill** → attach a sample PDF, pick Vendor & PO, show live **GST + TDS (194Q/194C/194J)** net payable calculation, and click **View** to prove permanent cloud storage. |
| **9:00–11:00** | `/accounts/payment-requests` | Highlight the **10 workflow tabs**, `Total Pendencies` counter, amber `Partially Approved` row highlight, and sticky right actions. |
| **11:00–12:30** | `/purchases/payments` | Show payout execution + auto-settlement of the bill & PR + 1-click **Corporate Bank Bulk Payout CSV** export. |
| **12:30–14:00** | `/integrations/bank` & `/integrations/zoho` | Demo **Bank Statement CSV Auto-Match** (duplicate UTR skipping!) and **Zoho Books Sync** (5 ready CSV exports + ID mapping table). |
| **14:00–15:00** | **Close / Next Step** | Propose a low-friction next step: *"Give us 1 week of your real PO + bill flow and we'll stand up a private pilot instance for your team on Friday."* |

---

## 9. Objection Handling Playbook

| Objection | Strong Response |
| :--- | :--- |
| *"We already use Tally / Zoho Books."* | *"Great — don't replace it! Tally/Zoho are accounting ledgers, not operational approval engines. Use this for RFQs, POs, KYC PDFs, 10-stage payment approvals, and bank batch payouts, then sync clean data right into Zoho."* |
| *"We're fine with Excel & WhatsApp."* | *"Excel works great until one duplicate ₹4L vendor bill slips through or a GST audit asks why a vendor got paid without KYC. At ₹165/day (Starter), avoiding just one mistake pays for the entire year."* |
| *"Is our financial data safe on a small vendor's server?"* | *"Even better: we give you a **physically isolated PostgreSQL database** — and on our self-hosted plan, it runs inside **your own AWS/GCP/Neon account** with Docker. You own 100% of your data."* |
| *"Our team won't adopt complicated software."* | *"That's why we designed clean Excel-like tables, single slide-over drawers, and Phone OTP login. Most accounts & ops staff learn the full loop in one 45-minute call."* |
| *"Can you customize our bank's CSV format / print layout?"* | *"Yes — because we control the clean full-stack codebase with zero vendor black-box, custom bank templates or PO print formats take days, not quarters."* |

---

## 10. 7-Day Client Onboarding Plan (SOP)

| Day | Milestone | Owner |
| :--- | :--- | :--- |
| **Day 1** | Provision dedicated Render/VPS + Neon Postgres; set production env vars (`DISABLE_DEMO_LOGIN=true`, `DISABLE_DEMO_OTP=true`, `COOKIE_SECURE=true`, strong admin password, custom domain). | You / Tech |
| **Day 2** | Configure **Deal Settings** (legal name, GSTIN, address, bank details, 7 numbering series, GST/TDS defaults, auto-approval threshold). | You + Client CFO |
| **Day 3** | Import clean master data: Parties/Vendors (with GSTIN/IFSC), SKUs/HSN codes, Company Bank Accounts, and initial **Zoho ID Mappings**. | Client Accounts |
| **Day 4** | Configure optional integrations: Slack alert webhook, Twilio SMS OTP, Zoho Books OAuth keys (if live sync desired). | You / Tech |
| **Day 5** | 45-min team training — Procurement (`Onboarding`, `Auctions`, `POs`, `Shipping`) & Accounts (`Bills`, `Payment Requests`, `Payouts`, `Bank CSV`, `Zoho`). | You + Client Team |
| **Day 6–7** | Shadow **1 real end-to-end transaction cycle** (PO → Bill PDF → PR Approval → Bank Payout → Reconciliation → Zoho Export). Fix any template tweaks & sign off Go-Live! | Both |

---

## 11. Simple ROI Calculator Framing (Use in Proposals)

Plug in your prospect's numbers during the discovery call:
- **Accounts time saved:** `12 hrs/week` × `₹450/hr blended cost` ≈ **₹23,400/month**
- **Procurement savings via L1 Reverse Auctions:** Even `1.0%` savings on `₹50 Lakh/month` spend = **₹50,000/month**
- **Error / duplicate bill / ITC leakage prevented:** Conservative **₹10,000/month**
- **Estimated Total Monthly Value:** **₹83,400/month** vs. Growth Plan **₹11,999/month** (**~7× ROI**)
