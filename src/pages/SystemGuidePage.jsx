import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  Lock,
  Plug,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sliders,
  Sparkles,
  Truck,
  Upload,
  Users,
  Zap,
} from 'lucide-react'

const GUIDE_TABS = [
  { key: 'overview', label: 'Overview & Flow' },
  { key: 'modules', label: 'Modules' },
  { key: 'use-cases', label: 'Use Cases' },
  { key: 'zoho-bank', label: 'Zoho & Banking' },
  { key: 'tips', label: 'Setup & Security' },
]

const LIFECYCLE_STEPS = [
  { step: '01', title: 'Onboarding & KYC', route: '/users/onboarding', desc: 'Validate GSTIN, PAN & IFSC; upload KYC PDFs (GST Cert, PAN, Cancelled Cheque, MSME).' },
  { step: '02', title: 'Catalogue & SKUs', route: '/catalog/skus', desc: 'Maintain commodities, HSN codes, quality specs, units, base rates, GST % & stock.' },
  { step: '03', title: 'RFQs & Auctions', route: '/purchases/auctions', desc: 'Collect competing vendor quotes sorted by L1 rate and award directly into a PO.' },
  { step: '04', title: 'Purchase Orders', route: '/sales/purchase-orders', desc: 'Dual-numbered POs with GST math, approval thresholds, notes, timeline & print view.' },
  { step: '05', title: 'Shipping & Challans', route: '/shipping', desc: 'Record truck dispatches, vehicle & driver details, and track partial deliveries.' },
  { step: '06', title: 'Sales Invoices', route: '/sales/invoices', desc: 'Generate GST tax invoices directly from POs and track paid, partial & overdue balances.' },
  { step: '07', title: 'Purchase Bills', route: '/purchases/bills', desc: 'Upload vendor bill PDFs/images (≤5 MB) with live GST & TDS (194Q/194C/194J) math.' },
  { step: '08', title: 'Payment Requests', route: '/accounts/payment-requests', desc: '10-stage approval queue with credits, advances, remarks & sticky actions.' },
  { step: '09', title: 'Vendor Payouts', route: '/purchases/payments', desc: 'Execute NEFT/RTGS/IMPS/UPI payouts, capture UTR & export bulk bank payout CSVs.' },
  { step: '10', title: 'Customer Receipts', route: '/cashflow/customer-payments', desc: 'Record incoming buyer payments and reconcile directly against open Sales Invoices.' },
  { step: '11', title: 'Bank Auto-Match', route: '/integrations/bank', desc: 'Import bank CSV statements, skip duplicate UTRs & auto-match narration references.' },
  { step: '12', title: 'Zoho Books Sync', route: '/integrations/zoho', desc: 'Map Party/SKU/Bill/Invoice IDs once and export 5 Zoho-ready CSVs or test live API.' },
]

const AUTOMATED_TRIGGERS = [
  ['Award Reverse Auction Bid', 'Creates a confirmed/approved Purchase Order with line items, GST, and timeline log; marks bid awarded.'],
  ['PO Above Approval Threshold', 'Routes the order to pending_approval instead of auto-approving (configurable in Deal Settings).'],
  ['Record Dispatch / Challan', 'Generates a CHN-xxxx shipment, increments dispatched_qty, and shifts PO to in_transit or delivered.'],
  ['Generate Invoice from PO', 'Creates a linked GST invoice (INV-xxxx) with 15-day due date and logs the event on the PO timeline.'],
  ['Execute Vendor Payout', 'Marks linked Payment Request as processed with UTR, updates Purchase Bill balance, and adds a bank withdrawal txn.'],
  ['Reconcile Customer Payment', 'Matches receipt to the selected open Sales Invoice and updates paid_amount and status automatically.'],
  ['Import Bank Statement CSV', 'Skips duplicate UTRs, parses Debit/Credit amounts, scans narration for Invoice/Bill #s, and routes matches to Review.'],
  ['Save Zoho Entity Mapping', 'Persists in zoho_mappings and mirrors the Zoho ID straight onto parties, skus, purchase_bills, or invoices.'],
]

