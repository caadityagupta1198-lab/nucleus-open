import { useCallback, useEffect, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSearch,
  Maximize2,
  Plus,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatINR3, formatRequestedOn, statusLabel } from '../utils/format.js'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Payment Requests' },
  { key: 'sent_for_approval', label: 'Sent for Approvals' },
  { key: 'approved', label: 'Approved' },
  { key: 'partially_approved', label: 'Partially Approved' },
  { key: 'on_hold', label: 'On Hold' },
  { key: 'initiated', label: 'Initiated' },
  { key: 'processed', label: 'Processed' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'cancelled', label: 'Cancelled' },
]

const STATUS_ACTIONS = {
  pending: [
    { status: 'sent_for_approval', label: 'Send for Approval', cls: 'btn-secondary' },
    { status: 'partially_approved', label: 'Partially Approve', cls: 'btn-amber' },
    { status: 'approved', label: 'Approve', cls: 'btn-primary' },
    { status: 'on_hold', label: 'Put On Hold', cls: 'btn-secondary' },
    { status: 'rejected', label: 'Reject', cls: 'btn-danger' },
  ],
  sent_for_approval: [
    { status: 'partially_approved', label: 'Partially Approve', cls: 'btn-amber' },
    { status: 'approved', label: 'Approve', cls: 'btn-primary' },
    { status: 'on_hold', label: 'Put On Hold', cls: 'btn-secondary' },
    { status: 'rejected', label: 'Reject', cls: 'btn-danger' },
  ],
  partially_approved: [
    { status: 'approved', label: 'Approve Full', cls: 'btn-primary' },
    { status: 'on_hold', label: 'Put On Hold', cls: 'btn-secondary' },
    { status: 'rejected', label: 'Reject', cls: 'btn-danger' },
  ],
  approved: [
    { status: 'initiated', label: 'Initiate Payment', cls: 'btn-secondary' },
    { status: 'processed', label: 'Mark Processed', cls: 'btn-primary' },
    { status: 'on_hold', label: 'Put On Hold', cls: 'btn-secondary' },
  ],
  on_hold: [
    { status: 'approved', label: 'Resume & Approve', cls: 'btn-primary' },
    { status: 'cancelled', label: 'Cancel Request', cls: 'btn-danger' },
  ],
  initiated: [
    { status: 'processed', label: 'Mark Processed', cls: 'btn-primary' },
    { status: 'on_hold', label: 'Put On Hold', cls: 'btn-secondary' },
  ],
  processed: [],
  rejected: [{ status: 'pending', label: 'Reopen as Pending', cls: 'btn-secondary' }],
  cancelled: [{ status: 'pending', label: 'Reopen as Pending', cls: 'btn-secondary' }],
}

