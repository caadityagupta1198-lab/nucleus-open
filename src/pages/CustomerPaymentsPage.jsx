import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Plus, Search, Trash2, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR, statusLabel } from '../utils/format.js'

export default function CustomerPaymentsPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [parties, setParties] = useState([])
  const [invoices, setInvoices] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState(() => ({ party_id: '', reference_number: '', amount: '', payment_date: new Date().toISOString().slice(0, 10), invoice_number: '' }))

  const [reconcileRow, setReconcileRow] = useState(null)
  const [selectedInv, setSelectedInv] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [cp, p, inv] = await Promise.all([
        api('/api/customer-payments'),
        api('/api/parties'),
        api('/api/invoices'),
      ])
      setRows(cp || [])
      setParties(p || [])
      setInvoices(inv || [])
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function handleRecord(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/api/customer-payments', {
        method: 'POST',
        body: { ...form, party_id: Number(form.party_id), amount: Number(form.amount) },
      })
      setShowAdd(false)
      setForm({ party_id: '', reference_number: '', amount: '', payment_date: new Date().toISOString().slice(0, 10), invoice_number: '' })
      notify('Customer payment recorded')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleReconcileSubmit(e) {
    e.preventDefault()
    if (!reconcileRow || !selectedInv.trim()) return
    setBusy(true)
    try {
      await api(`/api/customer-payments/${reconcileRow.id}/reconcile`, {
        method: 'PATCH',
        body: { invoice_number: selectedInv.trim() },
      })
      notify(`${reconcileRow.payment_number} reconciled with ${selectedInv.trim()}`)
      setReconcileRow(null)
      setSelectedInv('')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(cp) {
    if (!window.confirm(`Delete payment ${cp.payment_number}?`)) return
    try {
      await api(`/api/customer-payments/${cp.id}`, { method: 'DELETE' })
      notify(`Deleted ${cp.payment_number}`, 'info')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const filtered = rows.filter((r) => !search || [r.payment_number, r.reference_number, r.customer_name, r.invoice_number].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase())))
  const openInvoices = invoices.filter((i) => i.status !== 'paid')

  return (
    <div>
      <div className="n-toolbar-row">
        <div className="n-search-box">
          <Search size={15} />
          <input placeholder="Search Payment#, Reference #, Customer, Invoice#" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="n-toolbar-controls">
          <button type="button" className="btn btn-primary" style={{ padding: '9px 18px', borderRadius: 6 }} onClick={() => setShowAdd(true)}>
            <Plus size={15} /> Record Payment
          </button>
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-table-meta-bar">
          <span className="n-micro">Customer Payments</span>
          <span className="n-pagination">{loading ? 'Loading...' : filtered.length > 0 ? `1 - ${filtered.length} of ${filtered.length}` : '0 of 0'}</span>
        </div>
        <div className="table-scroll">
          {loading ? (
            <div className="n-loading-bar">Loading customer payments...</div>
          ) : filtered.length === 0 ? (
            <div className="n-empty-card">
              <h3>{rows.length === 0 ? 'No customer payments recorded yet' : 'No matching payments'}</h3>
              <p>Record NEFT/RTGS/UPI receipts from buyers and reconcile them directly against open invoices.</p>
            </div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Payment#</th>
                  <th>Customer</th>
                  <th>Reference Number</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th>Invoice#</th>
                  <th className="n-sticky-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((cp) => (
                  <tr key={cp.id}>
                    <td className="n-nowrap">{formatDate(cp.payment_date)}</td>
                    <td className="n-nowrap" style={{ fontWeight: 600 }}>{cp.payment_number}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{cp.customer_name}</div>
                      <div className="n-micro">{cp.customer_gstin || '—'}{cp.customer_state ? `, ${cp.customer_state}` : ''}</div>
                    </td>
                    <td className="tabular n-nowrap">{cp.reference_number}</td>
                    <td className="num tabular n-nowrap" style={{ fontWeight: 500 }}>{formatINR(cp.amount)}</td>
                    <td className="n-nowrap"><span className={`n-pill n-pill-${cp.status}`}>{statusLabel(cp.status)}</span></td>
                    <td className="n-nowrap">{cp.invoice_number || '-'}</td>
                    <td className="n-sticky-action n-nowrap">
                      <div className="n-action-icons">
                        {cp.status === 'not_reconciled' ? (
                          <button
                            type="button"
                            className="n-outline-btn"
                            onClick={() => {
                              setReconcileRow(cp)
                              const match = openInvoices.find((i) => i.party_id === cp.party_id)
                              setSelectedInv(match?.invoice_number || '')
                            }}
                          >
                            Reconcile
                          </button>
                        ) : (
                          <CheckCircle2 size={16} style={{ color: '#15803d' }} />
                        )}
                        <button type="button" className="btn btn-ghost btn-icon" title="Delete" onClick={() => handleDelete(cp)}>
                          <Trash2 size={14} style={{ color: '#b91c1c' }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {showAdd && (
        <div className="overlay" onClick={(e) => e.target === e.currentTarget && setShowAdd(false)}>
          <form className="drawer" style={{ width: 500 }} onSubmit={handleRecord}>
            <div className="drawer-header">
              <h2>Record Customer Payment</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowAdd(false)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              {parties.length === 0 ? (
                <div className="login-alert login-alert-info">Add a customer first under <strong>Users → Customers &amp; Vendors</strong>.</div>
              ) : (
                <>
                  <div className="field">
                    <label className="field-label">Customer <span className="req">*</span></label>
                    <select className="select" value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })} required>
                      <option value="">Select customer</option>
                      {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label className="field-label">Payment Date</label>
                      <input type="date" className="input" value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} />
                    </div>
                    <div className="field">
                      <label className="field-label">Amount (INR) <span className="req">*</span></label>
                      <input type="number" min="1" step="0.01" className="input tabular" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
                    </div>
                  </div>
                  <div className="field">
                    <label className="field-label">UTR / Reference Number <span className="req">*</span></label>
                    <input className="input tabular" placeholder="SBINR52026..." value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} required />
                  </div>
                  <div className="field">
                    <label className="field-label">Link Invoice # (Optional)</label>
                    <select className="select" value={form.invoice_number} onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}>
                      <option value="">Leave unreconciled</option>
                      {openInvoices.map((i) => (
                        <option key={i.id} value={i.invoice_number}>
                          {i.invoice_number} — {i.party_name} ({formatINR(i.total_amount - i.paid_amount)} due)
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy || parties.length === 0}>Save Payment</button>
            </div>
          </form>
        </div>
      )}

      {reconcileRow && (
        <div className="overlay" onClick={(e) => e.target === e.currentTarget && setReconcileRow(null)}>
          <form className="drawer" style={{ width: 480 }} onSubmit={handleReconcileSubmit}>
            <div className="drawer-header">
              <h2>Reconcile {reconcileRow.payment_number}</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setReconcileRow(null)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              <div className="detail-section">
                <div className="info-grid">
                  <div className="info-item"><div className="label">Customer</div><div className="value">{reconcileRow.customer_name}</div></div>
                  <div className="info-item"><div className="label">Amount</div><div className="value tabular">{formatINR(reconcileRow.amount)}</div></div>
                  <div className="info-item" style={{ gridColumn: '1 / -1' }}><div className="label">UTR / Reference</div><div className="value tabular">{reconcileRow.reference_number}</div></div>
                </div>
              </div>

              {openInvoices.length > 0 && (
                <div className="field">
                  <label className="field-label">Pick Open Invoice</label>
                  <select className="select" value={selectedInv} onChange={(e) => setSelectedInv(e.target.value)}>
                    <option value="">Choose an invoice or type below</option>
                    {openInvoices.map((i) => (
                      <option key={i.id} value={i.invoice_number}>
                        {i.invoice_number} — {i.party_name} ({formatINR(Math.max(0, i.total_amount - i.paid_amount))} due)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="field">
                <label className="field-label">Invoice Number / Reference <span className="req">*</span></label>
                <input
                  className="input tabular"
                  placeholder="e.g. INV-2026-0001"
                  value={selectedInv}
                  onChange={(e) => setSelectedInv(e.target.value)}
                  required
                />
                <div className="n-micro">If this matches an invoice in the database, its paid balance updates automatically.</div>
              </div>
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setReconcileRow(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy || !selectedInv.trim()}>
                {busy ? 'Reconciling...' : 'Confirm Reconcile'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
