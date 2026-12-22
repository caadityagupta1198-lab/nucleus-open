import { useCallback, useEffect, useState } from 'react'
import { FileSearch, FileText, IndianRupee, Search, Trash2, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR, formatINR3, statusLabel } from '../utils/format.js'

export default function PurchaseBillsPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState({ billsCount: 0, billedAmount: 0, paidAmount: 0, outstandingAmount: 0 })
  const [parties, setParties] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ bill_number: '', party_id: '', total_amount: '', due_in_days: 7 })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [res, p] = await Promise.all([api('/api/purchase-bills'), api('/api/parties')])
      setRows(res.data || [])
      setSummary(res.summary || { billsCount: 0, billedAmount: 0, paidAmount: 0, outstandingAmount: 0 })
      setParties(p || [])
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function handleAdd(e) {
    e.preventDefault()
    try {
      await api('/api/purchase-bills', {
        method: 'POST',
        body: { ...form, party_id: Number(form.party_id), total_amount: Number(form.total_amount), due_in_days: Number(form.due_in_days) },
      })
      setShowAdd(false)
      setForm({ bill_number: '', party_id: '', total_amount: '', due_in_days: 7 })
      notify('Purchase bill recorded')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function markPaid(bill) {
    try {
      await api(`/api/purchase-bills/${bill.id}/status`, { method: 'PATCH', body: { status: 'paid' } })
      notify(`${bill.bill_number} marked Paid`)
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleDelete(bill) {
    if (!window.confirm(`Delete purchase bill ${bill.bill_number}?`)) return
    try {
      await api(`/api/purchase-bills/${bill.id}`, { method: 'DELETE' })
      notify(`Deleted ${bill.bill_number}`, 'info')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const filtered = rows.filter((r) => !search || [r.bill_number, r.vendor_name, r.vendor_gstin].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase())))

  return (
    <div>
      <section className="n-kpi-row">
        <div className="n-kpi-tile">
          <div>
            <div className="title">Total Bills</div>
            <div className="val">{loading ? '—' : summary.billsCount}</div>
            <div className="sub">Active in ledger</div>
          </div>
          <div className="n-kpi-circle"><FileText size={16} /></div>
        </div>

        <div className="n-kpi-tile">
          <div>
            <div className="title">Billed Amount</div>
            <div className="val">{loading ? '—' : formatINR(summary.billedAmount)}</div>
            <div className="sub">Incl. GST across bills</div>
          </div>
          <div className="n-kpi-circle"><IndianRupee size={16} /></div>
        </div>

        <div className="n-kpi-tile">
          <div>
            <div className="title">Paid Amount</div>
            <div className="val">{loading ? '—' : formatINR(summary.paidAmount)}</div>
            <div className="sub">Settled against vendors</div>
          </div>
          <div className="n-kpi-circle"><IndianRupee size={16} /></div>
        </div>

        <div className="n-kpi-tile">
          <div>
            <div className="title">Outstanding</div>
            <div className="val">{loading ? '—' : formatINR(summary.outstandingAmount)}</div>
            <div className="sub">Pending payable balance</div>
          </div>
          <div className="n-kpi-circle"><IndianRupee size={16} /></div>
        </div>
      </section>

      <div className="n-toolbar-row">
        <div className="n-search-box">
          <Search size={15} />
          <input placeholder="Search by Purchase Bill Number or Vendor Name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="n-toolbar-controls">
          <button type="button" className="btn btn-primary" style={{ padding: '9px 18px', borderRadius: 6 }} onClick={() => setShowAdd(true)}>
            Add Purchase Bill
          </button>
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-table-meta-bar">
          <span className="n-micro">Purchase Bills</span>
          <span className="n-pagination">{loading ? 'Loading...' : filtered.length > 0 ? `1 - ${filtered.length} of ${filtered.length}` : '0 of 0'}</span>
        </div>
        <div className="table-scroll">
          {loading ? (
            <div className="n-loading-bar">Loading purchase bills...</div>
          ) : filtered.length === 0 ? (
            <div className="n-empty-card">
              <h3>{rows.length === 0 ? 'No purchase bills recorded yet' : 'No matching purchase bills'}</h3>
              <p>Add vendor bills to track payable balances and link them directly to Payment Requests.</p>
            </div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Date</th>
                  <th>Vendor</th>
                  <th>Status</th>
                  <th className="num">Amount</th>
                  <th>Added</th>
                  <th className="n-sticky-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr key={b.id}>
                    <td className="n-nowrap" style={{ fontWeight: 600 }}>{b.bill_number}</td>
                    <td className="n-nowrap">{formatDate(b.bill_date)}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{b.vendor_name}</div>
                      <div className="n-micro">{b.vendor_gstin || '—'}{b.vendor_state ? `, ${b.vendor_state}` : ''}</div>
                    </td>
                    <td className="n-nowrap">
                      <span className={`n-pill n-pill-${b.status}`}>{statusLabel(b.status)}</span>
                      {b.status !== 'paid' && <div className="n-micro" style={{ marginTop: 2 }}>Due in {b.due_in_days}d</div>}
                    </td>
                    <td className="num tabular n-nowrap">
                      <div style={{ fontWeight: 600 }}>{formatINR3(b.total_amount)}</div>
                      <div className="n-micro">Bal: {formatINR3(Math.max(0, b.total_amount - b.paid_amount))}</div>
                    </td>
                    <td className="n-nowrap">
                      <div>{b.added_by}</div>
                      <div className="n-micro">{formatDate(b.bill_date)}</div>
                    </td>
                    <td className="n-sticky-action n-nowrap">
                      <div className="n-action-icons">
                        {b.status !== 'paid' ? (
                          <button type="button" className="n-outline-btn" onClick={() => markPaid(b)}>Mark Paid</button>
                        ) : (
                          <FileSearch size={15} style={{ color: '#8f857d' }} />
                        )}
                        <button type="button" className="btn btn-ghost btn-icon" title="Delete bill" onClick={() => handleDelete(b)}>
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
          <form className="drawer" style={{ width: 520 }} onSubmit={handleAdd}>
            <div className="drawer-header">
              <h2>Add Purchase Bill</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowAdd(false)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              {parties.length === 0 ? (
                <div className="login-alert login-alert-info">Add a vendor first under <strong>Users → Customers &amp; Vendors</strong>.</div>
              ) : (
                <>
                  <div className="field">
                    <label className="field-label">Vendor <span className="req">*</span></label>
                    <select className="select" value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })} required>
                      <option value="">Select vendor</option>
                      {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.gstin || p.city})</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label">Bill Number</label>
                    <input className="input" placeholder="Auto-generated if left blank" value={form.bill_number} onChange={(e) => setForm({ ...form, bill_number: e.target.value })} />
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label className="field-label">Total Amount (INR) <span className="req">*</span></label>
                      <input type="number" min="1" step="0.01" className="input tabular" value={form.total_amount} onChange={(e) => setForm({ ...form, total_amount: e.target.value })} required />
                    </div>
                    <div className="field">
                      <label className="field-label">Due In (Days)</label>
                      <input type="number" min="1" className="input tabular" value={form.due_in_days} onChange={(e) => setForm({ ...form, due_in_days: e.target.value })} />
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={parties.length === 0}>Submit</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
