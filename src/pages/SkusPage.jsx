import { useCallback, useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatINR } from '../utils/format.js'

export default function SkusPage() {
  const { notify } = useToast()
  const [skus, setSkus] = useState([])
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({
    code: '',
    name: '',
    category: 'Grains & Rice',
    hsn_code: '10063020',
    grade: '',
    unit: 'MT',
    unit_rate: '',
    gst_rate: 5,
    stock_qty: 50,
    warehouse: 'Indore Central Silo',
  })

  const load = useCallback(async () => {
    try {
      setSkus(await api('/api/skus'))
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
      await api('/api/skus', { method: 'POST', body: { ...form, unit_rate: Number(form.unit_rate), gst_rate: Number(form.gst_rate), stock_qty: Number(form.stock_qty) } })
      setShowModal(false)
      setForm({ ...form, code: '', name: '', grade: '', unit_rate: '' })
      notify('New SKU added to catalog')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function adjustStock(sku, delta) {
    const next = Math.max(0, sku.stock_qty + delta)
    try {
      await api(`/api/skus/${sku.id}/stock`, { method: 'PATCH', body: { stock_qty: next } })
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>SKUs &amp; Stocks</h1>
          <p>Commodity master catalog with HSN codes, default GST rates, and live warehouse stock balances.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={16} /> Add SKU
        </button>
      </div>

      <section className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU Code</th>
                <th>Commodity &amp; Grade</th>
                <th>Category</th>
                <th>HSN</th>
                <th className="num">Base Rate</th>
                <th className="num">GST</th>
                <th>Warehouse</th>
                <th className="num">Available Stock</th>
                <th className="num">Adjust</th>
              </tr>
            </thead>
            <tbody>
              {skus.map((s) => (
                <tr key={s.id}>
                  <td className="po-link">{s.code}</td>
                  <td>
                    <div className="cell-primary">{s.name}</div>
                    <div className="cell-sub">{s.grade || 'Standard grade'}</div>
                  </td>
                  <td><span className="badge badge-neutral">{s.category}</span></td>
                  <td className="tabular">{s.hsn_code}</td>
                  <td className="num" style={{ fontWeight: 600 }}>{formatINR(s.unit_rate)}/{s.unit}</td>
                  <td className="num">{s.gst_rate}%</td>
                  <td>{s.warehouse}</td>
                  <td className="num">
                    <span className={`badge ${s.stock_qty <= s.reorder_level ? 'badge-pending_approval' : 'badge-delivered'}`}>
                      {s.stock_qty} {s.unit}
                    </span>
                  </td>
                  <td className="num">
                    <div className="row-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => adjustStock(s, -10)}>-10</button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => adjustStock(s, 10)}>+10</button>
                    </div>
                  </td>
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
              <h2>Add Commodity SKU</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowModal(false)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label className="field-label">SKU Code *</label>
                  <input className="input" placeholder="SKU-JEERA-01" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">Category</label>
                  <select className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    <option>Grains &amp; Rice</option>
                    <option>Pulses &amp; Dal</option>
                    <option>Edible Oils</option>
                    <option>Sweeteners</option>
                    <option>Oilseeds</option>
                    <option>Flours</option>
                    <option>Spices</option>
                  </select>
                </div>
                <div className="field span-2">
                  <label className="field-label">Commodity Name *</label>
                  <input className="input" placeholder="e.g. Cumin Seed (Unjha Bold)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">HSN Code</label>
                  <input className="input tabular" value={form.hsn_code} onChange={(e) => setForm({ ...form, hsn_code: e.target.value })} />
                </div>
                <div className="field">
                  <label className="field-label">GST %</label>
                  <select className="select" value={form.gst_rate} onChange={(e) => setForm({ ...form, gst_rate: e.target.value })}>
                    <option value={0}>0%</option>
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">Base Rate (₹/MT) *</label>
                  <input type="number" className="input tabular" value={form.unit_rate} onChange={(e) => setForm({ ...form, unit_rate: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">Opening Stock (MT)</label>
                  <input type="number" className="input tabular" value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} />
                </div>
                <div className="field span-2">
                  <label className="field-label">Quality Grade / Spec</label>
                  <input className="input" placeholder="e.g. 99% machine clean · <10% moisture" value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save SKU</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
