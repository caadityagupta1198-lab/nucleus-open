import { useCallback, useEffect, useState } from 'react'
import { Landmark, Plus, Trash2, Upload, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'

export default function BankModulePage() {
  const { notify } = useToast()
  const [accounts, setAccounts] = useState([])
  const [showAdd, setShowAdd] = useState(false)
  const [csvText, setCsvText] = useState('')
  const [importResult, setImportResult] = useState(null)
  const [busy, setBusy] = useState(false)

  const [form, setForm] = useState({
    account_name: '',
    bank_name: '',
    account_number: '',
    ifsc: '',
    branch: '',
    account_type: 'Current',
    is_default: true,
    zoho_account_id: '',
  })

  const load = useCallback(async () => {
    try {
      setAccounts(await api('/api/bank-accounts'))
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function handleAddAccount(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/api/bank-accounts', { method: 'POST', body: form })
      setShowAdd(false)
      setForm({ account_name: '', bank_name: '', account_number: '', ifsc: '', branch: '', account_type: 'Current', is_default: false, zoho_account_id: '' })
      notify('Company bank account added')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Remove this bank account?')) return
    await api(`/api/bank-accounts/${id}`, { method: 'DELETE' })
    load()
  }

  async function handleCsvFile(e) {
    const f = e.target.files?.[0]
    if (!f) return
    setCsvText(await f.text())
  }

  async function handleImport(e) {
    e.preventDefault()
    if (!csvText.trim()) return
    setBusy(true)
    try {
      const res = await api('/api/bank/import-csv', { method: 'POST', body: { csv: csvText } })
      setImportResult(res)
      setCsvText('')
      notify(`Imported ${res.imported} bank transactions (${res.skipped} duplicates skipped)`)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className="n-table-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: 18 }}>Company Bank Accounts</h2>
            <div className="cell-sub">Register corporate bank accounts for payouts, statement imports, and Zoho Books mapping.</div>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setShowAdd(true)}>
            <Plus size={15} /> Add Bank Account
          </button>
        </div>

        {accounts.length === 0 ? (
          <div className="n-empty-card" style={{ padding: 28 }}>
            <Landmark size={26} style={{ color: 'var(--brand-brown-muted)' }} />
            <p style={{ marginTop: 8 }}>No bank accounts registered yet. Add your HDFC, ICICI, Axis, SBI, or Kotak corporate account.</p>
          </div>
        ) : (
          <div className="cards-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))' }}>
            {accounts.map((a) => (
              <div key={a.id} className="detail-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{a.bank_name} {Number(a.is_default) === 1 && <span className="n-pill n-pill-approved" style={{ marginLeft: 6 }}>Default</span>}</div>
                    <div className="cell-sub">{a.account_name} · {a.account_type}</div>
                  </div>
                  <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleDelete(a.id)}>
                    <Trash2 size={14} style={{ color: '#b91c1c' }} />
                  </button>
                </div>
                <div className="tabular" style={{ marginTop: 10, fontSize: 14, fontWeight: 600 }}>A/C: {a.account_number}</div>
                <div className="n-micro tabular">IFSC: {a.ifsc}{a.branch ? ` · ${a.branch}` : ''}</div>
                {a.zoho_account_id && <div className="n-micro" style={{ marginTop: 4 }}>Zoho ID: {a.zoho_account_id}</div>}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="n-table-card" style={{ padding: 20 }}>
        <h3 style={{ fontSize: 16, marginBottom: 4 }}>Import Bank Statement CSV (Auto-Match Invoices &amp; Bills)</h3>
        <div className="cell-sub" style={{ marginBottom: 12 }}>
          Upload or paste any CSV with columns like <code>Date, Description, Reference, Debit, Credit</code> (duplicate UTRs are skipped automatically). Matched invoice/bill references land in <strong>Accounts → Transactions → Review</strong>.
        </div>

        <form onSubmit={handleImport} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> Choose Statement CSV
              <input type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={handleCsvFile} />
            </label>
            <span className="n-micro">Or paste rows directly below</span>
          </div>
          <textarea
            rows={5}
            className="textarea tabular"
            placeholder={'Date,Description,Reference,Debit,Credit\n2026-12-23,NEFT INV-2026-0001 Buyer,UTR99887766,0,150000'}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {importResult ? (
              <span className="n-pill n-pill-delivered">
                Imported {importResult.imported} · Skipped {importResult.skipped} duplicates
              </span>
            ) : <span />}
            <button type="submit" className="btn btn-primary" disabled={busy || !csvText.trim()}>
              {busy ? 'Importing...' : 'Import & Auto-Match'}
            </button>
          </div>
        </form>
      </section>

      {showAdd && (
        <div className="overlay" onClick={(e) => e.target === e.currentTarget && setShowAdd(false)}>
          <form className="drawer" style={{ width: 500 }} onSubmit={handleAddAccount}>
            <div className="drawer-header">
              <h2>Add Company Bank Account</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowAdd(false)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              <div className="field">
                <label className="field-label">Account Holder Name *</label>
                <input className="input" value={form.account_name} onChange={(e) => setForm({ ...form, account_name: e.target.value })} required />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label className="field-label">Bank Name *</label>
                  <input className="input" placeholder="HDFC Bank" value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">Account Type</label>
                  <select className="select" value={form.account_type} onChange={(e) => setForm({ ...form, account_type: e.target.value })}>
                    <option>Current</option><option>OD</option><option>CC</option>
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">Account Number *</label>
                  <input className="input tabular" value={form.account_number} onChange={(e) => setForm({ ...form, account_number: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">IFSC Code *</label>
                  <input className="input tabular" placeholder="HDFC0001234" value={form.ifsc} onChange={(e) => setForm({ ...form, ifsc: e.target.value.toUpperCase() })} required />
                </div>
              </div>
              <div className="field">
                <label className="field-label">Branch</label>
                <input className="input" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label">Zoho Bank Account ID (Optional)</label>
                <input className="input tabular" placeholder="Maps bank payouts directly to Zoho" value={form.zoho_account_id} onChange={(e) => setForm({ ...form, zoho_account_id: e.target.value })} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                <input type="checkbox" checked={form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} />
                <span>Set as default company bank account</span>
              </label>
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>Save Bank Account</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
