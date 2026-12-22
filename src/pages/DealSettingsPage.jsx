import { useCallback, useEffect, useState } from 'react'
import { Save, Trash2 } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'

export default function DealSettingsPage() {
  const { notify } = useToast()
  const [settings, setSettings] = useState(null)
  const [dataSummary, setDataSummary] = useState(null)
  const [saving, setSaving] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [cleaning, setCleaning] = useState(false)

  const load = useCallback(async () => {
    try {
      const [s, sum] = await Promise.all([
        api('/api/settings'),
        api('/api/admin/data-summary'),
      ])
      setSettings(s)
      setDataSummary(sum)
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await api('/api/settings', { method: 'PUT', body: settings })
      setSettings(updated)
      notify('Deal settings saved')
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
      notify('All operational records cleared — workspace is now a clean slate!')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setCleaning(false)
    }
  }

  if (!settings) return <div className="n-loading-bar">Loading settings...</div>

  return (
    <div>
      <form className="n-table-card" style={{ maxWidth: 760, padding: 24 }} onSubmit={handleSave}>
        <h2 style={{ fontSize: 17, marginBottom: 4 }}>Organization &amp; Deal Settings</h2>
        <p className="cell-sub" style={{ margin: '0 0 18px' }}>
          Configure legal company details, numbering prefixes, default GST rate, and PO approval thresholds.
        </p>

        <div className="form-grid">
          <div className="field span-2">
            <label className="field-label">Organization Legal Name</label>
            <input className="input" value={settings.company_name || ''} onChange={(e) => setSettings({ ...settings, company_name: e.target.value })} />
          </div>

          <div className="field">
            <label className="field-label">Company GSTIN</label>
            <input className="input tabular" placeholder="e.g. 07AABCN4821F1Z5" value={settings.company_gstin || ''} onChange={(e) => setSettings({ ...settings, company_gstin: e.target.value })} />
          </div>

          <div className="field">
            <label className="field-label">Default Payment Terms</label>
            <select className="select" value={settings.default_payment_terms || 'Net 15'} onChange={(e) => setSettings({ ...settings, default_payment_terms: e.target.value })}>
              <option>Advance 100%</option>
              <option>Advance 25%</option>
              <option>Net 7</option>
              <option>Net 15</option>
              <option>Net 21</option>
              <option>Net 30</option>
              <option>LC 30 Days</option>
            </select>
          </div>

          <div className="field span-2">
            <label className="field-label">Registered Address</label>
            <input className="input" placeholder="Full registered business address" value={settings.company_address || ''} onChange={(e) => setSettings({ ...settings, company_address: e.target.value })} />
          </div>

          <div className="field">
            <label className="field-label">PO Number Prefix</label>
            <input className="input tabular" value={settings.po_prefix || 'PO-2026-'} onChange={(e) => setSettings({ ...settings, po_prefix: e.target.value })} />
          </div>

          <div className="field">
            <label className="field-label">Invoice Number Prefix</label>
            <input className="input tabular" value={settings.invoice_prefix || 'INV-2026-'} onChange={(e) => setSettings({ ...settings, invoice_prefix: e.target.value })} />
          </div>

          <div className="field">
            <label className="field-label">Default GST Rate (%)</label>
            <select className="select" value={settings.default_gst_rate || '5'} onChange={(e) => setSettings({ ...settings, default_gst_rate: e.target.value })}>
              <option value="0">0%</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
            </select>
          </div>

          <div className="field">
            <label className="field-label">Auto-Approval Threshold (INR)</label>
            <input type="number" className="input tabular" value={settings.auto_approve_threshold || '500000'} onChange={(e) => setSettings({ ...settings, auto_approve_threshold: e.target.value })} />
          </div>

          <div className="field span-2">
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}>
              <input
                type="checkbox"
                checked={settings.require_approval_above_threshold === 'true'}
                onChange={(e) => setSettings({ ...settings, require_approval_above_threshold: String(e.target.checked) })}
              />
              <span>Require manual manager approval for Purchase Orders above threshold</span>
            </label>
          </div>
        </div>

        <div style={{ marginTop: 22, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={15} /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {dataSummary && (
        <section className="n-danger-card">
          <h3>Data Management &amp; Clean Slate</h3>
          <p className="cell-sub" style={{ margin: '0 0 8px' }}>
            Database:{' '}
            <strong>{dataSummary.databaseEngine === 'postgres' ? 'PostgreSQL (Permanent Cloud Storage)' : 'Local SQLite (set DATABASE_URL for permanent free Postgres)'}</strong>
            <br />
            Current operational records: <strong>{dataSummary.total}</strong>. Demo login:{' '}
            <strong>{dataSummary.demoLoginEnabled ? 'Enabled' : 'Disabled'}</strong> · Inline OTP:{' '}
            <strong>{dataSummary.demoOtpEnabled ? 'Enabled' : 'Disabled'}</strong>.
            <br />
            Set <code>DISABLE_DEMO_LOGIN=true</code> and <code>DISABLE_DEMO_OTP=true</code> in Render environment variables whenever you&apos;re ready to lock down authentication.
          </p>

          <div className="n-summary-chips">
            <span className="n-summary-chip">POs: {dataSummary.counts?.purchase_orders ?? 0}</span>
            <span className="n-summary-chip">Bills: {dataSummary.counts?.purchase_bills ?? 0}</span>
            <span className="n-summary-chip">Payment Requests: {dataSummary.counts?.payment_requests ?? 0}</span>
            <span className="n-summary-chip">Invoices: {dataSummary.counts?.invoices ?? 0}</span>
            <span className="n-summary-chip">Parties: {dataSummary.counts?.parties ?? 0}</span>
            <span className="n-summary-chip">SKUs: {dataSummary.counts?.skus ?? 0}</span>
            <span className="n-summary-chip">Payments: {dataSummary.counts?.customer_payments ?? 0}</span>
            <span className="n-summary-chip">Transactions: {dataSummary.counts?.bank_transactions ?? 0}</span>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ maxWidth: 240 }}
              placeholder="Type CLEAN to wipe all records"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
            />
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
          <div className="n-micro" style={{ marginTop: 8 }}>
            Clears all transactional and master rows (POs, bills, requests, invoices, parties, SKUs, payments, transactions, chats) while keeping your user account and Deal Settings intact.
          </div>
        </section>
      )}
    </div>
  )
}
