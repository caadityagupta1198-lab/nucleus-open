import { useCallback, useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatINR } from '../utils/format.js'

export default function PartiesPage() {
  const { notify } = useToast()
  const [parties, setParties] = useState([])
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({
    name: '',
    type: 'buyer',
    gstin: '',
    contact_person: '',
    phone: '',
    city: '',
    state: 'Maharashtra',
    payment_terms: 'Net 15',
    credit_limit: 2500000,
  })

  const load = useCallback(async () => {
    try {
      setParties(await api('/api/parties'))
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function handleCreate(e) {
    e.preventDefault()
    try {
      await api('/api/parties', { method: 'POST', body: { ...form, credit_limit: Number(form.credit_limit) } })
      setShowModal(false)
      setForm({ ...form, name: '', gstin: '', contact_person: '', phone: '', city: '' })
      notify('Counterparty added')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Parties &amp; Buyers</h1>
          <p>Directory of MSME buyers, mills, and commodity suppliers with GSTIN and credit exposure.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={16} /> Add Party
        </button>
      </div>

      <section className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Business Name</th>
                <th>Type</th>
                <th>Location</th>
                <th>Contact</th>
                <th>Terms</th>
                <th className="num">POs</th>
                <th className="num">Trade Volume</th>
                <th className="num">Credit Limit</th>
              </tr>
            </thead>
            <tbody>
              {parties.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="cell-primary">{p.name}</div>
                    <div className="cell-sub tabular">{p.gstin || 'No GSTIN'}</div>
                  </td>
                  <td><span className="badge badge-brown" style={{ textTransform: 'capitalize' }}>{p.type}</span></td>
                  <td>{p.city}, {p.state}</td>
                  <td>
                    <div>{p.contact_person || '—'}</div>
                    <div className="cell-sub tabular">{p.phone || '—'}</div>
                  </td>
                  <td>{p.payment_terms}</td>
                  <td className="num">{p.po_count}</td>
                  <td className="num" style={{ fontWeight: 600 }}>{formatINR(p.lifetime_volume, true)}</td>
                  <td className="num">{formatINR(p.credit_limit, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showModal && (
        <div className="overlay overlay-center">
          <form className="modal modal-sm" onSubmit={handleCreate}>
            <div className="modal-header">
              <h2>Add Buyer / Supplier</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowModal(false)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field span-2">
                  <label className="field-label">Business Name *</label>
                  <input className="input" placeholder="e.g. Malwa Foods Pvt. Ltd." value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">Party Type</label>
                  <select className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                    <option value="buyer">Buyer</option>
                    <option value="supplier">Supplier</option>
                    <option value="both">Both</option>
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">GSTIN</label>
                  <input className="input tabular" placeholder="27AABCM1234F1Z5" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
                </div>
                <div className="field">
                  <label className="field-label">City *</label>
                  <input className="input" placeholder="Pune" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">State *</label>
                  <input className="input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">Contact Person</label>
                  <input className="input" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} />
                </div>
                <div className="field">
                  <label className="field-label">Phone</label>
                  <input className="input tabular" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Party</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
