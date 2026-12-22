import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'

export default function DealSettingsPage() {
  const { notify } = useToast()
  const [settings, setSettings] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api('/api/settings').then(setSettings).catch((err) => notify(err.message, 'error'))
  }, [notify])

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await api('/api/settings', { method: 'PUT', body: settings })
      setSettings(updated)
      notify('Deal settings saved to SQLite')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  if (!settings) return <div className="empty-state">Loading settings...</div>

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Deal Settings</h1>
          <p>Configure organization GST details, PO numbering prefixes, payment defaults, and approval thresholds.</p>
        </div>
      </div>

      <form className="card" style={{ maxWidth: 760, padding: 24 }} onSubmit={handleSave}>
        <div className="form-grid">
          <div className="field span-2">
            <label className="field-label">Organization Legal Name</label>
            <input className="input" value={settings.company_name || ''} onChange={(e) => setSettings({ ...settings, company_name: e.target.value })} />
          </div>

          <div className="field">
            <label className="field-label">Company GSTIN</label>
            <input className="input tabular" value={settings.company_gstin || ''} onChange={(e) => setSettings({ ...settings, company_gstin: e.target.value })} />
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
            <input className="input" value={settings.company_address || ''} onChange={(e) => setSettings({ ...settings, company_address: e.target.value })} />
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
    </div>
  )
}
