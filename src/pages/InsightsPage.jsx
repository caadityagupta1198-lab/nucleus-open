import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { formatINR, statusLabel } from '../utils/format.js'

export default function InsightsPage() {
  const [data, setData] = useState(null)

  useEffect(() => {
    api('/api/insights').then(setData).catch(() => {})
  }, [])

  if (!data) {
    return <div className="empty-state">Loading trade insights...</div>
  }

  const maxStatus = Math.max(1, ...data.byStatus.map((s) => s.value))
  const maxCat = Math.max(1, ...data.byCategory.map((c) => c.value))
  const maxParty = Math.max(1, ...data.topParties.map((p) => p.value))

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Trade Insights</h1>
          <p>Real-time procurement, order volume, category mix, and receivables analytics from SQLite.</p>
        </div>
      </div>

      <section className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total GMV</span>
          <span className="kpi-value">{formatINR(data.totals.gmv, true)}</span>
          <span className="kpi-foot">{data.totals.po_count} active purchase orders</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Volume Traded</span>
          <span className="kpi-value">{Number(data.totals.total_mt || 0).toLocaleString('en-IN')} MT</span>
          <span className="kpi-foot">Across all active SKUs</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Receivables Open</span>
          <span className="kpi-value">{formatINR(data.receivables.pending, true)}</span>
          <span className="kpi-foot">{formatINR(data.receivables.collected, true)} collected</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Live Auctions</span>
          <span className="kpi-value">{data.auctionStats.live || 0}</span>
          <span className="kpi-foot">{data.auctionStats.total || 0} total RFQs</span>
        </div>
      </section>

      <div className="form-grid">
        <section className="card" style={{ padding: 20 }}>
          <h3 style={{ marginBottom: 16, fontSize: 15 }}>PO Value by Status</h3>
          <div className="chart-bar-list">
            {data.byStatus.map((s) => (
              <div key={s.status}>
                <div className="chart-bar-head">
                  <span>{statusLabel(s.status)} ({s.count})</span>
                  <strong className="tabular">{formatINR(s.value, true)}</strong>
                </div>
                <div className="chart-bar-track">
                  <div className="chart-bar-fill" style={{ width: `${Math.round((s.value / maxStatus) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card" style={{ padding: 20 }}>
          <h3 style={{ marginBottom: 16, fontSize: 15 }}>Commodity Category Mix</h3>
          <div className="chart-bar-list">
            {data.byCategory.map((c) => (
              <div key={c.category}>
                <div className="chart-bar-head">
                  <span>{c.category} ({c.total_qty} MT)</span>
                  <strong className="tabular">{formatINR(c.value, true)}</strong>
                </div>
                <div className="chart-bar-track">
                  <div className="chart-bar-fill amber" style={{ width: `${Math.round((c.value / maxCat) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card" style={{ padding: 20, marginTop: 16 }}>
        <h3 style={{ marginBottom: 16, fontSize: 15 }}>Top Counterparties by Trade Value</h3>
        <div className="chart-bar-list">
          {data.topParties.map((p) => (
            <div key={p.name}>
              <div className="chart-bar-head">
                <span><strong>{p.name}</strong> · <span style={{ color: 'var(--text-muted)' }}>{p.city} ({p.orders} POs)</span></span>
                <strong className="tabular">{formatINR(p.value, true)}</strong>
              </div>
              <div className="chart-bar-track">
                <div className="chart-bar-fill" style={{ width: `${Math.round((p.value / maxParty) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
