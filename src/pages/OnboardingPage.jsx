import { useCallback, useEffect, useState } from 'react'
import { Check, FileSearch, Paperclip, Plus, Search, Upload, X, XCircle } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { statusLabel } from '../utils/format.js'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'approved', label: 'Approved' },
  { key: 'pending', label: 'Pending Application' },
  { key: 'in_review', label: 'In Review' },
  { key: 'rejected', label: 'Rejected' },
]

const DOC_KINDS = [
  { value: 'gst_cert', label: 'GST Certificate' },
  { value: 'pan_card', label: 'PAN Card' },
  { value: 'cancelled_cheque', label: 'Cancelled Cheque' },
  { value: 'msme_cert', label: 'MSME / Udyam Certificate' },
]

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

export default function OnboardingPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [counts, setCounts] = useState({})
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [selected, setSelected] = useState(null)
  const [docKind, setDocKind] = useState('gst_cert')
  const [docFile, setDocFile] = useState(null)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const [form, setForm] = useState({
    name: '',
    trade_name: '',
    type: 'both',
    distribution_type: 'Wholesaler',
    gstin: '',
    pan: '',
    udyam_number: '',
    contact_person: '',
    phone: '',
    email: '',
    city: '',
    state: 'Maharashtra',
    address: '',
    credit_limit: 2500000,
    payment_terms: 'Net 15',
    bank_account_name: '',
    bank_account_number: '',
    bank_ifsc: '',
    bank_name: '',
    bank_branch: '',
    kyc_notes: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api('/api/onboarding')
      setRows(res.data || [])
      setCounts(res.counts || {})
      if (selected) {
        const refreshed = (res.data || []).find((r) => r.id === selected.id)
        if (refreshed) setSelected(refreshed)
      }
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load()
  }, [load])

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/api/onboarding', {
        method: 'POST',
        body: { ...form, credit_limit: Number(form.credit_limit || 0) },
      })
      setShowCreate(false)
      setForm({
        ...form, name: '', trade_name: '', gstin: '', pan: '', udyam_number: '',
        contact_person: '', phone: '', email: '', city: '', address: '',
        bank_account_name: '', bank_account_number: '', bank_ifsc: '', bank_name: '', bank_branch: '', kyc_notes: '',
      })
      notify('Onboarding application submitted')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function updateStatus(id, approvalStatus) {
    setBusy(true)
    try {
      await api(`/api/onboarding/${id}/status`, {
        method: 'PATCH',
        body: { approval_status: approvalStatus, kyc_notes: notes },
      })
      notify(`KYC status updated to ${statusLabel(approvalStatus)}`)
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function uploadKycDoc(e) {
    e.preventDefault()
    if (!selected || !docFile) return
    setBusy(true)
    try {
      if (docFile.size > 5 * 1024 * 1024) throw new Error('File must be 5 MB or smaller.')
      const b64 = await fileToBase64(docFile)
      await api('/api/documents', {
        method: 'POST',
        body: {
          entity_type: 'party_kyc',
          entity_id: selected.id,
          doc_kind: docKind,
          filename: docFile.name,
          mime_type: docFile.type || 'application/pdf',
          content_base64: b64,
        },
      })
      setDocFile(null)
      notify('KYC document uploaded permanently!')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const filtered = rows.filter((r) => {
    if (tab !== 'all' && r.approval_status !== tab) return false
    if (!search) return true
    const q = search.toLowerCase()
    return [r.name, r.trade_name, r.gstin, r.pan, r.city, r.contact_person].some((v) => String(v || '').toLowerCase().includes(q))
  })

  return (
    <div>
      <div className="n-toolbar-row">
        <div className="n-search-box">
          <Search size={15} />
          <input placeholder="Search by legal name, trade name, GSTIN, PAN or city" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="n-toolbar-controls">
          <button type="button" className="btn btn-primary" style={{ padding: '9px 18px', borderRadius: 6 }} onClick={() => setShowCreate(true)}>
            <Plus size={15} /> Onboard Party
          </button>
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-seg-tabs">
          {TABS.map((t) => (
            <button key={t.key} type="button" className={`n-seg-tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              {t.label} ({loading ? '·' : counts[t.key] || 0})
            </button>
          ))}
        </div>

        <div className="table-scroll">
          {loading ? (
            <div className="n-loading-bar">Loading onboarding applications...</div>
          ) : filtered.length === 0 ? (
            <div className="n-empty-card">
              <h3>No onboarding applications</h3>
              <p>Onboard customers and vendors with validated GSTIN, PAN, IFSC bank details, and uploaded KYC certificates.</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>
                <Plus size={14} /> Start Onboarding
              </button>
            </div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Business Name</th>
                  <th>Role / Channel</th>
                  <th>GSTIN / PAN</th>
                  <th>Bank Details</th>
                  <th>KYC Docs</th>
                  <th>Status</th>
                  <th className="n-sticky-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => { setSelected(p); setNotes(p.kyc_notes || '') }}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div className="n-micro">{p.city}, {p.state}{p.contact_person ? ` · ${p.contact_person}` : ''}</div>
                    </td>
                    <td className="n-nowrap">
                      <span className="badge badge-brown" style={{ textTransform: 'capitalize' }}>{p.type}</span>
                      <div className="n-micro" style={{ marginTop: 2 }}>{p.distribution_type || '—'}</div>
                    </td>
                    <td className="n-nowrap tabular">
                      <div>{p.gstin || '—'}</div>
                      <div className="n-micro">{p.pan || 'No PAN'}</div>
                    </td>
                    <td className="n-nowrap">
                      <div>{p.bank_name || '—'}</div>
                      <div className="n-micro tabular">{p.bank_ifsc || 'Not added'}</div>
                    </td>
                    <td className="n-nowrap">
                      <span className="n-underlined-count">{p.documents?.length || 0}</span>
                    </td>
                    <td className="n-nowrap">
                      <span className={`n-pill n-pill-${p.approval_status === 'in_review' ? 'pending' : p.approval_status}`}>
                        {statusLabel(p.approval_status)}
                      </span>
                    </td>
                    <td className="n-sticky-action n-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="n-action-icons">
                        {p.approval_status !== 'approved' && (
                          <button type="button" className="btn btn-ghost btn-icon" title="Approve" onClick={() => updateStatus(p.id, 'approved')}>
                            <Check size={15} style={{ color: '#15803d' }} />
                          </button>
                        )}
                        {p.approval_status !== 'rejected' && p.approval_status !== 'approved' && (
                          <button type="button" className="btn btn-ghost btn-icon" title="Reject" onClick={() => updateStatus(p.id, 'rejected')}>
                            <XCircle size={15} style={{ color: '#b91c1c' }} />
                          </button>
                        )}
                        <button type="button" className="btn btn-ghost btn-icon" title="Review KYC" onClick={() => { setSelected(p); setNotes(p.kyc_notes || '') }}>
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

      {/* Create Onboarding Slide-Over Drawer */}
      {showCreate && (
        <div className="overlay" onClick={(e) => e.target === e.currentTarget && setShowCreate(false)}>
          <form className="drawer drawer-wide" onSubmit={handleSubmit}>
            <div className="drawer-header">
              <div>
                <h2>Onboard Customer / Vendor</h2>
                <div className="cell-sub">GSTIN, PAN, and IFSC formats are validated automatically</div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowCreate(false)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              <div className="detail-section">
                <h3>Basic &amp; Business Information</h3>
                <div className="form-grid">
                  <div className="field">
                    <label className="field-label">Legal Business Name <span className="req">*</span></label>
                    <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                  </div>
                  <div className="field">
                    <label className="field-label">Trade Name</label>
                    <input className="input" value={form.trade_name} onChange={(e) => setForm({ ...form, trade_name: e.target.value })} />
                  </div>
                  <div className="field">
                    <label className="field-label">Entity Role</label>
                    <select className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                      <option value="buyer">Buyer / Customer</option>
                      <option value="supplier">Vendor / Supplier</option>
                      <option value="both">Both</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label">Distribution Type</label>
                    <select className="select" value={form.distribution_type} onChange={(e) => setForm({ ...form, distribution_type: e.target.value })}>
                      <option>Wholesaler</option>
                      <option>Distributor</option>
                      <option>Manufacturer</option>
                      <option>Retailer</option>
                      <option>Broker</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label">GSTIN (15 chars)</label>
                    <input className="input tabular" placeholder="27AABCM1234F1Z5" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
                  </div>
                  <div className="field">
                    <label className="field-label">PAN (10 chars)</label>
                    <input className="input tabular" placeholder="AABCM1234F" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} />
                  </div>
                  <div className="field">
                    <label className="field-label">MSME / Udyam #</label>
                    <input className="input tabular" placeholder="UDYAM-MH-..." value={form.udyam_number} onChange={(e) => setForm({ ...form, udyam_number: e.target.value.toUpperCase() })} />
                  </div>
                  <div className="field">
                    <label className="field-label">Payment Terms</label>
                    <select className="select" value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })}>
                      <option>Net 7</option><option>Net 15</option><option>Net 21</option><option>Net 30</option><option>Advance 25%</option><option>LC 30 Days</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="detail-section">
                <h3>Contact &amp; Address</h3>
                <div className="form-grid">
                  <div className="field">
                    <label className="field-label">Contact Person</label>
                    <input className="input" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} />
                  </div>
                  <div className="field">
                    <label className="field-label">Contact Phone</label>
                    <input className="input tabular" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                  <div className="field">
                    <label className="field-label">Email</label>
                    <input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div className="field">
                    <label className="field-label">Credit Limit (INR)</label>
                    <input type="number" className="input tabular" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} />
                  </div>
                  <div className="field">
                    <label className="field-label">City <span className="req">*</span></label>
                    <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required />
                  </div>
                  <div className="field">
                    <label className="field-label">State <span className="req">*</span></label>
                    <input className="input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} required />
                  </div>
                  <div className="field span-2">
                    <label className="field-label">Registered Address</label>
                    <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                  </div>
                </div>
              </div>

              <div className="detail-section">
                <h3>Beneficiary Bank Details (used for NEFT/RTGS Bulk Payouts)</h3>
                <div className="form-grid">
                  <div className="field">
                    <label className="field-label">Account Holder Name</label>
                    <input className="input" value={form.bank_account_name} onChange={(e) => setForm({ ...form, bank_account_name: e.target.value })} />
                  </div>
                  <div className="field">
                    <label className="field-label">Account Number</label>
                    <input className="input tabular" value={form.bank_account_number} onChange={(e) => setForm({ ...form, bank_account_number: e.target.value })} />
                  </div>
                  <div className="field">
                    <label className="field-label">IFSC Code (11 chars)</label>
                    <input className="input tabular" placeholder="HDFC0001234" value={form.bank_ifsc} onChange={(e) => setForm({ ...form, bank_ifsc: e.target.value.toUpperCase() })} />
                  </div>
                  <div className="field">
                    <label className="field-label">Bank Name &amp; Branch</label>
                    <input className="input" placeholder="HDFC Bank, Andheri West" value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} />
                  </div>
                </div>
              </div>
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Submitting...' : 'Submit Onboarding'}</button>
            </div>
          </form>
        </div>
      )}

      {/* KYC Review & Document Upload Drawer */}
      {selected && (
        <div className="overlay" onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
          <aside className="drawer" style={{ width: 600 }}>
            <div className="drawer-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2>{selected.name}</h2>
                  <span className={`n-pill n-pill-${selected.approval_status === 'in_review' ? 'pending' : selected.approval_status}`}>{statusLabel(selected.approval_status)}</span>
                </div>
                <div className="cell-sub">GSTIN: {selected.gstin || '—'} · PAN: {selected.pan || '—'}</div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setSelected(null)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              <div className="detail-section">
                <h3>Bank &amp; Contact</h3>
                <div className="info-grid">
                  <div className="info-item"><div className="label">Account Holder</div><div className="value">{selected.bank_account_name || '—'}</div></div>
                  <div className="info-item"><div className="label">Account #</div><div className="value tabular">{selected.bank_account_number || '—'}</div></div>
                  <div className="info-item"><div className="label">IFSC</div><div className="value tabular">{selected.bank_ifsc || '—'}</div></div>
                  <div className="info-item"><div className="label">Bank</div><div className="value">{selected.bank_name || '—'}</div></div>
                </div>
              </div>

              <div className="detail-section">
                <h3>KYC Documents ({selected.documents?.length || 0})</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                  {(selected.documents || []).map((d) => (
                    <div key={d.id} className="bid-row">
                      <div>
                        <strong>{d.filename}</strong>
                        <div className="n-micro">{d.doc_kind.replaceAll('_', ' ')} · {(d.size_bytes / 1024).toFixed(1)} KB</div>
                      </div>
                      <a href={`/api/documents/${d.id}/download`} target="_blank" rel="noreferrer" className="n-outline-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Paperclip size={13} /> Open
                      </a>
                    </div>
                  ))}
                </div>
                <form onSubmit={uploadKycDoc} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select className="n-select" value={docKind} onChange={(e) => setDocKind(e.target.value)}>
                    {DOC_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                  </select>
                  <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={13} /> {docFile ? docFile.name.slice(0, 18) : 'Choose PDF/Image'}
                    <input type="file" accept=".pdf,image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={(e) => setDocFile(e.target.files?.[0] || null)} />
                  </label>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !docFile}>Upload</button>
                </form>
              </div>

              <div className="detail-section">
                <h3>Reviewer Notes &amp; Approval</h3>
                <textarea rows={2} className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Verification remarks..." style={{ marginBottom: 12 }} />
                <div className="n-workflow-grid">
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => updateStatus(selected.id, 'in_review')}>Move to In Review</button>
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => updateStatus(selected.id, 'approved')}>Approve Party</button>
                  <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => updateStatus(selected.id, 'rejected')}>Reject</button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
