import { useMemo, useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatINR3 } from '../utils/format.js'

const PAYMENT_TERMS = ['Net 7', 'Net 15', 'Net 21', 'Net 30', 'Advance 25%', 'Advance 100%', 'LC 30 Days']
const DELIVERY_TYPES = ['FOR', 'Ex-Factory', 'Ex-Mill', 'FOB']

function emptyItem(skus) {
  const s = skus[0]
  if (!s) {
    return { sku_id: '', sku_name: '', category: 'Grains & Rice', hsn_code: '', spec: '', qty: 10, unit: 'MT', unit_rate: 30000, gst_rate: 5 }
  }
  return {
    sku_id: s.id,
    sku_name: s.name,
    category: s.category,
    hsn_code: s.hsn_code,
    spec: s.grade || '',
    qty: 10,
    unit: s.unit,
    unit_rate: s.unit_rate,
    gst_rate: s.gst_rate,
  }
}

export default function PoFormModal({ initialPo, parties, skus, onClose, onSaved }) {
  const { notify } = useToast()
  const isEdit = Boolean(initialPo)
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [defaultExpiry] = useState(() => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10))
  const [defaultDelivery] = useState(() => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10))

  const [partyId, setPartyId] = useState(initialPo?.party_id || '')
  const selectedParty = parties.find((x) => String(x.id) === String(partyId))

  const [customerPoNo, setCustomerPoNo] = useState(initialPo?.customer_po_number || '')
  const [deliveryType, setDeliveryType] = useState(initialPo?.delivery_type || 'FOR')
  const [paymentTerms, setPaymentTerms] = useState(initialPo?.payment_terms || '')
  const [orderDate, setOrderDate] = useState(initialPo?.order_date || today)
  const [expiryDate, setExpiryDate] = useState(initialPo?.expiry_date || defaultExpiry)
  const [deliveryDate, setDeliveryDate] = useState(initialPo?.delivery_date || defaultDelivery)
  const [billTo, setBillTo] = useState(initialPo?.bill_to || '')
  const [shipTo, setShipTo] = useState(initialPo?.ship_to || initialPo?.delivery_location || '')
  const [notes, setNotes] = useState(initialPo?.notes || '')
  const [items, setItems] = useState(
    initialPo?.items?.length
      ? initialPo.items.map((it) => ({
          sku_id: it.sku_id || '',
          sku_name: it.sku_name,
          category: it.category,
          hsn_code: it.hsn_code || '',
          spec: it.spec || '',
          qty: it.qty,
          unit: it.unit,
          unit_rate: it.unit_rate,
          gst_rate: it.gst_rate,
        }))
      : [emptyItem(skus)],
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const totals = useMemo(() => {
    let subtotal = 0
    let tax = 0
    let qty = 0
    for (const it of items) {
      const q = Number(it.qty) || 0
      const r = Number(it.unit_rate) || 0
      const g = Number(it.gst_rate) || 0
      const base = q * r
      subtotal += base
      tax += base * (g / 100)
      qty += q
    }
    return { subtotal, tax, total: subtotal + tax, qty }
  }, [items])

  function handleCustomerChange(nextId) {
    setPartyId(nextId)
    const p = parties.find((x) => String(x.id) === String(nextId))
    if (p) {
      setPaymentTerms(p.payment_terms || 'Net 15')
      const addr = `${p.address || p.city}, ${p.state}`
      setBillTo(addr)
      setShipTo(addr)
    }
  }

  function handleSkuChange(idx, skuId) {
    const s = skus.find((x) => String(x.id) === String(skuId))
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row
        if (!s) return { ...row, sku_id: '' }
        return {
          ...row,
          sku_id: s.id,
          sku_name: s.name,
          category: s.category,
          hsn_code: s.hsn_code,
          spec: s.grade || '',
          unit: s.unit,
          unit_rate: s.unit_rate,
          gst_rate: s.gst_rate,
        }
      }),
    )
  }

  function handleReset() {
    setPartyId('')
    setCustomerPoNo('')
    setDeliveryType('FOR')
    setPaymentTerms('')
    setOrderDate(today)
    setExpiryDate(defaultExpiry)
    setDeliveryDate(defaultDelivery)
    setBillTo('')
    setShipTo('')
    setNotes('')
    setItems([emptyItem(skus)])
    setError('')
  }

  async function submit() {
    setError('')
    if (!partyId) {
      setError('Please select a customer first.')
      return
    }
    setBusy(true)
    try {
      const payload = {
        party_id: Number(partyId),
        customer_po_number: customerPoNo,
        order_date: orderDate,
        expiry_date: expiryDate,
        delivery_date: deliveryDate,
        deal_type: initialPo?.deal_type || 'Direct',
        delivery_type: deliveryType,
        payment_terms: paymentTerms || 'Net 15',
        bill_to: billTo,
        ship_to: shipTo,
        delivery_location: shipTo || billTo,
        notes,
        status: isEdit ? initialPo.status : 'approved',
        items: items.map((it) => ({
          ...it,
          qty: Number(it.qty),
          unit_rate: Number(it.unit_rate),
          gst_rate: Number(it.gst_rate),
        })),
      }
      const saved = isEdit
        ? await api(`/api/purchase-orders/${initialPo.id}`, { method: 'PUT', body: payload })
        : await api('/api/purchase-orders', { method: 'POST', body: payload })
      notify(isEdit ? `Updated ${saved.po_number}` : `Created ${saved.po_number}`)
      onSaved(saved)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer drawer-wide" role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit Purchase Order' : 'Create Purchase Order'}>
        <div className="drawer-header" style={{ alignItems: 'center' }}>
          <h2 style={{ fontSize: 19, fontWeight: 700 }}>
            {isEdit ? `Edit ${initialPo.po_number}` : 'Create Purchase Order'}
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="n-outline-btn"
              onClick={() => notify('Upload PDF/image parser coming soon — plug in any open-source OCR API!', 'info')}
            >
              Magic Upload
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close drawer">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="drawer-body" style={{ gap: 18 }}>
          {error && <div className="login-alert login-alert-error" style={{ marginBottom: 0 }}>{error}</div>}

          <div>
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Enter Purchase Order Details</h3>

            <div className="field" style={{ marginBottom: 14 }}>
              <label className="field-label" htmlFor="po-customer">Select Customer <span className="req">*</span></label>
              <select id="po-customer" className="select" value={partyId} onChange={(e) => handleCustomerChange(e.target.value)}>
                <option value="">Select customer</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.gstin || p.city})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-grid-3" style={{ marginBottom: 14 }}>
              <div className="field">
                <label className="field-label" htmlFor="po-cust-num">PO Number</label>
                <input
                  id="po-cust-num"
                  className="input"
                  placeholder="Enter PO number"
                  value={customerPoNo}
                  onChange={(e) => setCustomerPoNo(e.target.value)}
                />
                {!partyId && <span style={{ fontSize: 11, color: '#e17070' }}>Please select buyer first</span>}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="po-delivery-type">Delivery Type <span className="req">*</span></label>
                <select id="po-delivery-type" className="select" value={deliveryType} onChange={(e) => setDeliveryType(e.target.value)}>
                  {DELIVERY_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="po-terms">Payment Terms <span className="req">*</span></label>
                <select id="po-terms" className="select" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)}>
                  <option value="">Select terms</option>
                  {PAYMENT_TERMS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div className="form-grid-3" style={{ marginBottom: 14 }}>
              <div className="field">
                <label className="field-label" htmlFor="po-issue-date">Issue Date <span className="req">*</span></label>
                <input id="po-issue-date" type="date" className="input" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="po-expiry-date">Expiry Date <span className="req">*</span></label>
                <input id="po-expiry-date" type="date" className="input" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="po-delivery-date">Expect. Delivery Date <span className="req">*</span></label>
                <input id="po-delivery-date" type="date" className="input" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
              </div>
            </div>

            <div className="form-grid" style={{ marginBottom: 10 }}>
              <div className="field">
                <label className="field-label" htmlFor="po-bill-to">Bill To <span className="req">*</span></label>
                <input
                  id="po-bill-to"
                  className="input"
                  placeholder="Select an address"
                  value={billTo}
                  onChange={(e) => setBillTo(e.target.value)}
                />
                <div className="address-preview">
                  {billTo ? (
                    <>
                      <strong>{selectedParty?.name}</strong><br />
                      {billTo}<br />
                      {selectedParty?.gstin && <span>GSTIN: {selectedParty.gstin}</span>}
                    </>
                  ) : (
                    <span style={{ color: '#a89f97' }}>Selected billing address</span>
                  )}
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="po-ship-to">Ship To <span className="req">*</span></label>
                <input
                  id="po-ship-to"
                  className="input"
                  placeholder="Select an address"
                  value={shipTo}
                  onChange={(e) => setShipTo(e.target.value)}
                />
                <div className="address-preview">
                  {shipTo ? (
                    <>
                      <strong>{selectedParty?.name}</strong><br />
                      {shipTo}
                    </>
                  ) : (
                    <span style={{ color: '#a89f97' }}>Selected shipping address</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="detail-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Products ({items.length})</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setItems((prev) => [...prev, emptyItem(skus)])}>
                <Plus size={14} /> Add Line Item
              </button>
            </div>

            {items.map((it, idx) => {
              const lineTotal = (Number(it.qty) || 0) * (Number(it.unit_rate) || 0) * (1 + (Number(it.gst_rate) || 0) / 100)
              return (
                <div key={idx} className="line-item-row" style={{ gridTemplateColumns: '2fr 0.7fr 0.9fr 0.6fr 1fr auto' }}>
                  <select className="select" value={it.sku_id} onChange={(e) => handleSkuChange(idx, e.target.value)}>
                    {skus.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input type="number" min="0.1" step="0.5" className="input tabular" value={it.qty} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)))} />
                  <input type="number" min="1" step="10" className="input tabular" value={it.unit_rate} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unit_rate: e.target.value } : r)))} />
                  <select className="select tabular" value={it.gst_rate} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, gst_rate: e.target.value } : r)))}>
                    <option value={0}>0%</option>
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                  </select>
                  <div className="tabular" style={{ textAlign: 'right', fontWeight: 600, fontSize: 12.5 }}>{formatINR3(lineTotal)}</div>
                  <button type="button" className="btn btn-ghost btn-icon" disabled={items.length <= 1} onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}>
                    <Trash2 size={14} />
                  </button>
                </div>
              )
            })}

            <div className="totals-box" style={{ marginTop: 14 }}>
              <div className="totals-row"><span>Total Amount (Excl. Tax)</span><span>{formatINR3(totals.subtotal)}</span></div>
              <div className="totals-row"><span>Tax Total (GST)</span><span>{formatINR3(totals.tax)}</span></div>
              <div className="totals-row grand"><span>Grand Total</span><span>{formatINR3(totals.total)}</span></div>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="po-notes">Remarks / Notes</label>
            <textarea id="po-notes" rows={2} className="textarea" placeholder="Enter remarks" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        <div className="drawer-footer" style={{ justifyContent: 'flex-end', background: '#ffffff' }}>
          <button type="button" className="n-outline-btn" style={{ minWidth: 112, padding: '10px 18px' }} onClick={handleReset}>
            Reset
          </button>
          <button
            id="btn-save-po"
            type="button"
            className="btn btn-primary"
            style={{ minWidth: 124, padding: '10px 18px' }}
            disabled={busy || !partyId}
            onClick={submit}
          >
            {busy ? 'Saving...' : 'Submit'}
          </button>
        </div>
      </aside>
    </div>
  )
}
