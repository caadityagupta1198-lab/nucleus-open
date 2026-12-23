import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, FileText, IndianRupee, Paperclip, Search, Trash2, Upload, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR, formatINR3, statusLabel } from '../utils/format.js'

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

export default function PurchaseBillsPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState({ billsCount: 0, billedAmount: 0, paidAmount: 0, outstandingAmount: 0 })
  const [parties, setParties] = useState([])
  const [pos, setPos] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null)

  const [form, setForm] = useState({
    bill_number: '',
    vendor_invoice_no: '',
    po_number: '',
    party_id: '',
    bill_date: () => new Date().toISOString().slice(0, 10),
    due_in_days: 15,
    taxable_amount: '',
    gst_rate: 5,
    tds_rate: 0.1,
    remarks: '',
  })
  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10))

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [res, p, poRes] = await Promise.all([
        api('/api/purchase-bills'),
        api('/api/parties'),
        api('/api/purchase-orders'),
      ])
      setRows(res.data || [])
      setSummary(res.summary || { billsCount: 0, billedAmount: 0, paidAmount: 0, outstandingAmount: 0 })
      setParties(p || [])
      setPos(poRes?.data || [])
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  const calc = useMemo(() => {
    const taxable = Number(form.taxable_amount) || 0
    const gst = taxable * ((Number(form.gst_rate) || 0) / 100)
    const total = taxable + gst
    const tds = taxable * ((Number(form.tds_rate) || 0) / 100)
    const netPayable = Math.max(0, total - tds)
    return { taxable, gst, total, tds, netPayable }
  }, [form.taxable_amount, form.gst_rate, form.tds_rate])

  async function handleAdd(e) {
    e.preventDefault()
    if (!form.party_id || !(calc.total > 0)) {
      notify('Select a vendor and enter taxable amount.', 'error')
      return
    }
    setBusy(true)
    try {
      let documentId = null
      if (file) {
        if (file.size > 5 * 1024 * 1024) {
          throw new Error('File must be 5 MB or smaller.')
        }
        const b64 = await fileToBase64(file)
        const doc = await api('/api/documents', {
          method: 'POST',
          body: {
            entity_type: 'purchase_bill',
            doc_kind: 'bill_pdf',
            filename: file.name,
            mime_type: file.type || 'application/pdf',
            content_base64: b64,
          },
        })
        documentId = doc.id
      }

      await api('/api/purchase-bills', {
        method: 'POST',
        body: {
          bill_number: form.bill_number,
          vendor_invoice_no: form.vendor_invoice_no,
          po_number: form.po_number,
          party_id: Number(form.party_id),
          bill_date: billDate,
          due_in_days: Number(form.due_in_days || 15),
          taxable_amount: calc.taxable,
          gst_rate: Number(form.gst_rate),
          gst_amount: calc.gst,
          tds_rate: Number(form.tds_rate),
          tds_amount: calc.tds,
          total_amount: calc.total,
          remarks: form.remarks,
          document_id: documentId,
        },
      })
      setShowAdd(false)
      setFile(null)
      setForm({ bill_number: '', vendor_invoice_no: '', po_number: '', party_id: '', due_in_days: 15, taxable_amount: '', gst_rate: 5, tds_rate: 0.1, remarks: '' })
      notify(documentId ? 'Purchase bill and attachment uploaded permanently!' : 'Purchase bill recorded')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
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

  const filtered = rows.filter((r) => !search || [r.bill_number, r.vendor_invoice_no, r.po_number, r.vendor_name, r.vendor_gstin].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase())))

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
          <input placeholder="Search Bill #, Vendor Invoice #, PO # or Vendor Name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="n-toolbar-controls">
          <a href="/api/zoho/export/bills" className="btn btn-secondary btn-sm" style={{ padding: '8.5px 12px' }} title="Export Zoho Books Bills CSV">
            <Download size={14} /> Zoho CSV
          </a>
          <button type="button" className="btn btn-primary" style={{ padding: '9px 18px', borderRadius: 6 }} onClick={() => setShowAdd(true)}>
            <Upload size={14} /> Upload Purchase Bill
          </button>
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-table-meta-bar">
          <span className="n-micro">Purchase Bills (PDF/Image attachments stored permanently in PostgreSQL)</span>
          <span className="n-pagination">{loading ? 'Loading...' : filtered.length > 0 ? `1 - ${filtered.length} of ${filtered.length}` : '0 of 0'}</span>
        </div>
        <div className="table-scroll">
          {loading ? (
            <div className="n-loading-bar">Loading purchase bills...</div>
          ) : filtered.length === 0 ? (
            <div className="n-empty-card">
              <h3>{rows.length === 0 ? 'No purchase bills uploaded yet' : 'No matching purchase bills'}</h3>
              <p>Upload vendor invoices (PDF/PNG/JPG up to 5 MB) with GST &amp; TDS breakdown and link them to POs and Payment Requests.</p>
            </div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Bill / Invoice #</th>
                  <th>Date</th>
                  <th>Vendor</th>
                  <th>Status</th>
                  <th className="num">Amount &amp; TDS</th>
                  <th>File</th>
                  <th className="n-sticky-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr key={b.id}>
                    <td className="n-nowrap">
                      <div style={{ fontWeight: 600 }}>{b.bill_number}</div>
                      <div className="n-micro">
                        {b.vendor_invoice_no ? `Inv: ${b.vendor_invoice_no}` : ''}{b.po_number ? ` · PO: ${b.po_number}` : ''}
                      </div>
                    </td>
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
                      <div className="n-micro">
                        Bal: {formatINR3(Math.max(0, Number(b.total_amount) - Number(b.paid_amount)))}
                        {Number(b.tds_amount) > 0 ? ` · TDS ${formatINR(b.tds_amount)}` : ''}
                      </div>
                    </td>
                    <td className="n-nowrap">
                      {b.document_id ? (
                        <a
                          href={`/api/documents/${b.document_id}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="n-underlined-count"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}
                        >
                          <Paperclip size={13} /> View
                        </a>
                      ) : (
                        <span className="n-micro">—</span>
                      )}
                    </td>
                    <td className="n-sticky-action n-nowrap">
                      <div className="n-action-icons">
                        {b.status !== 'paid' && (
                          <button type="button" className="n-outline-btn" onClick={() => markPaid(b)}>Mark Paid</button>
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
          <form className="drawer drawer-wide" onSubmit={handleAdd}>
            <div className="drawer-header">
              <div>
                <h2>Upload Purchase Bill</h2>
                <div className="cell-sub">Attach PDF/Image invoice with automatic GST &amp; TDS calculation</div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowAdd(false)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              {parties.length === 0 ? (
                <div className="login-alert login-alert-info">Add a vendor first under <strong>Users → Onboarding &amp; KYC</strong>.</div>
              ) : (
                <>
                  <div className="form-grid">
                    <div className="field span-2">
                      <label className="field-label">Vendor <span className="req">*</span></label>
                      <select className="select" value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })} required>
                        <option value="">Select vendor</option>
                        {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.gstin || p.city})</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label className="field-label">Vendor Invoice #</label>
                      <input className="input" placeholder="e.g. SUP/26-27/104" value={form.vendor_invoice_no} onChange={(e) => setForm({ ...form, vendor_invoice_no: e.target.value })} />
                    </div>
                    <div className="field">
                      <label className="field-label">Linked Purchase Order</label>
                      <select className="select" value={form.po_number} onChange={(e) => setForm({ ...form, po_number: e.target.value })}>
                        <option value="">None / Direct bill</option>
                        {pos.map((p) => <option key={p.id} value={p.po_number}>{p.po_number} — {p.party_name}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label className="field-label">Bill Date</label>
                      <input type="date" className="input" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
                    </div>
                    <div className="field">
                      <label className="field-label">Due In (Days)</label>
                      <input type="number" min="0" className="input tabular" value={form.due_in_days} onChange={(e) => setForm({ ...form, due_in_days: e.target.value })} />
                    </div>
                  </div>

                  <div className="detail-section">
                    <h3>Tax Breakdown (GST &amp; TDS)</h3>
                    <div className="form-grid-3">
                      <div className="field">
                        <label className="field-label">Taxable Amount (₹) <span className="req">*</span></label>
                        <input type="number" min="1" step="0.01" className="input tabular" value={form.taxable_amount} onChange={(e) => setForm({ ...form, taxable_amount: e.target.value })} required />
                      </div>
                      <div className="field">
                        <label className="field-label">GST Rate (%)</label>
                        <select className="select" value={form.gst_rate} onChange={(e) => setForm({ ...form, gst_rate: e.target.value })}>
                          <option value={0}>0%</option>
                          <option value={5}>5%</option>
                          <option value={12}>12%</option>
                          <option value={18}>18%</option>
                          <option value={28}>28%</option>
                        </select>
                      </div>
                      <div className="field">
                        <label className="field-label">TDS Rate (%)</label>
                        <select className="select" value={form.tds_rate} onChange={(e) => setForm({ ...form, tds_rate: e.target.value })}>
                          <option value={0}>0%</option>
                          <option value={0.1}>0.1% (194Q)</option>
                          <option value={1}>1% (194C)</option>
                          <option value={2}>2% (194C Co.)</option>
                          <option value={10}>10% (194J)</option>
                        </select>
                      </div>
                    </div>
                    <div className="totals-box" style={{ marginTop: 14 }}>
                      <div className="totals-row"><span>Taxable Value</span><span>{formatINR3(calc.taxable)}</span></div>
                      <div className="totals-row"><span>GST ({form.gst_rate}%)</span><span>{formatINR3(calc.gst)}</span></div>
                      <div className="totals-row"><span>Invoice Gross Total</span><span>{formatINR3(calc.total)}</span></div>
                      <div className="totals-row"><span>Less: TDS ({form.tds_rate}%)</span><span>-{formatINR3(calc.tds)}</span></div>
                      <div className="totals-row grand"><span>Net Payable</span><span>{formatINR3(calc.netPayable)}</span></div>
                    </div>
                  </div>

                  <div className="field">
                    <label className="field-label">Attach Bill File (PDF, PNG, JPG, WEBP — max 5 MB)</label>
                    <label
                      style={{
                        border: '1.5px dashed var(--border-strong)',
                        borderRadius: 8,
                        padding: 18,
                        textAlign: 'center',
                        cursor: 'pointer',
                        background: file ? '#f4eee8' : '#faf8f5',
                      }}
                    >
                      <input
                        type="file"
                        accept=".pdf,image/png,image/jpeg,image/webp"
                        style={{ display: 'none' }}
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                      />
                      <Upload size={18} style={{ color: 'var(--brand-brown)', marginBottom: 4 }} />
                      <div style={{ fontSize: 13, fontWeight: 600 }}>
                        {file ? `${file.name} (${(file.size / 1024).toFixed(1)} KB)` : 'Click to attach vendor invoice PDF or image'}
                      </div>
                      <div className="n-micro">Stored permanently in your PostgreSQL database</div>
                    </label>
                  </div>

                  <div className="field">
                    <label className="field-label">Remarks</label>
                    <textarea rows={2} className="textarea" placeholder="GRN reference, weighbridge slip, deduction notes..." value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
                  </div>
                </>
              )}
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy || parties.length === 0}>
                {busy ? 'Uploading...' : 'Save & Upload Bill'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