const MODULE_GROUPS = [
  {
    title: 'Users & Network',
    icon: Users,
    items: [
      { name: 'Onboarding & KYC', to: '/users/onboarding', desc: 'Regex validation for GSTIN (15-char), PAN (10-char) & IFSC (11-char), beneficiary bank setup, permanent PDF/image KYC vault, and reviewer approve/reject queue.' },
      { name: 'Customers & Vendors', to: '/catalog/parties', desc: 'Unified counterparty directory with GSTIN, state, payment terms, credit limits, PO count, and lifetime trade volume.' },
    ],
  },
  {
    title: 'Catalogue & Trade',
    icon: Repeat,
    items: [
      { name: 'Products & SKUs', to: '/catalog/skus', desc: 'Item master with HSN code, quality/moisture specs, base rate, GST %, warehouse, reorder alerts, and ±10 stock adjustments.' },
      { name: 'RFQs & Auctions', to: '/purchases/auctions', desc: 'Reverse auction room ranking vendor bids by L1 landed price, showing real-time savings vs. ceiling, with 1-click Award → PO.' },
    ],
  },
  {
    title: 'Sales & Orders',
    icon: ShoppingCart,
    items: [
      { name: 'Purchase Orders', to: '/sales/purchase-orders', desc: 'Dual PO# table (Cust + PO), 3-decimal INR totals, Bill To/Ship To previews, lifecycle drawer, invoice/dispatch actions, CSV export & print view.' },
      { name: 'Invoices', to: '/sales/invoices', desc: 'KPI strip (Invoiced, Collected, Outstanding, Overdue), status tabs, linked PO#, and quick Mark 50% / Mark Paid actions.' },
      { name: 'Deal Settings', to: '/sales/deal-settings', desc: '5-tab workspace config: Company & Bank, 7 Numbering Series, GST/TDS/Approval Defaults, Zoho/Tool Links, and Data & Security.' },
    ],
  },
  {
    title: 'Purchases & Logistics',
    icon: ShoppingBag,
    items: [
      { name: 'Purchase Bills', to: '/purchases/bills', desc: 'Upload vendor bill PDFs/images stored permanently in DB, auto-compute GST + TDS (194Q/194C/194J), track Balance Due, and export Zoho CSV.' },
      { name: 'Vendor Payouts', to: '/purchases/payments', desc: 'Link payouts to approved Payment Requests or Bills, record UTR/mode/source bank, auto-settle balances, and export Bank Bulk NEFT/RTGS CSV.' },
      { name: 'Shipping & Challans', to: '/shipping', desc: 'Track FTL truck dispatches, transporter & driver details, route, ETA, dispatched quantity, and mark Delivered.' },
    ],
  },
  {
    title: 'Accounts, Cashflow & Insights',
    icon: Landmark,
    items: [
      { name: 'Payment Requests', to: '/accounts/payment-requests', desc: '10-tab AP approval workflow (Draft → Sent for Approvals → Partially Approved / Approved → Initiated → Processed) with Pendencies counter and CSV export.' },
      { name: 'Transactions', to: '/accounts/transactions', desc: 'Bank ledger with Deposit/Withdrawal pills, Unlinked/Review/Linked/Ignored tabs, manual entry, and inline status switching.' },
      { name: 'Customer Payments', to: '/cashflow/customer-payments', desc: 'Record incoming buyer NEFT/RTGS/UPI receipts and reconcile directly against open Sales Invoices.' },
      { name: 'Insights & Conversations', to: '/insights', desc: 'Live trade KPIs, PO value by status, commodity mix, top counterparties, and PO-linked team inbox threads.' },
    ],
  },
  {
    title: 'Integrations & Banking Hub',
    icon: Plug,
    items: [
      { name: 'Tools & API Hub', to: '/integrations', desc: 'Status view for 13 cloud/ERP/comms/docs integrations paired with free alternatives, live Slack webhook test, and activity logs.' },
      { name: 'Zoho Books Sync', to: '/integrations/zoho', desc: 'Live Zoho Books API connection test, 5 Zoho-formatted CSV exports (contacts, items, bills, invoices, payments), and ID mapping table.' },
      { name: 'Bank Modules', to: '/integrations/bank', desc: 'Multi-account corporate bank master (IFSC check + Zoho Bank Account ID) and Bank Statement CSV importer with duplicate UTR protection.' },
    ],
  },
]

