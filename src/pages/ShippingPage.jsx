import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, statusLabel } from '../utils/format.js'

export default function ShippingPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRows(await api('/api/shipments'))
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function markStatus(id, status) {
    try {
      await api(`/api/shipments/${id}/status`, { method: 'PATCH', body: { status } })
      notify(`Shipment updated to ${statusLabel(status)}`)
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Shipping &amp; Challans</h1>
          <p>Track FTL dispatches, LR/challan numbers, transporters, and delivery status across purchase orders.</p>
        </div>
      </div>

      <section className="card">
        <div className="table-scroll">
          {loading ? (
            <div className="empty-state">Loading dispatches...</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Challan #</th>
                  <th>PO &amp; Party</th>
                  <th>Vehicle / Transporter</th>
                  <th className="num">Dispatched</th>
                  <th>Route</th>
                  <th>Dispatch / ETA</th>
                  <th>Status</th>
                  <th className="num">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td className="po-link">{s.challan_number}</td>
                    <td>
                      <div className="cell-primary">{s.po_number}</div>
                      <div className="cell-sub">{s.party_name}</div>
                    </td>
                    <td>
                      <div className="cell-primary">{s.vehicle_number}</div>
                      <div className="cell-sub">{s.transporter} {s.driver_name ? `· ${s.driver_name}` : ''}</div>
                    </td>
                    <td className="num" style={{ fontWeight: 600 }}>{s.qty_dispatched} {s.unit}</td>
                    <td>
                      <div>{s.origin || '—'}</div>
                      <div className="cell-sub">→ {s.destination}</div>
                    </td>
                    <td>
                      <div>{formatDate(s.dispatch_date)}</div>
                      <div className="cell-sub">ETA {formatDate(s.eta_date)}</div>
                    </td>
                    <td><span className={`badge badge-${s.status}`}>{statusLabel(s.status)}</span></td>
                    <td className="num">
                      {s.status !== 'delivered' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => markStatus(s.id, 'delivered')}>
                          Mark Delivered
                        </button>
                      )}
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
