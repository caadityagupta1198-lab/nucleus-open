import { useCallback, useEffect, useState } from 'react'
import { Check, Search, XCircle } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatINR3, statusLabel } from '../utils/format.js'

const TABS = [
  { key: 'all', label: 'All Requests' },
  { key: 'pending', label: 'Payment Requests' },
  { key: 'approved', label: 'Approved' },
  { key: 'partially_approved', label: 'Partially Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'processed', label: 'Processed' },
]

export default function PaymentRequestsPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [counts, setCounts] = useState({})
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await api('/api/payment-requests')
      setRows(res.data)
      setCounts(res.counts || {})
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function updateStatus(id, tabStatus) {
    try {
      await api(`/api/payment-requests/${id}`, { method: 'PATCH', body: { tab_status: tabStatus } })
      notify(`Request updated to ${statusLabel(tabStatus)}`)
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const filtered = rows.filter((r) => {
    if (tab !== 'all' && r.tab_status !== tab) return false
    if (!search) return true
    return [r.request_id, r.vendor_name, r.purchase_bill_no, r.requested_by].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase()))
  })

  return (
    <div>
      <div className="n-toolbar-row">
        <div className="n-search-box">
          <Search size={15} />
          <input placeholder="Search by Request ID, Vendor name or Purchase bill number" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="n-micro">Total Pendencies</div>
          <div style={{ fontWeight: 700, color: '#b42318', fontSize: 16 }}>
            {(counts.pending || 0) + (counts.partially_approved || 0)}
          </div>
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-seg-tabs">
          {TABS.map((t) => (
            <button key={t.key} type="button" className={`n-seg-tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              {t.label} ({t.key === 'all' ? counts.all || 0 : counts[t.key] || 0})
            </button>
          ))}
        </div>

        <div className="table-scroll">
          <table className="n-table">
            <thead>
              <tr>
                <th>Requested On</th>
                <th>Requested By</th>
                <th>Request ID</th>
                <th>Vendor</th>
                <th>Purchase Bill</th>
                <th>Net Amount</th>
                <th>Applied Credits</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className={r.tab_status === 'partially_approved' ? 'row-highlight' : ''}>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.requested_on}</td>
                  <td>{r.requested_by}</td>
                  <td style={{ fontWeight: 600 }}>{r.request_id}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.vendor_name}</div>
                    <div className="n-micro">{r.vendor_gstin}</div>
                  </td>
                  <td>{r.purchase_bill_no || '-'}</td>
                  <td className="tabular" style={{ fontWeight: 500 }}>{formatINR3(r.net_amount)}</td>
                  <td className="tabular">{formatINR3(r.applied_credits)}</td>
                  <td><span className={`n-pill n-pill-${r.tab_status}`}>{statusLabel(r.tab_status)}</span></td>
                  <td>
                    <div className="n-action-icons">
                      {(r.tab_status === 'pending' || r.tab_status === 'partially_approved') && (
                        <>
                          <button type="button" className="btn btn-ghost btn-icon" title="Approve" onClick={() => updateStatus(r.id, 'approved')}>
                            <Check size={16} style={{ color: '#15803d' }} />
                          </button>
                          <button type="button" className="btn btn-ghost btn-icon" title="Reject" onClick={() => updateStatus(r.id, 'rejected')}>
                            <XCircle size={16} style={{ color: '#b91c1c' }} />
                          </button>
                        </>
                      )}
                    </div>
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
