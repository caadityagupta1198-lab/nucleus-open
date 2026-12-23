import { useCallback, useEffect, useState } from 'react'
import { Save, Trash2 } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'

const SECTIONS = [
  { key: 'company', label: 'Company & Bank' },
  { key: 'numbering', label: 'Numbering Series' },
  { key: 'trade', label: 'Trade, GST & Approvals' },
  { key: 'integrations', label: 'Zoho & Workspace Links' },
  { key: 'data', label: 'Data & Security' },
]

export default function DealSettingsPage() {
  const { notify } = useToast()
  const [settings, setSettings] = useState(null)
  const [dataSummary, setDataSummary] = useState(null)
  const [section, setSection] = useState('company')
  const [saving, setSaving] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [cleaning, setCleaning] = useState(false)

  const load = useCallback(async () => {
    try {
      const [s, sum] = await Promise.all([api('/api/settings'), api('/api/admin/data-summary')])
      setSettings(s)
      setDataSummary(sum)
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  function set(key, value) {
    setSettings((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await api('/api/settings', { method: 'PUT', body: settings })
      setSettings(updated)
      notify('Deal settings saved permanently')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleCleanData() {
    if (confirmText.trim().toUpperCase() !== 'CLEAN') return
    setCleaning(true)
    try {
      const res = await api('/api/admin/clean-data', { method: 'POST', body: { confirm: 'CLEAN_DATA' } })
      setDataSummary((prev) => ({ ...prev, counts: res.counts, total: res.total }))
      setConfirmText('')
      notify('All operational records cleared — clean slate ready!')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setCleaning(false)
    }
  }

  if (!settings) return <div className="n-loading-bar">Loading deal settings...</div>

  return (
    <div>
      <section className="n-table-card" style={{ maxWidth: 920 }}>
        <div className="n-seg-tabs" role="tablist" aria-label="Settings sections">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={section === s.key}
              className={`n-seg-tab ${section === s.key ? 'active' : ''}`}
              onClick={() => setSection(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>

        <form style={{ padding: 24 }} onSubmit={handleSave}>
          {section === 'company' && (
            <div className="form-grid">
              <div className="field span-2">
                <label className="field-label">Organization Legal Name</label>
                <input className="input" value={settings.company_name || ''} onChange={(e) => set('company_name', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Company GSTIN</label>
                <input className="input tabular" placeholder="07AABCN4821F1Z5" value={settings.company_gstin || ''} onChange={(e) => set('company_gstin', e.target.value.toUpperCase())} />
              </div>
              <div className="field">
                <label className="field-label">Company PAN</label>
                <input className="input tabular" placeholder="AABCN4821F" value={settings.company_pan || ''} onChange={(e) => set('company_pan', e.target.value.toUpperCase())} />
              </div>
              <div className="field span-2">
                <label className="field-label">Registered Business Address</label>
                <input className="input" placeholder="Full registered address for POs and invoices" value={settings.company_address || ''} onChange={(e) => set('company_address', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Primary Bank Name (for invoices)</label>
                <input className="input" placeholder="HDFC Bank / ICICI Bank" value={settings.company_bank_name || ''} onChange={(e) => set('company_bank_name', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Account Number</label>
                <input className="input tabular" placeholder="502000..." value={settings.company_bank_account || ''} onChange={(e) => set('company_bank_account', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">IFSC Code</label>
                <input className="input tabular" placeholder="HDFC0001234" value={settings.company_bank_ifsc || ''} onChange={(e) => set('company_bank_ifsc', e.target.value.toUpperCase())} />
              </div>
              <div className="field">
                <label className="field-label">Currency</label>
                <select className="select" value={settings.currency || 'INR'} onChange={(e) => set('currency', e.target.value)}>
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                </select>
              </div>
            </div>
          )}

          {section === 'numbering' && (
            <div className="form-grid-3">
              <div className="field">
                <label className="field-label">PO Prefix</label>
                <input className="input tabular" value={settings.po_prefix || 'PO-2026-'} onChange={(e) => set('po_prefix', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Invoice Prefix</label>
                <input className="input tabular" value={settings.invoice_prefix || 'INV-2026-'} onChange={(e) => set('invoice_prefix', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Purchase Bill Prefix</label>
                <input className="input tabular" value={settings.bill_prefix || 'PB/26-27/'} onChange={(e) => set('bill_prefix', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Payment Request Prefix</label>
                <input className="input tabular" value={settings.pr_prefix || 'PR-'} onChange={(e) => set('pr_prefix', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Customer Payment Prefix</label>
                <input className="input tabular" value={settings.payment_prefix || 'CP/26-27/'} onChange={(e) => set('payment_prefix', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Challan / Dispatch Prefix</label>
                <input className="input tabular" value={settings.challan_prefix || 'CHN-2026-'} onChange={(e) => set('challan_prefix', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">RFQ / Auction Prefix</label>
                <input className="input tabular" value={settings.rfq_prefix || 'RFQ-2026-'} onChange={(e) => set('rfq_prefix', e.target.value)} />
              </div>
            </div>
          )}

          {section === 'trade' && (
            <div className="form-grid">
              <div className="field">
                <label className="field-label">Default Payment Terms</label>
                <select className="select" value={settings.default_payment_terms || 'Net 15'} onChange={(e) => set('default_payment_terms', e.target.value)}>
                  <option>Advance 100%</option>
                  <option>Advance 25%</option>
                  <option>Net 7</option>
                  <option>Net 15</option>
                  <option>Net 21</option>
                  <option>Net 30</option>
                  <option>LC 30 Days</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">Default Delivery Type</label>
                <select className="select" value={settings.default_delivery_type || 'FOR'} onChange={(e) => set('default_delivery_type', e.target.value)}>
                  <option>FOR</option>
                  <option>Ex-Factory</option>
                  <option>Ex-Mill</option>
                  <option>FOB</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">Default GST Rate (%)</label>
                <select className="select" value={settings.default_gst_rate || '5'} onChange={(e) => set('default_gst_rate', e.target.value)}>
                  <option value="0">0%</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">Default TDS Rate (%) — Sec 194Q / 194C</label>
                <select className="select" value={settings.default_tds_rate || '0.1'} onChange={(e) => set('default_tds_rate', e.target.value)}>
                  <option value="0">0%</option>
                  <option value="0.1">0.1% (194Q Goods)</option>
                  <option value="1">1% (194C Individual)</option>
                  <option value="2">2% (194C Company)</option>
                  <option value="10">10% (194J Services)</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">PO Auto-Approval Threshold (INR)</label>
                <input type="number" className="input tabular" value={settings.auto_approve_threshold || '500000'} onChange={(e) => set('auto_approve_threshold', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Default Party Credit Limit (INR)</label>
                <input type="number" className="input tabular" value={settings.default_credit_limit || '2500000'} onChange={(e) => set('default_credit_limit', e.target.value)} />
              </div>
              <div className="field span-2" style={{ gap: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}>
                  <input type="checkbox" checked={settings.require_approval_above_threshold === 'true'} onChange={(e) => set('require_approval_above_threshold', String(e.target.checked))} />
                  <span>Require manual manager approval for Purchase Orders above threshold</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}>
                  <input type="checkbox" checked={settings.allow_partial_dispatch === 'true'} onChange={(e) => set('allow_partial_dispatch', String(e.target.checked))} />
                  <span>Allow partial vehicle dispatches against a single PO</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}>
                  <input type="checkbox" checked={settings.enable_ewaybill === 'true'} onChange={(e) => set('enable_ewaybill', String(e.target.checked))} />
                  <span>Prompt for e-WayBill reference on dispatches above ₹50,000</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}>
                  <input type="checkbox" checked={settings.enable_einvoice === 'true'} onChange={(e) => set('enable_einvoice', String(e.target.checked))} />
                  <span>Enable e-Invoice IRN/QR tracking fields on sales invoices</span>
                </label>
              </div>
            </div>
          )}

          {section === 'integrations' && (
            <div className="form-grid">
              <div className="field">
                <label className="field-label">Zoho Books Organization ID</label>
                <input className="input tabular" placeholder="e.g. 60012345678" value={settings.zoho_org_id || ''} onChange={(e) => set('zoho_org_id', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Zoho Region</label>
                <select className="select" value={settings.zoho_region || 'in'} onChange={(e) => set('zoho_region', e.target.value)}>
                  <option value="in">India (.in — zohoapis.in)</option>
                  <option value="com">US (.com — zohoapis.com)</option>
                  <option value="eu">EU (.eu — zohoapis.eu)</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">Atlassian Jira URL</label>
                <input className="input" placeholder="https://yourteam.atlassian.net" value={settings.doc_link_jira || ''} onChange={(e) => set('doc_link_jira', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Confluence Wiki URL</label>
                <input className="input" placeholder="https://yourteam.atlassian.net/wiki" value={settings.doc_link_confluence || ''} onChange={(e) => set('doc_link_confluence', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Coda / Notion Docs URL</label>
                <input className="input" placeholder="https://coda.io/d/..." value={settings.doc_link_coda || ''} onChange={(e) => set('doc_link_coda', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Figma / Penpot Design URL</label>
                <input className="input" placeholder="https://figma.com/file/..." value={settings.doc_link_figma || ''} onChange={(e) => set('doc_link_figma', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Retool / Appsmith Internal Tools URL</label>
                <input className="input" placeholder="https://..." value={settings.doc_link_retool || ''} onChange={(e) => set('doc_link_retool', e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">Frappe / ERPNext URL</label>
                <input className="input" placeholder="https://..." value={settings.doc_link_frappe || ''} onChange={(e) => set('doc_link_frappe', e.target.value)} />
              </div>
              <div className="field span-2">
                <label className="field-label">Doppler / Infisical Secrets Dashboard URL</label>
                <input className="input" placeholder="https://dashboard.doppler.com/..." value={settings.doc_link_doppler || ''} onChange={(e) => set('doc_link_doppler', e.target.value)} />
              </div>
              <div className="field span-2">
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}>
                  <input type="checkbox" checked={settings.enable_auto_zoho_queue === 'true'} onChange={(e) => set('enable_auto_zoho_queue', String(e.target.checked))} />
                  <span>Flag new Bills, Invoices, and Payouts for Zoho Books sync queue</span>
                </label>
              </div>
            </div>
          )}

          {section === 'data' && dataSummary && (
            <div>
              <div className="detail-section" style={{ marginBottom: 16 }}>
                <h3>Environment Status</h3>
                <div className="info-grid">
                  <div className="info-item">
                    <div className="label">Database Engine</div>
                    <div className="value">{dataSummary.databaseEngine === 'postgres' ? 'PostgreSQL (Permanent Cloud Storage)' : 'Local SQLite'}</div>
                  </div>
                  <div className="info-item">
                    <div className="label">Auth Shortcuts</div>
                    <div className="value">Demo: {dataSummary.demoLoginEnabled ? 'On' : 'Off'} · Inline OTP: {dataSummary.demoOtpEnabled ? 'On' : 'Off'}</div>
                  </div>
                </div>
                <div className="n-micro" style={{ marginTop: 10 }}>
                  Secrets live securely in Render Environment Variables (never stored in code). Add <code>DISABLE_DEMO_LOGIN=true</code> and <code>DISABLE_DEMO_OTP=true</code> when ready to lock down auth.
                </div>
              </div>

              <div className="n-danger-card" style={{ marginTop: 0, maxWidth: '100%' }}>
                <h3>Data Management &amp; Clean Slate</h3>
                <p className="cell-sub" style={{ margin: '0 0 8px' }}>
                  Total operational records: <strong>{dataSummary.total}</strong>.
                </p>
                <div className="n-summary-chips">
                  <span className="n-summary-chip">POs: {dataSummary.counts?.purchase_orders ?? 0}</span>
                  <span className="n-summary-chip">Bills: {dataSummary.counts?.purchase_bills ?? 0}</span>
                  <span className="n-summary-chip">Payment Requests: {dataSummary.counts?.payment_requests ?? 0}</span>
                  <span className="n-summary-chip">Vendor Payouts: {dataSummary.counts?.vendor_payments ?? 0}</span>
                  <span className="n-summary-chip">Invoices: {dataSummary.counts?.invoices ?? 0}</span>
                  <span className="n-summary-chip">Parties: {dataSummary.counts?.parties ?? 0}</span>
                  <span className="n-summary-chip">SKUs: {dataSummary.counts?.skus ?? 0}</span>
                  <span className="n-summary-chip">Uploaded Docs: {dataSummary.counts?.documents ?? 0}</span>
                  <span className="n-summary-chip">Transactions: {dataSummary.counts?.bank_transactions ?? 0}</span>
                </div>

                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input className="input" style={{ maxWidth: 240 }} placeholder="Type CLEAN to wipe all records" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
                  <button
                    id="btn-clean-data"
                    type="button"
                    className="btn btn-danger"
                    disabled={cleaning || confirmText.trim().toUpperCase() !== 'CLEAN' || dataSummary.total === 0}
                    onClick={handleCleanData}
                  >
                    <Trash2 size={15} /> {cleaning ? 'Clearing...' : 'Clean All Operational Data'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {section !== 'data' && (
            <div style={{ marginTop: 22, display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={15} /> {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          )}
        </form>
      </section>
    </div>
  )
}
