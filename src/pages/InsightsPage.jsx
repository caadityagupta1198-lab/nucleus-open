import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  BookOpen,
  FileText,
  Gavel,
  IndianRupee,
  Landmark,
  Package,
  Plug,
  RefreshCw,
  ShoppingCart,
  Truck,
  Upload,
  UserCheck,
  Wallet,
} from 'lucide-react'
import { api } from '../api.js'
import { useAuth } from '../context/AuthContext.jsx'
import { formatINR, statusLabel } from '../utils/format.js'

const QUICK_MODULES = [
  {
    title: 'Purchase Orders',
    desc: 'Create dual-numbered POs, track GST, approvals, invoices & dispatches.',
    to: '/sales/purchase-orders',
    icon: ShoppingCart,
  },
  {
    title: 'Shipping & Challans',
    desc: 'Monitor FTL truck dispatches, transporter details & live deliveries.',
    to: '/shipping',
    icon: Truck,
  },
  {
    title: 'Onboarding & KYC',
    desc: 'Validate GSTIN/PAN/IFSC and upload permanent vendor KYC documents.',
    to: '/users/onboarding',
    icon: UserCheck,
  },
  {
    title: 'Purchase Bills',
    desc: 'Upload vendor bill PDFs with automatic GST & TDS (194Q/194C/194J) math.',
    to: '/purchases/bills',
    icon: Upload,
  },
  {
    title: 'Payment Requests',
    desc: '10-stage AP approval queue with pendencies counter & CSV export.',
    to: '/accounts/payment-requests',
    icon: Wallet,
  },
  {
    title: 'Zoho & Bank Sync',
    desc: 'Auto-match bank CSV statements, export NEFT batches & sync Zoho Books.',
    to: '/integrations/zoho',
    icon: Plug,
  },
]

