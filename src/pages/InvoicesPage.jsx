import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR, statusLabel } from '../utils/format.js'

export default function InvoicesPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRows(await api('/api/invoices'))
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function updateStatus(inv, status) {
    try {
      await api(`/api/invoices/${inv.id}/status`, { method: 'PATCH', body: { status } })
      notify(`${inv.invoice_number} updated to ${statusLabel(status)}`)
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const totalBilled = rows.reduce((s, r) => s + r.total_amount, 0)
  const totalCollected = rows.reduce((s, r) => s + r.paid_amount, 0)
  const pending = Math.max(0, totalBilled - totalCollected)
  const filtered = filter === 'all' ? rows : rows.filter((r) => r.status === filter)

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Invoices &amp; Receivables</h1>
          <p>GST tax invoices generated from purchase orders with payment settlement tracking.</p>
        </div>
      </div>

      <section className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total Invoiced</span>
          <span className="kpi-value">{formatINR(totalBilled, true)}</span>
          <span className="kpi-foot">{rows.length} invoices issued</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Collected</span>
          <span className="kpi-value" style={{ color: '#15803d' }}>{formatINR(totalCollected, true)}</span>
          <span className="kpi-foot">Settled payments</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Outstanding</span>
          <span className="kpi-value" style={{ color: '#b45309' }}>{formatINR(pending, true)}</span>
          <span className="kpi-foot">Open receivables</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Overdue Count</span>
          <span className="kpi-value" style={{ color: '#b91c1c' }}>
            {rows.filter((r) => r.status === 'overdue').length}
          </span>
          <span className="kpi-foot">Requires follow-up</span>
        </div>
      </section>

      <section className="card">
        <div className="status-tabs">
          {['all', 'unpaid', 'partial', 'paid', 'overdue'].map((st) => (
            <button key={st} type="button" className={`status-tab ${filter === st ? 'active' : ''}`} onClick={() => setFilter(st)}>
              {st === 'all' ? 'All Invoices' : statusLabel(st)}
              <span className="tab-count">{st === 'all' ? rows.length : rows.filter((r) => r.status === st).length}</span>
            </button>
          ))}
        </div>

        <div className="table-scroll">
          {loading ? (
            <div className="empty-state">Loading invoices...</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Linked PO</th>
                  <th>Party</th>
                  <th>Issue / Due</th>
                  <th className="num">Total (INR)</th>
                  <th className="num">Paid (INR)</th>
                  <th>Status</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((inv) => (
                  <tr key={inv.id}>
                    <td className="po-link">{inv.invoice_number}</td>
                    <td>{inv.po_number || '—'}</td>
                    <td>
                      <div className="cell-primary">{inv.party_name}</div>
                      <div className="cell-sub tabular">{inv.party_gstin || '—'}</div>
                    </td>
                    <td>
                      <div>{formatDate(inv.issue_date)}</div>
                      <div className="cell-sub">Due {formatDate(inv.due_date)}</div>
                    </td>
                    <td className="num" style={{ fontWeight: 600 }}>{formatINR(inv.total_amount)}</td>
                    <td className="num">{formatINR(inv.paid_amount)}</td>
                    <td><span className={`badge badge-${inv.status}`}>{statusLabel(inv.status)}</span></td>
                    <td className="num">
                      <div className="row-actions">
                        {inv.status !== 'partial' && inv.status !== 'paid' && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateStatus(inv, 'partial')}>
                            Mark 50%
                          </button>
                        )}
                        {inv.status !== 'paid' && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => updateStatus(inv, 'paid')}>
                            Mark Paid
                          </button>
                        )}
                      </div>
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
