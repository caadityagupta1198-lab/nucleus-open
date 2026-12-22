import { useCallback, useEffect, useState } from 'react'
import { FileSearch, FileText, IndianRupee, Search, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR, formatINR3, statusLabel } from '../utils/format.js'

export default function PurchaseBillsPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState({ billsCount: 0, billedAmount: 0, paidAmount: 0, outstandingAmount: 0 })
  const [parties, setParties] = useState([])
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ bill_number: '', party_id: '', total_amount: '', due_in_days: 7 })

  const load = useCallback(async () => {
    try {
      const [res, p] = await Promise.all([api('/api/purchase-bills'), api('/api/parties')])
      setRows(res.data)
      setSummary(res.summary)
      setParties(p)
      if (!form.party_id && p[0]) setForm((prev) => ({ ...prev, party_id: p[0].id }))
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify]) // eslint-disable-line react-hooks/exhaustive-deps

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
      setForm({ ...form, bill_number: '', total_amount: '' })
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

  const filtered = rows.filter((r) => !search || [r.bill_number, r.vendor_name, r.vendor_gstin].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase())))

  return (
    <div>
      {/* Exact 4 KPI tiles matching f_025.jpg */}
      <section className="n-kpi-row">
        <div className="n-kpi-tile">
          <div>
            <div className="title">Today&apos;s Bills</div>
            <div className="val">{summary.billsCount}</div>
            <div className="sub">{summary.billsCount} active in ledger</div>
          </div>
          <div className="n-kpi-circle"><FileText size={16} /></div>
        </div>

        <div className="n-kpi-tile">
          <div>
            <div className="title">Today&apos;s Billed Amount</div>
            <div className="val">{formatINR(summary.billedAmount)}</div>
            <div className="sub">Incl. GST across bills</div>
          </div>
          <div className="n-kpi-circle"><IndianRupee size={16} /></div>
        </div>

        <div className="n-kpi-tile">
          <div>
            <div className="title">Today&apos;s Paid Amount</div>
            <div className="val">{formatINR(summary.paidAmount)}</div>
            <div className="sub">Settled against vendors</div>
          </div>
          <div className="n-kpi-circle"><IndianRupee size={16} /></div>
        </div>

        <div className="n-kpi-tile">
          <div>
            <div className="title">Today&apos;s Outstanding</div>
            <div className="val">{formatINR(summary.outstandingAmount)}</div>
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
        <button type="button" className="btn btn-primary" style={{ padding: '9.5px 18px', borderRadius: 6 }} onClick={() => setShowAdd(true)}>
          Add Purchase Bill
        </button>
      </div>

      <section className="n-table-card">
        <div className="n-table-meta-bar">
          <span className="n-micro">Purchase Bills</span>
          <span className="n-pagination">1 - {filtered.length} of {filtered.length}</span>
        </div>
        <div className="table-scroll">
          <table className="n-table">
            <thead>
              <tr>
                <th>Number</th>
                <th>Date</th>
                <th>Vendor</th>
                <th>Status</th>
                <th>Amount</th>
                <th>Added</th>
                <th>Updated</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => (
                <tr key={b.id}>
                  <td style={{ fontWeight: 600 }}>{b.bill_number}</td>
                  <td>{formatDate(b.bill_date)}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{b.vendor_name}</div>
                    <div className="n-micro">{b.vendor_gstin}, {b.vendor_state}</div>
                  </td>
                  <td>
                    <span className={`n-pill n-pill-${b.status}`}>{statusLabel(b.status)}</span>
                    {b.status !== 'paid' && <div className="n-micro" style={{ marginTop: 3 }}>Due in {b.due_in_days} days</div>}
                  </td>
                  <td className="tabular">
                    <div style={{ fontWeight: 600 }}>{formatINR3(b.total_amount)}</div>
                    <div className="n-micro">Balance Due: {formatINR3(Math.max(0, b.total_amount - b.paid_amount))}</div>
                  </td>
                  <td>
                    <div>{b.added_by}</div>
                    <div className="n-micro">{formatDate(b.bill_date)}</div>
                  </td>
                  <td>{b.updated_by || '-'}</td>
                  <td>
                    <div className="n-action-icons">
                      {b.status !== 'paid' ? (
                        <button type="button" className="n-outline-btn" onClick={() => markPaid(b)}>Mark Paid</button>
                      ) : (
                        <FileSearch size={16} style={{ color: '#8f857d' }} />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
              <div className="field">
                <label className="field-label">Vendor <span className="req">*</span></label>
                <select className="select" value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })}>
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
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Submit</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