export default function InsightsPage() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [dbEngine, setDbEngine] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [insightsRes, cfgRes] = await Promise.all([
        api('/api/insights'),
        api('/api/auth/config').catch(() => null),
      ])
      setData(insightsRes)
      if (cfgRes?.databaseEngine) setDbEngine(cfgRes.databaseEngine)
    } catch (err) {
      setError(err.message || 'Unable to load dashboard metrics.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const maxStatus = Math.max(1, ...(data?.byStatus || []).map((s) => Number(s.value || 0)))
  const maxCat = Math.max(1, ...(data?.byCategory || []).map((c) => Number(c.value || 0)))
  const maxParty = Math.max(1, ...(data?.topParties || []).map((p) => Number(p.value || 0)))

  return (
    <div>
      {/* Delhivery-Style Control Tower Home Hero */}
      <section className="home-hero">
        <div>
          <span className="home-hero-badge">
            <Activity size={12} />
            Naitya Portal Control Tower
            {dbEngine ? ` · ${dbEngine === 'postgres' ? 'PostgreSQL Live' : 'SQLite Local'}` : ''}
          </span>
          <h1>Welcome back, {user?.name || 'Operator'}</h1>
          <p>
            Manage end-to-end B2B procurement, purchase orders, dispatch challans, vendor bill uploads,
            approvals, bulk bank payouts, and Zoho Books sync from one unified command center.
          </p>
        </div>

        <div className="home-hero-actions">
          <Link to="/sales/purchase-orders" className="btn btn-primary btn-sm">
            <ShoppingCart size={14} />
            <span>Purchase Orders</span>
          </Link>
          <Link to="/purchases/bills" className="btn btn-secondary btn-sm">
            <Upload size={14} />
            <span>Upload Bill</span>
          </Link>
          <Link to="/guide" className="btn btn-secondary btn-sm">
            <BookOpen size={14} />
            <span>System Guide</span>
          </Link>
        </div>
      </section>

      {error && (
        <div className="login-alert login-alert-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span>{error}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      )}

      {/* 4 Crisp Delhivery KPI Cards */}
      <section className="n-kpi-row">
        <div className="n-kpi-tile">
          <div>
            <div className="title">Total GMV</div>
            <div className="val">{loading ? '—' : formatINR(data?.totals?.gmv || 0, true)}</div>
            <div className="sub">{loading ? 'Loading...' : `${data?.totals?.po_count || 0} active purchase orders`}</div>
          </div>
          <div className="n-kpi-circle" style={{ background: '#fef2f2', color: '#ee3c26' }}>
            <IndianRupee size={17} />
          </div>
        </div>

        <div className="n-kpi-tile">
          <div>
            <div className="title">Volume Traded</div>
            <div className="val">{loading ? '—' : `${Number(data?.totals?.total_mt || 0).toLocaleString('en-IN')} MT`}</div>
            <div className="sub">Across all active SKUs</div>
          </div>
          <div className="n-kpi-circle">
            <Package size={17} />
          </div>
        </div>

        <div className="n-kpi-tile">
          <div>
            <div className="title">Receivables Open</div>
            <div className="val">{loading ? '—' : formatINR(data?.receivables?.pending || 0, true)}</div>
            <div className="sub">{loading ? 'Loading...' : `${formatINR(data?.receivables?.collected || 0, true)} collected`}</div>
          </div>
          <div className="n-kpi-circle">
            <Landmark size={17} />
          </div>
        </div>

        <div className="n-kpi-tile">
          <div>
            <div className="title">Live Auctions</div>
            <div className="val">{loading ? '—' : data?.auctionStats?.live || 0}</div>
            <div className="sub">{loading ? 'Loading...' : `${data?.auctionStats?.total || 0} total RFQs`}</div>
          </div>
          <div className="n-kpi-circle">
            <Gavel size={17} />
          </div>
        </div>
      </section>

      {/* Quick Operations Modules */}
      <section className="home-quick-grid" aria-label="Quick module shortcuts">
        {QUICK_MODULES.map((m) => {
          const Icon = m.icon
          return (
            <Link key={m.to} to={m.to} className="home-quick-card">
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div className="home-quick-icon">
                  <Icon size={17} />
                </div>
                <div>
                  <div className="home-quick-title">{m.title}</div>
                  <div className="home-quick-desc">{m.desc}</div>
                </div>
              </div>
              <ArrowRight size={15} style={{ color: '#94a3b8', flexShrink: 0, marginTop: 3 }} />
            </Link>
          )
        })}
      </section>

      {/* Live Breakdown Charts with Clean Empty States */}
      <div className="form-grid">
        <section className="n-table-card" style={{ padding: 20 }}>
          <h3 style={{ marginBottom: 14, fontSize: 14.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
            <FileText size={15} color="#ee3c26" />
            PO Value by Status
          </h3>
          {loading ? (
            <div className="n-loading-bar" style={{ padding: 20 }}>Loading status breakdown...</div>
          ) : (data?.byStatus || []).length === 0 ? (
            <div className="home-empty-chart">
              No purchase orders yet. Create your first order to see live status metrics.
            </div>
          ) : (
            <div className="chart-bar-list">
              {data.byStatus.map((s) => (
                <div key={s.status}>
                  <div className="chart-bar-head">
                    <span>{statusLabel(s.status)} ({s.count})</span>
                    <strong className="tabular">{formatINR(s.value, true)}</strong>
                  </div>
                  <div className="chart-bar-track">
                    <div
                      className="chart-bar-fill"
                      style={{ width: `${Math.round((Number(s.value || 0) / maxStatus) * 100)}%`, background: '#ee3c26' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="n-table-card" style={{ padding: 20 }}>
          <h3 style={{ marginBottom: 14, fontSize: 14.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Package size={15} color="#111827" />
            Commodity Category Mix
          </h3>
          {loading ? (
            <div className="n-loading-bar" style={{ padding: 20 }}>Loading category mix...</div>
          ) : (data?.byCategory || []).length === 0 ? (
            <div className="home-empty-chart">
              No line items recorded yet. Add SKUs and create POs to track category mix.
            </div>
          ) : (
            <div className="chart-bar-list">
              {data.byCategory.map((c) => (
                <div key={c.category}>
                  <div className="chart-bar-head">
                    <span>{c.category} ({c.total_qty} MT)</span>
                    <strong className="tabular">{formatINR(c.value, true)}</strong>
                  </div>
                  <div className="chart-bar-track">
                    <div
                      className="chart-bar-fill"
                      style={{ width: `${Math.round((Number(c.value || 0) / maxCat) * 100)}%`, background: '#111827' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="n-table-card" style={{ padding: 20, marginTop: 16 }}>
        <h3 style={{ marginBottom: 14, fontSize: 14.5, fontWeight: 700 }}>Top Counterparties by Trade Value</h3>
        {loading ? (
          <div className="n-loading-bar" style={{ padding: 20 }}>Loading counterparties...</div>
        ) : (data?.topParties || []).length === 0 ? (
          <div className="home-empty-chart">
            No active counterparty volume yet. Start by onboarding buyers/vendors under{' '}
            <Link to="/users/onboarding" style={{ color: '#ee3c26', fontWeight: 600 }}>Onboarding &amp; KYC</Link>.
          </div>
        ) : (
          <div className="chart-bar-list">
            {data.topParties.map((p) => (
              <div key={p.name}>
                <div className="chart-bar-head">
                  <span><strong>{p.name}</strong> · <span style={{ color: 'var(--text-muted)' }}>{p.city} ({p.orders} POs)</span></span>
                  <strong className="tabular">{formatINR(p.value, true)}</strong>
                </div>
                <div className="chart-bar-track">
                  <div
                    className="chart-bar-fill"
                    style={{ width: `${Math.round((Number(p.value || 0) / maxParty) * 100)}%`, background: '#ee3c26' }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