const USE_CASES = [
  {
    title: 'Wholesale Agri-Commodity & Food Trading',
    tag: 'Trade Ops',
    problem: 'Quotes scattered over WhatsApp, Word POs, untracked partial truck balances, and weekly billing follow-ups.',
    workflow: 'Launch an L1 Reverse Auction → 1-click Award creates a PO (FOR / Ex-Mill + GST) → record partial FTL challans → generate GST Invoice → reconcile buyer RTGS receipt.',
    outcome: 'Complete audit trail from quote to cash with measured savings vs. ceiling price.',
  },
  {
    title: 'Accounts Payable Control & Payout Approvals',
    tag: 'Finance / AP',
    problem: 'Duplicate vendor bills, missed TDS deductions (194Q/194C/194J), unapproved payouts, and manual bank NEFT typing.',
    workflow: 'Upload Purchase Bill PDF linked to PO → generate Payment Request → review credits/advances & approve → execute payout & download Corporate Bank Bulk Payout CSV.',
    outcome: 'Zero duplicate payouts, clean TDS tracking, and minutes instead of hours per payout run.',
  },
  {
    title: 'Vendor & Buyer KYC Compliance',
    tag: 'Compliance',
    problem: 'Typos in GSTIN/IFSC codes cause bounced bank transfers and lost GST Input Tax Credit (ITC).',
    workflow: 'Submit party in Onboarding & KYC → system enforces valid GSTIN/PAN/IFSC formats → upload Cancelled Cheque & GST Cert PDFs → approve after review.',
    outcome: 'Audit-ready KYC vault and clean master data before the first rupee moves.',
  },
  {
    title: 'Daily Bank Reconciliation & Zoho Month-End',
    tag: 'Accounting',
    problem: 'Matching bank narration strings to invoices/bills and re-keying records into Zoho Books takes days.',
    workflow: 'Import bank CSV in Bank Modules (duplicates auto-skipped; matches flagged in Review) → map IDs once in Zoho Books Sync → export 5 Zoho-ready CSVs or sync via API.',
    outcome: 'Clean 1-to-1 ledger alignment and dramatically faster month-end close.',
  },
  {
    title: 'Procurement Approval Thresholds for Mills & Factories',
    tag: 'Manufacturing',
    problem: 'High-value raw material orders need management sign-off and quality specs attached to every order.',
    workflow: 'Set auto-approval threshold (e.g. ₹5,00,000) in Deal Settings → larger POs automatically pause at Pending Approval → monitor SKU stock alerts & assay notes.',
    outcome: 'Controlled spend without slowing down routine smaller orders.',
  },
  {
    title: 'Dedicated Client Workspaces for CA Firms',
    tag: 'Advisory',
    problem: 'Standardizing PO, bill approval, and bank matching workflows across multiple SME clients.',
    workflow: 'Deploy one isolated PostgreSQL-backed instance per company, configure prefixes & GST defaults in Deal Settings, and export directly to each client’s Zoho Books.',
    outcome: 'Clean data separation and repeatable monthly accounting SOPs.',
  },
]

