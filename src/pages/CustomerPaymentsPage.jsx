import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Search } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR, statusLabel } from '../utils/format.js'

export default function CustomerPaymentsPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    try {
      setRows(await api('/api/customer-payments'))
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function handleReconcile(cp) {
    try {
      await api(`/api/customer-payments/${cp.id}/reconcile`, {
        method: 'PATCH',
        body: { invoice_number: 'INV-2026-0891' },
      })
      notify(`${cp.payment_number} reconciled`)
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const filtered = rows.filter((r) => !search || [r.payment_number, r.reference_number, r.customer_name, r.invoice_number].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase())))

  return (
    <div>
      <div className="n-toolbar-row">
        <div className="n-search-box">
          <Search size={15} />
          <input placeholder="Search by Payment#, Reference Number, Customer, Invoice#" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-table-meta-bar">
          <span className="n-micro">Customer Payments</span>
          <span className="n-pagination">1 - {filtered.length} of {filtered.length}</span>
        </div>
        <div className="table-scroll">
          <table className="n-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Payment#</th>
                <th>Customer</th>
                <th>Reference Number</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Invoice#</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((cp) => (
                <tr key={cp.id}>
                  <td>{formatDate(cp.payment_date)}</td>
                  <td style={{ fontWeight: 600 }}>{cp.payment_number}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{cp.customer_name}</div>
                    <div className="n-micro">{cp.customer_gstin}, {cp.customer_state}</div>
                  </td>
                  <td className="tabular">{cp.reference_number}</td>
                  <td className="tabular">{formatINR(cp.amount)}</td>
                  <td><span className={`n-pill n-pill-${cp.status}`}>{statusLabel(cp.status)}</span></td>
                  <td>{cp.invoice_number || '-'}</td>
                  <td>
                    {cp.status === 'not_reconciled' ? (
                      <button type="button" className="n-outline-btn" onClick={() => handleReconcile(cp)}>
                        Reconcile
                      </button>
                    ) : (
                      <CheckCircle2 size={16} style={{ color: '#15803d' }} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
