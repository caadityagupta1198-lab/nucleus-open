import { useCallback, useEffect, useState } from 'react'
import { Download, Plus, Search, Trash2, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR3, statusLabel } from '../utils/format.js'

export default function VendorPaymentsPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [parties, setParties] = useState([])
  const [banks, setBanks] = useState([])
  const [prs, setPrs] = useState([])
  const [bills, setBills] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [busy, setBusy] = useState(false)

  const [form, setForm] = useState({
    payment_request_id: '',
    party_id: '',
    purchase_bill_no: '',
    bank_account_id: '',
    payment_mode: 'NEFT',
    payment_date: () => new Date().toISOString().slice(0, 10),
    gross_amount: '',
    tds_amount: 0,
    utr_number: '',
    status: 'processed',
    remarks: '',
  })
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10))

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [vp, p, ba, prRes, billRes] = await Promise.all([
        api('/api/vendor-payments'),
        api('/api/parties'),
        api('/api/bank-accounts'),
        api('/api/payment-requests'),
        api('/api/purchase-bills'),
      ])
      setRows(vp || [])
      setParties(p || [])
      setBanks(ba || [])
      setPrs((prRes?.data || []).filter((r) => ['approved', 'partially_approved', 'initiated'].includes(r.tab_status)))
      setBills((billRes?.data || []).filter((b) => b.status !== 'paid'))
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  const netPaid = Math.max(0, (Number(form.gross_amount) || 0) - (Number(form.tds_amount) || 0))

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.party_id || !(netPaid > 0)) {
      notify('Select a vendor and enter payout amount.', 'error')
      return
    }
    setBusy(true)
    try {
      await api('/api/vendor-payments', {
        method: 'POST',
        body: {
          ...form,
          payment_date: payDate,
          party_id: Number(form.party_id),
          payment_request_id: form.payment_request_id ? Number(form.payment_request_id) : null,
          bank_account_id: form.bank_account_id ? Number(form.bank_account_id) : null,
          gross_amount: Number(form.gross_amount),
          tds_amount: Number(form.tds_amount || 0),
          net_paid: netPaid,
        },
      })
      setShowAdd(false)
      setForm({ payment_request_id: '', party_id: '', purchase_bill_no: '', bank_account_id: '', payment_mode: 'NEFT', gross_amount: '', tds_amount: 0, utr_number: '', status: 'processed', remarks: '' })
      notify('Vendor payout executed — PR, bill & bank ledger updated!')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(vp) {
    if (!window.confirm(`Delete payout ${vp.payout_number}?`)) return
    try {
      await api(`/api/vendor-payments/${vp.id}`, { method: 'DELETE' })
      notify(`Deleted ${vp.payout_number}`, 'info')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const filtered = rows.filter((r) => !search || [r.payout_number, r.vendor_name, r.utr_number, r.purchase_bill_no].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase())))

  return (
    <div>
      <div className="n-toolbar-row">
        <div className="n-search-box">
          <Search size={15} />
          <input placeholder="Search payout #, vendor, bill # or UTR" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="n-toolbar-controls">
          <a href="/api/vendor-payments/export/bank-csv" className="btn btn-secondary btn-sm" style={{ padding: '8.5px 12px' }} title="Download corporate banking bulk NEFT/RTGS upload CSV">
            <Download size={14} /> Bank Batch CSV
          </a>
          <a href="/api/zoho/export/payments" className="btn btn-secondary btn-sm" style={{ padding: '8.5px 12px' }} title="Export Zoho Books Payments CSV">
            <Download size={14} /> Zoho CSV
          </a>
          <button type="button" className="btn btn-primary" style={{ padding: '9px 18px', borderRadius: 6 }} onClick={() => setShowAdd(true)}>
            <Plus size={15} /> Execute Payout
          </button>
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-table-meta-bar">
          <span className="n-micro">Vendor Payouts (NEFT / RTGS / IMPS / UPI / Cheque — auto-updates PRs, Bills &amp; Bank Transactions)</span>
          <span className="n-pagination">{loading ? 'Loading...' : `${filtered.length} payouts`}</span>
        </div>
        <div className="table-scroll">
          {loading ? (
            <div className="n-loading-bar">Loading vendor payouts...</div>
          ) : filtered.length === 0 ? (
            <div className="n-empty-card">
              <h3>No vendor payouts yet</h3>
              <p>Execute approved Payment Requests here to record UTR references, deduct TDS, auto-settle bills, and export bulk NEFT/RTGS bank CSV batches.</p>
            </div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Payout #</th>
                  <th>Date</th>
                  <th>Vendor &amp; Bank</th>
                  <th>Mode / UTR</th>
                  <th>Bill #</th>
                  <th className="num">Net Paid</th>
                  <th>Status</th>
                  <th className="n-sticky-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((vp) => (
                  <tr key={vp.id}>
                    <td className="n-nowrap" style={{ fontWeight: 600 }}>{vp.payout_number}</td>
                    <td className="n-nowrap">{formatDate(vp.payment_date)}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{vp.vendor_name}</div>
                      <div className="n-micro tabular">{vp.vendor_acct ? `${vp.vendor_bank || ''} · ${vp.vendor_ifsc || ''}` : 'No beneficiary bank'}</div>
                    </td>
                    <td className="n-nowrap">
                      <span className="badge badge-brown">{vp.payment_mode}</span>
                      <div className="n-micro tabular" style={{ marginTop: 2 }}>{vp.utr_number || 'Pending UTR'}</div>
                    </td>
                    <td className="n-nowrap">{vp.purchase_bill_no || '-'}</td>
                    <td className="num tabular n-nowrap">
                      <div style={{ fontWeight: 600 }}>{formatINR3(vp.net_paid)}</div>
                      {Number(vp.tds_amount) > 0 && <div className="n-micro">TDS {formatINR3(vp.tds_amount)}</div>}
                    </td>
                    <td className="n-nowrap"><span className={`n-pill n-pill-${vp.status}`}>{statusLabel(vp.status)}</span></td>
                    <td className="n-sticky-action n-nowrap">
                      <button type="button" className="btn btn-ghost btn-icon" title="Delete payout" onClick={() => handleDelete(vp)}>
                        <Trash2 size={14} style={{ color: '#b91c1c' }} />
                      </button>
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
          <form className="drawer" style={{ width: 560 }} onSubmit={handleSubmit}>
            <div className="drawer-header">
              <div>
                <h2>Execute Vendor Payout</h2>
                <div className="cell-sub">Automatically marks linked Payment Request &amp; Purchase Bill paid</div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowAdd(false)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              {prs.length > 0 && (
                <div className="field">
                  <label className="field-label">Link Approved Payment Request (Optional)</label>
                  <select className="select" value={form.payment_request_id} onChange={(e) => {
                    const pr = prs.find((x) => String(x.id) === e.target.value)
                    setForm((prev) => ({
                      ...prev,
                      payment_request_id: e.target.value,
                      party_id: pr ? String(pr.party_id) : prev.party_id,
                      purchase_bill_no: pr?.purchase_bill_no || prev.purchase_bill_no,
                      gross_amount: pr ? String(Math.max(0, Number(pr.net_amount) - Number(pr.applied_credits || 0) - Number(pr.vendor_advance || 0))) : prev.gross_amount,
                    }))
                  }}>
                    <option value="">Manual / direct payout</option>
                    {prs.map((r) => <option key={r.id} value={r.id}>{r.request_id} — {r.vendor_name} ({formatINR3(r.net_amount)})</option>)}
                  </select>
                </div>
              )}

              <div className="form-grid">
                <div className="field span-2">
                  <label className="field-label">Vendor <span className="req">*</span></label>
                  <select className="select" value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })} required>
                    <option value="">Select vendor</option>
                    {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">Linked Purchase Bill</label>
                  <select className="select" value={form.purchase_bill_no} onChange={(e) => setForm({ ...form, purchase_bill_no: e.target.value })}>
                    <option value="">None</option>
                    {bills.map((b) => <option key={b.id} value={b.bill_number}>{b.bill_number} — {b.vendor_name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">Source Bank Account</label>
                  <select className="select" value={form.bank_account_id} onChange={(e) => setForm({ ...form, bank_account_id: e.target.value })}>
                    <option value="">Select company bank</option>
                    {banks.map((b) => <option key={b.id} value={b.id}>{b.bank_name} — {b.account_number.slice(-4)}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">Payment Mode</label>
                  <select className="select" value={form.payment_mode} onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}>
                    <option>NEFT</option><option>RTGS</option><option>IMPS</option><option>UPI</option><option>Cheque</option>
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">Payment Date</label>
                  <input type="date" className="input" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label">Gross Amount (₹) <span className="req">*</span></label>
                  <input type="number" min="0.01" step="0.01" className="input tabular" value={form.gross_amount} onChange={(e) => setForm({ ...form, gross_amount: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">TDS Deducted (₹)</label>
                  <input type="number" min="0" step="0.01" className="input tabular" value={form.tds_amount} onChange={(e) => setForm({ ...form, tds_amount: e.target.value })} />
                </div>
                <div className="field">
                  <label className="field-label">UTR / Reference #</label>
                  <input className="input tabular" placeholder="HDFCN52026..." value={form.utr_number} onChange={(e) => setForm({ ...form, utr_number: e.target.value })} />
                </div>
                <div className="field">
                  <label className="field-label">Status</label>
                  <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="processed">Processed (Paid)</option>
                    <option value="initiated">Initiated (Batch Export)</option>
                  </select>
                </div>
              </div>

              <div className="totals-box" style={{ marginLeft: 0, width: '100%' }}>
                <div className="totals-row grand"><span>Net Bank Payout</span><span>{formatINR3(netPaid)}</span></div>
              </div>

              <div className="field">
                <label className="field-label">Remarks</label>
                <input className="input" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Batch ref or narration" />
              </div>
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Record Payout'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
