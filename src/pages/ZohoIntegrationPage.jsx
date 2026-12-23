import { useCallback, useEffect, useState } from 'react'
import { Download, Link2, RefreshCw, Trash2 } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDateTime } from '../utils/format.js'

const EXPORTS = [
  { key: 'contacts', label: 'Contacts (Parties)', desc: 'Customers & Vendors with GSTIN, PAN & payment terms' },
  { key: 'items', label: 'Items (SKUs)', desc: 'Commodities with HSN, unit rate & GST tax name' },
  { key: 'bills', label: 'Purchase Bills', desc: 'Vendor bills with SubTotal, GST, TDS & balance due' },
  { key: 'invoices', label: 'Sales Invoices', desc: 'Customer invoices linked to PO references' },
  { key: 'payments', label: 'Vendor Payments', desc: 'Executed payouts with mode, UTR & TDS' },
]

export default function ZohoIntegrationPage() {
  const { notify } = useToast()
  const [mappings, setMappings] = useState([])
  const [parties, setParties] = useState([])
  const [skus, setSkus] = useState([])
  const [bills, setBills] = useState([])
  const [invoices, setInvoices] = useState([])
  const [testResult, setTestResult] = useState(null)
  const [busy, setBusy] = useState(false)

  const [form, setForm] = useState({
    entity_type: 'contact',
    local_id: '',
    local_label: '',
    zoho_id: '',
    zoho_name: '',
  })

  const load = useCallback(async () => {
    try {
      const [m, p, s, b, i] = await Promise.all([
        api('/api/zoho/mappings'),
        api('/api/parties'),
        api('/api/skus'),
        api('/api/purchase-bills'),
        api('/api/invoices'),
      ])
      setMappings(m || [])
      setParties(p || [])
      setSkus(s || [])
      setBills(b?.data || [])
      setInvoices(i || [])
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function handleTest() {
    setBusy(true)
    try {
      const res = await api('/api/zoho/test-connection', { method: 'POST' })
      setTestResult(res)
      notify(res.message, res.connected ? 'success' : 'info')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleAddMapping(e) {
    e.preventDefault()
    if (!form.local_label || !form.zoho_id) return
    setBusy(true)
    try {
      await api('/api/zoho/mappings', { method: 'POST', body: form })
      setForm({ entity_type: form.entity_type, local_id: '', local_label: '', zoho_id: '', zoho_name: '' })
      notify('Zoho Books ID mapping saved!')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(id) {
    await api(`/api/zoho/mappings/${id}`, { method: 'DELETE' })
    load()
  }

  const localOptions = form.entity_type === 'contact'
    ? parties.map((x) => ({ id: x.id, label: x.name }))
    : form.entity_type === 'item'
      ? skus.map((x) => ({ id: x.id, label: `${x.code} — ${x.name}` }))
      : form.entity_type === 'bill'
        ? bills.map((x) => ({ id: x.id, label: x.bill_number }))
        : form.entity_type === 'invoice'
          ? invoices.map((x) => ({ id: x.id, label: x.invoice_number }))
          : []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className="n-table-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ fontSize: 18 }}>Zoho Books Integration &amp; Mapping</h2>
            <div className="cell-sub">
              Map Naitya Portal parties, SKUs, purchase bills, invoices, and bank payments directly to Zoho Books IDs.
              Set <code>ZOHO_ACCESS_TOKEN</code> and <code>ZOHO_ORG_ID</code> in Render Environment for live API sync.
            </div>
          </div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={handleTest}>
            <RefreshCw size={15} /> Test Zoho Connection
          </button>
        </div>

        {testResult && (
          <div className={`login-alert ${testResult.connected ? 'login-alert-info' : 'login-alert-info'}`} style={{ marginTop: 14, marginBottom: 0 }}>
            <strong>{testResult.connected ? 'Live API Connected:' : 'CSV / Mapping Mode Active:'}</strong> {testResult.message}
          </div>
        )}
      </section>

      {/* 1-Click Zoho Books CSV Exports */}
      <section className="n-table-card" style={{ padding: 20 }}>
        <h3 style={{ fontSize: 15, marginBottom: 12 }}>Zoho Books Ready-to-Import CSV Exports</h3>
        <div className="cards-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
          {EXPORTS.map((ex) => (
            <div key={ex.key} className="detail-section" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{ex.label}</div>
                <div className="n-micro" style={{ marginTop: 4 }}>{ex.desc}</div>
              </div>
              <a href={`/api/zoho/export/${ex.key}`} className="n-outline-btn" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <Download size={13} /> Export CSV
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* Entity Mapping Form */}
      <section className="n-table-card" style={{ padding: 20 }}>
        <h3 style={{ fontSize: 15, marginBottom: 12 }}>Map Naitya Portal Record ↔ Zoho Books ID</h3>
        <form onSubmit={handleAddMapping} className="form-grid-3" style={{ alignItems: 'end', marginBottom: 18 }}>
          <div className="field">
            <label className="field-label">Entity Type</label>
            <select className="select" value={form.entity_type} onChange={(e) => setForm({ entity_type: e.target.value, local_id: '', local_label: '', zoho_id: '', zoho_name: '' })}>
              <option value="contact">Contact (Party)</option>
              <option value="item">Item (SKU)</option>
              <option value="bill">Purchase Bill</option>
              <option value="invoice">Sales Invoice</option>
              <option value="account">Bank / Chart of Account</option>
              <option value="tax">Tax Rate (GST)</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label">Naitya Portal Record *</label>
            {localOptions.length > 0 ? (
              <select
                className="select"
                value={form.local_id}
                onChange={(e) => {
                  const opt = localOptions.find((o) => String(o.id) === e.target.value)
                  setForm({ ...form, local_id: e.target.value, local_label: opt?.label || '' })
                }}
                required
              >
                <option value="">Choose record</option>
                {localOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            ) : (
              <input className="input" placeholder="e.g. HDFC Current A/C" value={form.local_label} onChange={(e) => setForm({ ...form, local_label: e.target.value })} required />
            )}
          </div>
          <div className="field">
            <label className="field-label">Zoho Books ID *</label>
            <input className="input tabular" placeholder="e.g. 241890000001234" value={form.zoho_id} onChange={(e) => setForm({ ...form, zoho_id: e.target.value })} required />
          </div>
          <div className="field span-2">
            <label className="field-label">Zoho Account / Display Label (Optional)</label>
            <input className="input" placeholder="Display name in Zoho Books" value={form.zoho_name} onChange={(e) => setForm({ ...form, zoho_name: e.target.value })} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Link2 size={15} /> Save Mapping
          </button>
        </form>

        <div className="table-scroll">
          {mappings.length === 0 ? (
            <div className="n-empty-card" style={{ padding: 28 }}>
              <p style={{ margin: 0 }}>No Zoho mappings saved yet. Add a mapping above to link records permanently.</p>
            </div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Naitya Portal Record</th>
                  <th>Zoho Books ID</th>
                  <th>Zoho Label</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th className="n-sticky-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {mappings.map((m) => (
                  <tr key={m.id}>
                    <td className="n-nowrap"><span className="badge badge-brown" style={{ textTransform: 'capitalize' }}>{m.entity_type}</span></td>
                    <td style={{ fontWeight: 600 }}>{m.local_label}</td>
                    <td className="tabular n-nowrap">{m.zoho_id}</td>
                    <td>{m.zoho_name || '—'}</td>
                    <td><span className="n-pill n-pill-approved">{m.sync_status}</span></td>
                    <td className="n-nowrap n-micro">{formatDateTime(m.last_synced_at)}</td>
                    <td className="n-sticky-action">
                      <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleDelete(m.id)}>
                        <Trash2 size={14} style={{ color: '#b91c1c' }} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}
