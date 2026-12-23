import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Award, Gavel, Plus, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR, statusLabel } from '../utils/format.js'

export default function AuctionsPage() {
  const { notify } = useToast()
  const navigate = useNavigate()
  const [auctions, setAuctions] = useState([])
  const [parties, setParties] = useState([])
  const [skus, setSkus] = useState([])
  const [showNew, setShowNew] = useState(false)
  const [bidModal, setBidModal] = useState(null)

  const [form, setForm] = useState({ sku_id: '', qty: 25, ceiling_rate: 85000, delivery_location: 'Indore Central Silo' })
  const [bidForm, setBidForm] = useState({ party_id: '', bid_rate: '', lead_days: 4, note: '' })

  const load = useCallback(async () => {
    try {
      const [a, p, s] = await Promise.all([api('/api/auctions'), api('/api/parties'), api('/api/skus')])
      setAuctions(a)
      setParties(p)
      setSkus(s)
      if (!form.sku_id && s[0]) {
        setForm((prev) => ({ ...prev, sku_id: s[0].id, ceiling_rate: Math.round(s[0].unit_rate * 1.03) }))
      }
      if (!bidForm.party_id && p[0]) {
        setBidForm((prev) => ({ ...prev, party_id: p[0].id }))
      }
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load()
  }, [load])

  async function handleCreateAuction(e) {
    e.preventDefault()
    const sku = skus.find((x) => String(x.id) === String(form.sku_id))
    try {
      await api('/api/auctions', {
        method: 'POST',
        body: {
          sku_id: sku?.id || null,
          commodity_name: sku?.name || 'Custom Commodity',
          category: sku?.category || 'Grains & Rice',
          qty: Number(form.qty),
          ceiling_rate: Number(form.ceiling_rate),
          delivery_location: form.delivery_location,
        },
      })
      setShowNew(false)
      notify('Reverse auction RFQ launched')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handlePlaceBid(e) {
    e.preventDefault()
    try {
      await api(`/api/auctions/${bidModal.id}/bids`, {
        method: 'POST',
        body: { ...bidForm, party_id: Number(bidForm.party_id), bid_rate: Number(bidForm.bid_rate), lead_days: Number(bidForm.lead_days) },
      })
      setBidModal(null)
      notify('Supplier bid submitted')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleAward(auction, bid) {
    try {
      const res = await api(`/api/auctions/${auction.id}/award`, { method: 'POST', body: { bid_id: bid.id } })
      notify(`Awarded ${auction.rfq_number} → Created ${res.po_number}!`)
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Reverse Auctions</h1>
          <p>Competitive supplier bidding for agri-commodities. Awarding a winning quote auto-generates a confirmed Purchase Order.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowNew(true)}>
          <Plus size={16} /> Launch Reverse Auction
        </button>
      </div>

      <div className="cards-grid">
        {auctions.map((a) => {
          const lowestBid = a.bids?.[0]
          const savings = lowestBid ? (a.ceiling_rate - lowestBid.bid_rate) * a.qty : 0
          return (
            <article key={a.id} className="auction-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="po-link">{a.rfq_number}</span>
                    <span className={`badge badge-${a.status}`}>{statusLabel(a.status)}</span>
                  </div>
                  <h3 style={{ marginTop: 6, fontSize: 16 }}>{a.commodity_name}</h3>
                  <div className="cell-sub">{a.qty} {a.unit} · {a.delivery_location}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="cell-sub">Ceiling</div>
                  <div className="tabular" style={{ fontWeight: 700 }}>{formatINR(a.ceiling_rate)}/{a.unit}</div>
                </div>
              </div>

              {savings > 0 && (
                <div className="login-alert login-alert-info" style={{ margin: 0, display: 'flex', justifyContent: 'space-between' }}>
                  <span>Best bid savings vs. ceiling</span>
                  <strong className="tabular">{formatINR(savings)}</strong>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(a.bids || []).length === 0 ? (
                  <div className="cell-sub">No bids yet.</div>
                ) : (
                  a.bids.map((b, idx) => (
                    <div key={b.id} className={`bid-row ${idx === 0 && a.status === 'live' ? 'lowest' : ''}`}>
                      <div>
                        <div className="cell-primary">
                          {b.party_name}
                          {idx === 0 && <span className="sku-more-pill" style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca' }}>L1</span>}
                          {Number(b.is_awarded) === 1 && <span className="badge badge-delivered" style={{ marginLeft: 6 }}>Awarded</span>}
                        </div>
                        <div className="cell-sub">{b.lead_days}d lead · {b.note || b.party_city}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong className="tabular">{formatINR(b.bid_rate)}</strong>
                        {a.status === 'live' && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAward(a, b)}>
                            <Award size={13} /> Award
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                <span className="cell-sub">Closes {a.closes_at ? formatDate(String(a.closes_at).slice(0, 10)) : '—'}</span>
                {a.status === 'live' ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setBidModal(a)
                      setBidForm({ party_id: parties[0]?.id || '', bid_rate: Math.max(0, lowestBid ? Number(lowestBid.bid_rate) - 300 : Number(a.ceiling_rate || 0) - 500), lead_days: 4, note: '' })
                    }}
                  >
                    <Gavel size={13} /> Place Bid
                  </button>
                ) : a.awarded_po_number ? (
                  <button type="button" className="btn btn-amber btn-sm" onClick={() => navigate('/sales/purchase-orders')}>
                    View {a.awarded_po_number}
                  </button>
                ) : null}
              </div>
            </article>
          )
        })}
      </div>

      {showNew && (
        <div className="overlay overlay-center">
          <form className="modal modal-sm" onSubmit={handleCreateAuction}>
            <div className="modal-header">
              <h2>Launch Reverse Auction</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowNew(false)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label className="field-label">Commodity SKU</label>
                <select className="select" value={form.sku_id} onChange={(e) => {
                  const s = skus.find((x) => String(x.id) === e.target.value)
                  setForm((prev) => ({ ...prev, sku_id: e.target.value, ceiling_rate: s ? Math.round(s.unit_rate * 1.03) : prev.ceiling_rate }))
                }}>
                  {skus.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label className="field-label">Quantity (MT)</label>
                  <input type="number" min="1" className="input tabular" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">Ceiling Rate (₹/MT)</label>
                  <input type="number" min="1" className="input tabular" value={form.ceiling_rate} onChange={(e) => setForm({ ...form, ceiling_rate: e.target.value })} required />
                </div>
              </div>
              <div className="field">
                <label className="field-label">Delivery Location</label>
                <input className="input" value={form.delivery_location} onChange={(e) => setForm({ ...form, delivery_location: e.target.value })} required />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setShowNew(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Publish RFQ</button>
            </div>
          </form>
        </div>
      )}

      {bidModal && (
        <div className="overlay overlay-center">
          <form className="modal modal-sm" onSubmit={handlePlaceBid}>
            <div className="modal-header">
              <h2>Submit Bid — {bidModal.rfq_number}</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setBidModal(null)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label className="field-label">Supplier</label>
                <select className="select" value={bidForm.party_id} onChange={(e) => setBidForm({ ...bidForm, party_id: e.target.value })}>
                  {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.city})</option>)}
                </select>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label className="field-label">Bid Rate (₹/MT)</label>
                  <input type="number" min="1" className="input tabular" value={bidForm.bid_rate} onChange={(e) => setBidForm({ ...bidForm, bid_rate: e.target.value })} required />
                </div>
                <div className="field">
                  <label className="field-label">Lead Time (Days)</label>
                  <input type="number" min="1" className="input tabular" value={bidForm.lead_days} onChange={(e) => setBidForm({ ...bidForm, lead_days: e.target.value })} required />
                </div>
              </div>
              <div className="field">
                <label className="field-label">Bid Remarks</label>
                <input className="input" value={bidForm.note} onChange={(e) => setBidForm({ ...bidForm, note: e.target.value })} placeholder="Ex-mill, bag type, moisture guarantee..." />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setBidModal(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Submit Bid</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