export default function PaymentRequestsPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [counts, setCounts] = useState({})
  const [totalPendencies, setTotalPendencies] = useState(0)
  const [parties, setParties] = useState([])
  const [bills, setBills] = useState([])

  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(false)

  const [showCreate, setShowCreate] = useState(false)
  const [selected, setSelected] = useState(null)
  const [editRemarks, setEditRemarks] = useState('')
  const [editCredits, setEditCredits] = useState(0)
  const [editAdvance, setEditAdvance] = useState(0)
  const [busy, setBusy] = useState(false)

  const [form, setForm] = useState({
    party_id: '',
    purchase_bill_no: '',
    net_amount: '',
    applied_credits: 0,
    vendor_advance: 0,
    remarks: '',
    tab_status: 'pending',
  })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [res, p, b] = await Promise.all([
        api('/api/payment-requests'),
        api('/api/parties'),
        api('/api/purchase-bills'),
      ])
      setRows(res.data || [])
      setCounts(res.counts || {})
      setTotalPendencies(res.totalPendencies ?? ((res.counts?.pending || 0) + (res.counts?.partially_approved || 0)))
      setParties(p || [])
      setBills(b?.data || [])
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  function openDetail(r) {
    setSelected(r)
    setEditRemarks(r.remarks || '')
    setEditCredits(r.applied_credits || 0)
    setEditAdvance(r.vendor_advance || 0)
  }

  async function updateStatus(id, tabStatus) {
    setBusy(true)
    try {
      const updated = await api(`/api/payment-requests/${id}`, {
        method: 'PATCH',
        body: { tab_status: tabStatus },
      })
      notify(`Request updated to ${statusLabel(tabStatus)}`)
      if (selected?.id === id) setSelected(updated)
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function saveEdits(e) {
    e.preventDefault()
    if (!selected) return
    setBusy(true)
    try {
      const updated = await api(`/api/payment-requests/${selected.id}`, {
        method: 'PATCH',
        body: {
          remarks: editRemarks,
          applied_credits: Number(editCredits || 0),
          vendor_advance: Number(editAdvance || 0),
        },
      })
      setSelected(updated)
      notify('Payment request updated')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(r) {
    if (!window.confirm(`Delete payment request ${r.request_id}?`)) return
    setBusy(true)
    try {
      await api(`/api/payment-requests/${r.id}`, { method: 'DELETE' })
      notify(`Deleted ${r.request_id}`, 'info')
      if (selected?.id === r.id) setSelected(null)
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!form.party_id) {
      notify('Please select a vendor first.', 'error')
      return
    }
    setBusy(true)
    try {
      await api('/api/payment-requests', {
        method: 'POST',
        body: {
          ...form,
          party_id: Number(form.party_id),
          net_amount: Number(form.net_amount),
          applied_credits: Number(form.applied_credits || 0),
          vendor_advance: Number(form.vendor_advance || 0),
        },
      })
      setShowCreate(false)
      setForm({ party_id: '', purchase_bill_no: '', net_amount: '', applied_credits: 0, vendor_advance: 0, remarks: '', tab_status: 'pending' })
      notify('Payment request generated')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleExportCsv() {
    try {
      const csv = await api('/api/payment-requests/export/csv')
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'payment-requests.csv'
      a.click()
      URL.revokeObjectURL(url)
      notify('Exported Payment Requests CSV')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const filtered = rows.filter((r) => {
    if (tab !== 'all' && r.tab_status !== tab) return false
    if (!search) return true
    const q = search.toLowerCase()
    return [r.request_id, r.vendor_name, r.vendor_gstin, r.purchase_bill_no, r.requested_by]
      .some((v) => String(v || '').toLowerCase().includes(q))
  })

  const netPayable = selected
    ? Math.max(0, Number(selected.net_amount) - Number(editCredits || 0) - Number(editAdvance || 0))
    : 0

  return (
    <div style={expanded ? { position: 'fixed', inset: 0, zIndex: 55, background: '#fdfbf9', padding: 20, overflow: 'auto' } : undefined}>
      <div className="n-toolbar-row">
        <div className="n-search-box">
          <Search size={15} />
          <input
            id="pr-search"
            type="search"
            placeholder="Search by Request ID, Vendor name or Purchase bill number"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="n-toolbar-controls">
          <div style={{ textAlign: 'right', paddingRight: 8, lineHeight: 1.15 }}>
            <div className="n-micro">Total Pendencies</div>
            <div style={{ fontWeight: 700, color: '#b42318', fontSize: 15 }}>
              {loading ? '—' : totalPendencies}
            </div>
          </div>

          <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '8.5px 11px' }} title="Export CSV" onClick={handleExportCsv}>
            <Download size={15} />
          </button>

          <button
            id="btn-new-pr"
            type="button"
            className="btn btn-primary"
            style={{ padding: '9px 18px', borderRadius: 6 }}
            onClick={() => setShowCreate(true)}
          >
            <Plus size={15} /> Generate PR
          </button>
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-seg-tabs" role="tablist" aria-label="Payment request workflow tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`n-seg-tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label} ({loading ? '·' : t.key === 'all' ? counts.all || 0 : counts[t.key] || 0})
            </button>
          ))}
        </div>

        <div className="n-table-meta-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              title={expanded ? 'Exit fullscreen' : 'Expand table'}
              aria-label="Expand table"
              onClick={() => setExpanded((v) => !v)}
            >
              <Maximize2 size={15} />
            </button>
            <span className="n-row-legend">
              <span>Row:</span>
              <span className="n-pill n-pill-partially_approved">Partially Approved</span>
            </span>
          </div>

          <div className="n-pagination">
            <span>{loading ? 'Loading...' : filtered.length > 0 ? `1 - ${filtered.length} of ${filtered.length}` : '0 of 0'}</span>
            <ChevronLeft size={14} style={{ opacity: 0.4 }} />
            <ChevronRight size={14} style={{ opacity: 0.4 }} />
          </div>
        </div>

        <div className="table-scroll">
          {loading ? (
            <div className="n-loading-bar">Loading payment requests...</div>
          ) : filtered.length === 0 ? (
            <div className="n-empty-card">
              <h3>{rows.length === 0 ? 'No payment requests yet' : 'No matching payment requests'}</h3>
              <p>
                {rows.length === 0
                  ? 'Your workspace is clean and ready. Generate a payment request against any vendor or purchase bill to begin tracking approvals.'
                  : 'Try switching tabs or clearing your search query.'}
              </p>
              {rows.length === 0 && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>
                  <Plus size={14} /> Generate First PR
                </button>
              )}
            </div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Requested</th>
                  <th>Request ID</th>
                  <th>Vendor</th>
                  <th>Bill #</th>
                  <th className="num">Net Amount</th>
                  <th className="num">Credits</th>
                  <th>Status</th>
                  <th className="n-sticky-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    className={r.tab_status === 'partially_approved' ? 'row-highlight' : ''}
                    style={{ cursor: 'pointer' }}
                    onClick={() => openDetail(r)}
                  >
                    <td className="n-nowrap">
                      <div>{formatRequestedOn(r.requested_on)}</div>
                      <div className="n-micro">{r.requested_by}</div>
                    </td>
                    <td className="n-nowrap" style={{ fontWeight: 600 }}>{r.request_id}</td>
                    <td style={{ minWidth: 160 }}>
                      <div style={{ fontWeight: 600 }}>{r.vendor_name}</div>
                      <div className="n-micro tabular">{r.vendor_gstin || '—'}</div>
                    </td>
                    <td className="n-nowrap">{r.purchase_bill_no || '-'}</td>
                    <td className="num n-nowrap tabular" style={{ fontWeight: 600 }}>{formatINR3(r.net_amount)}</td>
                    <td className="num n-nowrap tabular">{formatINR3(r.applied_credits)}</td>
                    <td className="n-nowrap">
                      <span className={`n-pill n-pill-${r.tab_status}`}>{statusLabel(r.tab_status)}</span>
                    </td>
                    <td className="n-sticky-action n-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="n-action-icons">
                        {(r.tab_status === 'pending' || r.tab_status === 'partially_approved' || r.tab_status === 'sent_for_approval') && (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              title="Approve"
                              aria-label={`Approve ${r.request_id}`}
                              disabled={busy}
                              onClick={() => updateStatus(r.id, 'approved')}
                            >
                              <Check size={15} style={{ color: '#15803d' }} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              title="Reject"
                              aria-label={`Reject ${r.request_id}`}
                              disabled={busy}
                              onClick={() => updateStatus(r.id, 'rejected')}
                            >
                              <XCircle size={15} style={{ color: '#b91c1c' }} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          title="Inspect / Manage"
                          aria-label={`Inspect ${r.request_id}`}
                          onClick={() => openDetail(r)}
                        >
                          <FileSearch size={15} />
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

      {/* Create Payment Request Slide-over Drawer */}
      {showCreate && (
        <div className="overlay" onClick={(e) => e.target === e.currentTarget && setShowCreate(false)}>
          <form className="drawer" style={{ width: 540 }} onSubmit={handleCreate}>
            <div className="drawer-header">
              <div>
                <h2>Generate Payment Request</h2>
                <div className="cell-sub">Create a vendor payout request for approval and settlement</div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowCreate(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="drawer-body">
              {parties.length === 0 ? (
                <div className="login-alert login-alert-info">
                  No vendors found yet. Add a vendor under <strong>Users → Customers &amp; Vendors</strong> first so you can link this payment request.
                </div>
              ) : (
                <>
                  <div className="field">
                    <label className="field-label" htmlFor="pr-vendor">Vendor <span className="req">*</span></label>
                    <select
                      id="pr-vendor"
                      className="select"
                      value={form.party_id}
                      onChange={(e) => setForm({ ...form, party_id: e.target.value })}
                      required
                    >
                      <option value="">Select vendor</option>
                      {parties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} {p.gstin ? `(${p.gstin})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="pr-bill">Linked Purchase Bill (Optional)</label>
                    <select
                      id="pr-bill"
                      className="select"
                      value={form.purchase_bill_no}
                      onChange={(e) => {
                        const selectedBill = bills.find((b) => b.bill_number === e.target.value)
                        setForm((prev) => ({
                          ...prev,
                          purchase_bill_no: e.target.value,
                          party_id: selectedBill ? String(selectedBill.party_id) : prev.party_id,
                          net_amount: selectedBill ? String(Math.max(0, selectedBill.total_amount - selectedBill.paid_amount)) : prev.net_amount,
                        }))
                      }}
                    >
                      <option value="">No bill / Advance payment</option>
                      {bills.map((b) => (
                        <option key={b.id} value={b.bill_number}>
                          {b.bill_number} — {b.vendor_name} (Bal: {formatINR3(Math.max(0, b.total_amount - b.paid_amount))})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-grid">
                    <div className="field">
                      <label className="field-label" htmlFor="pr-net">Net Amount (INR) <span className="req">*</span></label>
                      <input
                        id="pr-net"
                        type="number"
                        min="0.01"
                        step="0.01"
                        className="input tabular"
                        placeholder="0.00"
                        value={form.net_amount}
                        onChange={(e) => setForm({ ...form, net_amount: e.target.value })}
                        required
                      />
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="pr-status">Initial Status</label>
                      <select
                        id="pr-status"
                        className="select"
                        value={form.tab_status}
                        onChange={(e) => setForm({ ...form, tab_status: e.target.value })}
                      >
                        <option value="pending">Pending</option>
                        <option value="sent_for_approval">Sent for Approval</option>
                        <option value="on_hold">On Hold</option>
                      </select>
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="pr-credits">Applied Credits (INR)</label>
                      <input
                        id="pr-credits"
                        type="number"
                        min="0"
                        step="0.01"
                        className="input tabular"
                        value={form.applied_credits}
                        onChange={(e) => setForm({ ...form, applied_credits: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="pr-advance">Vendor Advance (INR)</label>
                      <input
                        id="pr-advance"
                        type="number"
                        min="0"
                        step="0.01"
                        className="input tabular"
                        value={form.vendor_advance}
                        onChange={(e) => setForm({ ...form, vendor_advance: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="pr-remarks">Remarks</label>
                    <textarea
                      id="pr-remarks"
                      rows={3}
                      className="textarea"
                      placeholder="Bank details, deduction notes, or approval context..."
                      value={form.remarks}
                      onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                    />
                  </div>
                </>
              )}
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy || parties.length === 0}>
                {busy ? 'Saving...' : 'Submit PR'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Detail & Workflow Slide-over Drawer */}
      {selected && (
        <div className="overlay" onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
          <aside className="drawer" style={{ width: 580 }} role="dialog" aria-modal="true" aria-label={selected.request_id}>
            <div className="drawer-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2>{selected.request_id}</h2>
                  <span className={`n-pill n-pill-${selected.tab_status}`}>{statusLabel(selected.tab_status)}</span>
                </div>
                <div className="cell-sub" style={{ marginTop: 4 }}>
                  Requested {formatRequestedOn(selected.requested_on)} by {selected.requested_by}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setSelected(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="drawer-body">
              <div className="detail-section">
                <h3>Vendor &amp; Bill Details</h3>
                <div className="info-grid">
                  <div className="info-item">
                    <div className="label">Vendor</div>
                    <div className="value">{selected.vendor_name}</div>
                  </div>
                  <div className="info-item">
                    <div className="label">GSTIN</div>
                    <div className="value tabular">{selected.vendor_gstin || '—'}</div>
                  </div>
                  <div className="info-item">
                    <div className="label">Purchase Bill</div>
                    <div className="value">{selected.purchase_bill_no || 'Advance / Unlinked'}</div>
                  </div>
                  <div className="info-item">
                    <div className="label">Last Approver</div>
                    <div className="value">{selected.approved_by || '—'}</div>
                  </div>
                </div>
              </div>

              <form className="detail-section" onSubmit={saveEdits}>
                <h3>Payable Breakdown</h3>
                <div className="form-grid" style={{ marginBottom: 12 }}>
                  <div className="field">
                    <label className="field-label">Applied Credits (INR)</label>
                    <input type="number" min="0" step="0.01" className="input tabular" value={editCredits} onChange={(e) => setEditCredits(e.target.value)} />
                  </div>
                  <div className="field">
                    <label className="field-label">Vendor Advance (INR)</label>
                    <input type="number" min="0" step="0.01" className="input tabular" value={editAdvance} onChange={(e) => setEditAdvance(e.target.value)} />
                  </div>
                  <div className="field span-2">
                    <label className="field-label">Remarks / Approval Note</label>
                    <textarea rows={2} className="textarea" value={editRemarks} onChange={(e) => setEditRemarks(e.target.value)} placeholder="Add verification note or reason..." />
                  </div>
                </div>

                <div className="totals-box" style={{ marginLeft: 0, width: '100%' }}>
                  <div className="totals-row"><span>Net Amount</span><span>{formatINR3(selected.net_amount)}</span></div>
                  <div className="totals-row"><span>Less: Applied Credits</span><span>-{formatINR3(editCredits)}</span></div>
                  <div className="totals-row"><span>Less: Vendor Advance</span><span>-{formatINR3(editAdvance)}</span></div>
                  <div className="totals-row grand"><span>Net Payable</span><span>{formatINR3(netPayable)}</span></div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                  <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
                    Save Adjustments
                  </button>
                </div>
              </form>

              <div className="detail-section">
                <h3>Workflow Actions</h3>
                {(STATUS_ACTIONS[selected.tab_status] || []).length === 0 ? (
                  <div className="cell-sub">This request is completed. No further transitions pending.</div>
                ) : (
                  <div className="n-workflow-grid">
                    {(STATUS_ACTIONS[selected.tab_status] || []).map((a) => (
                      <button
                        key={a.status}
                        type="button"
                        className={`btn ${a.cls} btn-sm`}
                        disabled={busy}
                        onClick={() => updateStatus(selected.id, a.status)}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="drawer-footer">
              <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => handleDelete(selected)}>
                <Trash2 size={14} /> Delete PR
              </button>
              <button type="button" className="n-outline-btn" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
