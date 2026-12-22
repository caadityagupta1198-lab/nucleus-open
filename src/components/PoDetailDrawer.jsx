import { useState } from 'react'
import { Edit3, FileText, Printer, Send, Trash2, Truck, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { NEXT_PO_ACTIONS, formatDate, formatDateTime, formatINR, statusLabel } from '../utils/format.js'

export default function PoDetailDrawer({ po, onClose, onEdit, onChanged, onDeleted }) {
  const { notify } = useToast()
  const [note, setNote] = useState('')
  const [showDispatch, setShowDispatch] = useState(false)
  const [vehicleNumber, setVehicleNumber] = useState('')
  const [transporter, setTransporter] = useState('Kisan Express Logistics')
  const [driverName, setDriverName] = useState('')
  const [qtyDispatched, setQtyDispatched] = useState(Math.max(1, po.total_qty - po.dispatched_qty))
  const [busy, setBusy] = useState(false)

  const actions = NEXT_PO_ACTIONS[po.status] || []
  const pct = po.total_qty > 0 ? Math.min(100, Math.round((po.dispatched_qty / po.total_qty) * 100)) : 0

  async function transitionStatus(status) {
    setBusy(true)
    try {
      const updated = await api(`/api/purchase-orders/${po.id}/status`, { method: 'PATCH', body: { status } })
      notify(`${po.po_number} marked as ${statusLabel(status)}`)
      onChanged(updated)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleGenerateInvoice() {
    setBusy(true)
    try {
      const inv = await api(`/api/purchase-orders/${po.id}/invoice`, { method: 'POST' })
      notify(`Created invoice ${inv.invoice_number}`)
      const refreshed = await api(`/api/purchase-orders/${po.id}`)
      onChanged(refreshed)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleDispatch(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const ship = await api(`/api/purchase-orders/${po.id}/shipments`, {
        method: 'POST',
        body: { vehicle_number: vehicleNumber, transporter, driver_name: driverName, qty_dispatched: Number(qtyDispatched) },
      })
      notify(`Challan ${ship.challan_number} dispatched`)
      setShowDispatch(false)
      setVehicleNumber('')
      setDriverName('')
      const refreshed = await api(`/api/purchase-orders/${po.id}`)
      onChanged(refreshed)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleAddNote(e) {
    e.preventDefault()
    if (!note.trim()) return
    setBusy(true)
    try {
      await api(`/api/purchase-orders/${po.id}/notes`, { method: 'POST', body: { note } })
      setNote('')
      const refreshed = await api(`/api/purchase-orders/${po.id}`)
      onChanged(refreshed)
      notify('Note logged to activity timeline')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Permanently delete ${po.po_number}?`)) return
    setBusy(true)
    try {
      await api(`/api/purchase-orders/${po.id}`, { method: 'DELETE' })
      notify(`Deleted ${po.po_number}`, 'info')
      onDeleted(po.id)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`Purchase Order ${po.po_number}`}>
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2>{po.po_number}</h2>
              <span className={`badge badge-${po.status}`}>{statusLabel(po.status)}</span>
              <span className="badge badge-brown">{po.deal_type}</span>
            </div>
            <div className="cell-sub" style={{ marginTop: 4 }}>
              {po.party_name} · Ordered {formatDate(po.order_date)} · Due {formatDate(po.delivery_date)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-ghost btn-icon" title="Print PO" onClick={() => window.print()}>
              <Printer size={17} />
            </button>
            <button type="button" className="btn btn-ghost btn-icon" title="Edit PO" onClick={() => onEdit(po)}>
              <Edit3 size={17} />
            </button>
            <button type="button" className="btn btn-ghost btn-icon" aria-label="Close drawer" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {/* Quick Summary Info */}
          <div className="detail-section">
            <h3>Counterparty &amp; Delivery</h3>
            <div className="info-grid">
              <div className="info-item">
                <div className="label">Party Name</div>
                <div className="value">{po.party_name}</div>
              </div>
              <div className="info-item">
                <div className="label">GSTIN</div>
                <div className="value tabular">{po.party_gstin || '—'}</div>
              </div>
              <div className="info-item">
                <div className="label">Payment Terms</div>
                <div className="value">{po.payment_terms}</div>
              </div>
              <div className="info-item">
                <div className="label">Contact</div>
                <div className="value">{po.party_contact || '—'} {po.party_phone ? `· ${po.party_phone}` : ''}</div>
              </div>
              <div className="info-item" style={{ gridColumn: '1 / -1' }}>
                <div className="label">Delivery Location</div>
                <div className="value">{po.delivery_location}</div>
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Dispatch Fulfillment</span>
                <span className="tabular" style={{ fontWeight: 600 }}>{po.dispatched_qty} / {po.total_qty} MT ({pct}%)</span>
              </div>
              <div className="progress-track" style={{ height: 8 }}>
                <div className={`progress-fill ${pct >= 100 ? 'done' : ''}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="detail-section">
            <h3>Line Items ({po.items?.length || 0})</h3>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>SKU / Spec</th>
                    <th className="num">Qty</th>
                    <th className="num">Rate</th>
                    <th className="num">GST</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(po.items || []).map((it) => (
                    <tr key={it.id}>
                      <td>
                        <div className="cell-primary">{it.sku_name}</div>
                        <div className="cell-sub">HSN {it.hsn_code || '—'} {it.spec ? `· ${it.spec}` : ''}</div>
                      </td>
                      <td className="num">{it.qty} {it.unit}</td>
                      <td className="num">{formatINR(it.unit_rate)}</td>
                      <td className="num">{it.gst_rate}%</td>
                      <td className="num" style={{ fontWeight: 600 }}>{formatINR(it.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="totals-box" style={{ marginTop: 14 }}>
              <div className="totals-row"><span>Taxable Subtotal</span><span>{formatINR(po.subtotal)}</span></div>
              <div className="totals-row"><span>CGST (50%)</span><span>{formatINR(po.tax_amount / 2)}</span></div>
              <div className="totals-row"><span>SGST (50%)</span><span>{formatINR(po.tax_amount / 2)}</span></div>
              <div className="totals-row grand"><span>Grand Total</span><span>{formatINR(po.total_amount)}</span></div>
            </div>
          </div>

          {/* Record Dispatch Inline Form */}
          {showDispatch && (
            <form className="detail-section" onSubmit={handleDispatch}>
              <h3>Record Vehicle Dispatch / Challan</h3>
              <div className="form-grid">
                <div className="field">
                  <label className="field-label">Vehicle Number *</label>
                  <input className="input" placeholder="MH-12-AB-3456" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">Qty Dispatched (MT) *</label>
                  <input type="number" min="0.5" step="0.5" className="input tabular" value={qtyDispatched} onChange={(e) => setQtyDispatched(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">Transporter</label>
                  <input className="input" value={transporter} onChange={(e) => setTransporter(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label">Driver Name</label>
                  <input className="input" value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder="Optional" />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowDispatch(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Create Challan</button>
              </div>
            </form>
          )}

          {/* Linked Invoices & Shipments */}
          {(po.invoices?.length > 0 || po.shipments?.length > 0) && (
            <div className="detail-section">
              <h3>Linked Documents</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(po.invoices || []).map((inv) => (
                  <div key={inv.id} className="bid-row">
                    <div>
                      <strong>{inv.invoice_number}</strong>
                      <div className="cell-sub">Invoice · Due {formatDate(inv.due_date)}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="tabular" style={{ fontWeight: 600 }}>{formatINR(inv.total_amount)}</span>
                      <span className={`badge badge-${inv.status}`}>{statusLabel(inv.status)}</span>
                    </div>
                  </div>
                ))}
                {(po.shipments || []).map((s) => (
                  <div key={s.id} className="bid-row">
                    <div>
                      <strong>{s.challan_number}</strong> · {s.vehicle_number}
                      <div className="cell-sub">{s.qty_dispatched} {s.unit} · {s.transporter}</div>
                    </div>
                    <span className={`badge badge-${s.status}`}>{statusLabel(s.status)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {po.notes && (
            <div className="detail-section">
              <h3>Order Notes</h3>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>{po.notes}</p>
            </div>
          )}

          {/* Activity Timeline */}
          <div className="detail-section">
            <h3>Activity Timeline</h3>
            <div className="timeline">
              {(po.activities || []).map((act) => (
                <div key={act.id} className="timeline-item">
                  <span className="timeline-dot" />
                  <div>
                    <div>{act.detail}</div>
                    <div className="timeline-meta">{act.actor} · {formatDateTime(act.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddNote} style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <input
                className="input"
                placeholder="Add internal note or QC remark..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || !note.trim()}>
                <Send size={14} /> Post
              </button>
            </form>
          </div>
        </div>

        <div className="drawer-footer">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={handleGenerateInvoice}>
              <FileText size={14} /> Create Invoice
            </button>
            {po.status !== 'cancelled' && po.status !== 'delivered' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowDispatch((v) => !v)}>
                <Truck size={14} /> Record Dispatch
              </button>
            )}
            <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={handleDelete}>
              <Trash2 size={14} /> Delete
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {po.status !== 'cancelled' && po.status !== 'delivered' && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => transitionStatus('cancelled')}>
                Cancel PO
              </button>
            )}
            {actions.map((a) => (
              <button key={a.status} type="button" className={`btn ${a.style} btn-sm`} disabled={busy} onClick={() => transitionStatus(a.status)}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  )
}