export default function SystemGuidePage({ isPublic = false }) {
  const [tab, setTab] = useState('overview')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 1080 }}>
      {/* Hero Banner */}
      <section
        className="n-table-card"
        style={{
          padding: '22px 24px',
          background: 'linear-gradient(135deg, #fdfaf6 0%, #fff7eb 100%)',
          border: '1px solid var(--border)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <div style={{ maxWidth: 700 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <span className="n-pill n-pill-pending_approval" style={{ fontWeight: 600 }}>
              <BookOpen size={12} style={{ marginRight: 4, verticalAlign: -2 }} />
              System Guide
            </span>
            <span className="n-pill n-pill-paid">PostgreSQL &amp; SQLite Ready</span>
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--brand-brown)', margin: '0 0 6px' }}>
            How Nucleus Open Works — Workflows, Modules &amp; Use Cases
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
            Your end-to-end B2B Trade, Procurement, Accounts Payable/Receivable, Banking, and Zoho Books workspace.
            Explore how each step connects, automate approvals and payouts, and follow practical setup guides below.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {isPublic ? (
            <Link to="/" className="btn btn-primary">
              <span>Go to Sign In</span>
              <ArrowRight size={15} />
            </Link>
          ) : (
            <>
              <Link to="/sales/purchase-orders" className="btn btn-primary btn-sm">
                <span>Open Purchase Orders</span>
                <ArrowRight size={14} />
              </Link>
              <Link to="/sales/deal-settings" className="btn btn-secondary btn-sm">
                <Sliders size={14} />
                <span>Deal Settings</span>
              </Link>
            </>
          )}
        </div>
      </section>

      {/* Main Tabbed Guide Card */}
      <section className="n-table-card">
        <div className="n-seg-tabs" role="tablist" aria-label="System guide sections">
          {GUIDE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`n-seg-tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ padding: '20px 22px' }}>
          {tab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div>
                <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Layers size={16} color="var(--brand-brown)" />
                  End-to-End 12-Step Business Lifecycle
                </h2>
                <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 14px' }}>
                  {isPublic
                    ? 'Sign in to jump directly into any module shown below.'
                    : 'Click any step to open that module directly in your workspace.'}
                </p>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                    gap: 12,
                  }}
                >
                  {LIFECYCLE_STEPS.map((item) => {
                    const cardInner = (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <span
                            className="tabular"
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: 6,
                              background: 'var(--brand-brown)',
                              color: '#fff',
                            }}
                          >
                            STEP {item.step}
                          </span>
                          {!isPublic && <ArrowRight size={13} color="var(--text-muted)" />}
                        </div>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                          {item.desc}
                        </div>
                      </>
                    )
                    const cardStyle = {
                      display: 'block',
                      textDecoration: 'none',
                      padding: '13px 14px',
                      borderRadius: 10,
                      border: '1px solid var(--border)',
                      background: '#fff',
                    }
                    return isPublic ? (
                      <div key={item.step} style={cardStyle}>
                        {cardInner}
                      </div>
                    ) : (
                      <Link key={item.step} to={item.route} style={cardStyle}>
                        {cardInner}
                      </Link>
                    )
                  })}
                </div>
              </div>

              <div>
                <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Zap size={16} color="#d97706" />
                  Built-In Backend Automations
                </h2>
                <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
                  <table className="n-table">
                    <thead>
                      <tr>
                        <th style={{ width: '28%' }}>User Action</th>
                        <th>Automatic System Effect</th>
                      </tr>
                    </thead>
                    <tbody>
                      {AUTOMATED_TRIGGERS.map(([action, effect]) => (
                        <tr key={action}>
                          <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{action}</td>
                          <td style={{ color: 'var(--text-secondary)' }}>{effect}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'modules' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {MODULE_GROUPS.map((group) => {
                const Icon = group.icon
                return (
                  <div key={group.title}>
                    <h2 style={{ fontSize: 14, fontWeight: 700, color: 'var(--brand-brown)', margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Icon size={15} />
                      {group.title}
                    </h2>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                        gap: 10,
                      }}
                    >
                      {group.items.map((mod) => (
                        <div
                          key={mod.name}
                          style={{
                            border: '1px solid var(--border)',
                            borderRadius: 10,
                            padding: '13px 15px',
                            background: '#fff',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: 10,
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                              <strong style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>{mod.name}</strong>
                              <code style={{ fontSize: 10.5, color: 'var(--text-muted)', background: 'var(--surface-subtle)', padding: '2px 6px', borderRadius: 4 }}>
                                {mod.to}
                              </code>
                            </div>
                            <p style={{ fontSize: 12.2, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.48 }}>
                              {mod.desc}
                            </p>
                          </div>
                          {!isPublic && (
                            <Link to={mod.to} className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
                              <span>Open {mod.name}</span>
                              <ArrowRight size={13} />
                            </Link>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {tab === 'use-cases' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
                gap: 14,
              }}
            >
              {USE_CASES.map((uc) => (
                <div
                  key={uc.title}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: '16px 16px',
                    background: '#fff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 9,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--brand-brown)', margin: 0, lineHeight: 1.35 }}>
                      {uc.title}
                    </h3>
                    <span className="n-pill n-pill-draft" style={{ flexShrink: 0 }}>{uc.tag}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    <strong style={{ color: 'var(--text-primary)' }}>Challenge:</strong> {uc.problem}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    <strong style={{ color: 'var(--text-primary)' }}>Workflow:</strong> {uc.workflow}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: '#166534',
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: 8,
                      padding: '8px 10px',
                      lineHeight: 1.45,
                      marginTop: 'auto',
                    }}
                  >
                    <CheckCircle2 size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
                    <strong>Outcome:</strong> {uc.outcome}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'zoho-bank' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
              <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16, background: '#fff' }}>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--brand-brown)', margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Building2 size={16} />
                  Corporate Bank Bulk Payout CSV
                </h3>
                <ol style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.65, paddingLeft: 18, margin: 0 }}>
                  <li>Add company debit accounts under <strong>Integrations → Bank Modules</strong> (IFSC validated).</li>
                  <li>Verify vendor bank details (Account #, IFSC) during <strong>Onboarding &amp; KYC</strong>.</li>
                  <li>Approve Payment Requests in <strong>Accounts → Payment Requests</strong>.</li>
                  <li>Record payouts in <strong>Purchases → Vendor Payouts</strong> and click <strong>Export Bank CSV</strong>.</li>
                  <li>Upload the NEFT/RTGS batch file into HDFC / ICICI / Axis / Kotak corporate banking, then enter the returned UTR.</li>
                </ol>
              </div>

              <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16, background: '#fff' }}>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--brand-brown)', margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Upload size={16} />
                  Bank Statement CSV Auto-Match
                </h3>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55, margin: '0 0 8px' }}>
                  Drop your bank statement CSV in <strong>Integrations → Bank Modules → Import &amp; Auto-Match</strong>.
                </p>
                <ul style={{ fontSize: 12.2, color: 'var(--text-secondary)', lineHeight: 1.6, paddingLeft: 18, margin: 0 }}>
                  <li>Supports Debit/Credit or signed Amount columns, Date, Narration &amp; UTR/Ref.</li>
                  <li>Duplicate UTRs are skipped automatically on re-upload.</li>
                  <li>Narration strings referencing an existing <code>INV-xxxx</code> or <code>BILL-xxxx</code> auto-flag as <strong>Review</strong>.</li>
                </ul>
              </div>

              <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16, background: '#fff' }}>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--brand-brown)', margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <FileSpreadsheet size={16} />
                  Zoho Books Sync &amp; 5 CSV Exports
                </h3>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55, margin: '0 0 8px' }}>
                  Works zero-cost via Zoho-ready CSV exports right away, or connect live credentials via env vars.
                </p>
                <ul style={{ fontSize: 12.2, color: 'var(--text-secondary)', lineHeight: 1.6, paddingLeft: 18, margin: 0 }}>
                  <li><strong>5 Exports:</strong> <code>contacts</code>, <code>items</code>, <code>bills</code>, <code>invoices</code>, <code>payments</code>.</li>
                  <li>Save 1-to-1 Zoho ID mappings once under <strong>Integrations → Zoho Books Sync</strong>.</li>
                  <li>Live test requires <code>ZOHO_ACCESS_TOKEN</code> &amp; <code>ZOHO_ORG_ID</code> on the server.</li>
                </ul>
              </div>

              <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16, background: '#fff' }}>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--brand-brown)', margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <CreditCard size={16} />
                  Optional Live Comms &amp; Alerts
                </h3>
                <ul style={{ fontSize: 12.2, color: 'var(--text-secondary)', lineHeight: 1.65, paddingLeft: 18, margin: 0 }}>
                  <li><strong>Twilio SMS OTP:</strong> Set <code>TWILIO_ACCOUNT_SID</code>, <code>TWILIO_AUTH_TOKEN</code> &amp; <code>TWILIO_FROM_NUMBER</code> for live <code>+91</code> SMS OTP delivery.</li>
                  <li><strong>Slack Alerts:</strong> Set <code>SLACK_WEBHOOK_URL</code> and verify directly from <strong>Tools &amp; API Hub</strong>.</li>
                  <li><strong>Workspace Links:</strong> Link Jira, Confluence, Coda, Figma, Retool &amp; Frappe URLs inside <strong>Deal Settings</strong>.</li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'tips' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
                <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16, background: '#fff' }}>
                  <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--brand-brown)', margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 7 }}>
                    <ShieldCheck size={16} />
                    Security &amp; Production Flags
                  </h3>
                  <ul style={{ fontSize: 12.2, color: 'var(--text-secondary)', lineHeight: 1.65, paddingLeft: 18, margin: 0 }}>
                    <li><code>DATABASE_URL</code> — switches automatically to permanent PostgreSQL storage (falls back to SQLite locally).</li>
                    <li><code>DISABLE_DEMO_LOGIN=true</code> — hides the 1-click Demo Workspace button on the login screen.</li>
                    <li><code>DISABLE_DEMO_OTP=true</code> — hides inline demo OTP hints when using live SMS OTP.</li>
                    <li><code>COOKIE_SECURE=true</code> — enforces HTTPS-only session cookies in production.</li>
                    <li><code>ADMIN_EMAIL</code> / <code>ADMIN_PASSWORD</code> — configure strong first-boot admin credentials.</li>
                  </ul>
                </div>

                <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16, background: '#fff' }}>
                  <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--brand-brown)', margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 7 }}>
                    <FileText size={16} />
                    Document Vault &amp; Data Hygiene
                  </h3>
                  <ul style={{ fontSize: 12.2, color: 'var(--text-secondary)', lineHeight: 1.65, paddingLeft: 18, margin: 0 }}>
                    <li><strong>File Uploads:</strong> Supports <code>PDF</code>, <code>PNG</code>, <code>JPG</code>, <code>WEBP</code> &amp; <code>CSV</code> up to <strong>5 MB</strong>, stored permanently in the database <code>documents</code> table (no ephemeral disk loss).</li>
                    <li><strong>Clean-Slate Default:</strong> Fresh deployments start with zero mock transactions unless <code>SEED_DEMO_DATA=true</code> is explicitly set.</li>
                    <li><strong>Safe Reset:</strong> Admins can wipe test data anytime under <strong>Deal Settings → Data &amp; Security</strong> (requires typing <code>CLEAN</code>).</li>
                  </ul>
                </div>
              </div>

              <div
                style={{
                  border: '1px solid #fde68a',
                  background: '#fffbeb',
                  borderRadius: 10,
                  padding: '13px 16px',
                  fontSize: 12.5,
                  color: '#78350f',
                  lineHeight: 1.55,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                }}
              >
                <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Quick Tip — Start Clean:</strong> Visit <strong>Deal Settings</strong> first to set your company name, GSTIN, default bank details, numbering prefixes (PO, INV, BILL, PR, CHN, AUC, PAY), GST/TDS defaults, and auto-approval threshold. Everything else flows automatically from those defaults.
                </div>
              </div>

              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: '12px 16px',
                  fontSize: 12,
                  color: 'var(--text-muted)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 14,
                  alignItems: 'center',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Lock size={13} /> Salted <code>scrypt</code> password hashing
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <CheckCircle2 size={13} /> <code>HttpOnly</code> DB-backed sessions
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Truck size={13} /> 23 PostgreSQL &amp; SQLite tables
                </span>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
