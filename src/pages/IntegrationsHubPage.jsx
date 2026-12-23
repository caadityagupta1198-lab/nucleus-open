import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDateTime } from '../utils/format.js'

const STATUS_CLS = {
  active: 'delivered',
  connected: 'delivered',
  ready: 'approved',
  optional: 'draft',
}

export default function IntegrationsHubPage() {
  const { notify } = useToast()
  const [data, setData] = useState(null)
  const [slackMsg, setSlackMsg] = useState('Naitya Portal test alert: all systems operational.')
  const [sending, setSending] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api('/api/integrations/overview'))
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function testSlack() {
    setSending(true)
    try {
      const res = await api('/api/integrations/slack/test', { method: 'POST', body: { message: slackMsg } })
      notify(res.message, res.sent ? 'success' : 'info')
      load()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSending(false)
    }
  }

  if (!data) return <div className="n-loading-bar">Loading integrations hub...</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className="n-kpi-row">
        <div className="n-kpi-tile">
          <div><div className="title">Primary Database</div><div className="val" style={{ fontSize: 16 }}>{data.dbEngine === 'postgres' ? 'PostgreSQL' : 'SQLite'}</div><div className="sub">Neon free tier ready</div></div>
        </div>
        <div className="n-kpi-tile">
          <div><div className="title">Bank Accounts</div><div className="val">{data.stats.bankAccounts}</div><div className="sub"><Link to="/integrations/bank" className="n-underlined-count">Manage banks</Link></div></div>
        </div>
        <div className="n-kpi-tile">
          <div><div className="title">Zoho Mappings</div><div className="val">{data.stats.zohoMappings}</div><div className="sub"><Link to="/integrations/zoho" className="n-underlined-count">Open Zoho Sync</Link></div></div>
        </div>
        <div className="n-kpi-tile">
          <div><div className="title">Stored Documents</div><div className="val">{data.stats.documents}</div><div className="sub">PDF bills &amp; KYC files</div></div>
        </div>
      </section>

      {/* Free / Open-Source / Secure Vendor Stack grouped under relevant headers */}
      {data.categories.map((cat) => (
        <section key={cat.header} className="n-table-card">
          <div className="n-table-meta-bar">
            <strong style={{ fontSize: 14 }}>{cat.header}</strong>
            <span className="n-micro">{cat.items.length} tools</span>
          </div>
          <div className="table-scroll">
            <table className="n-table">
              <thead>
                <tr>
                  <th>Vendor / Tool</th>
                  <th>Purpose</th>
                  <th>Free / Secure Setup Used</th>
                  <th>Env Config (never in code)</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {cat.items.map((item) => (
                  <tr key={item.vendor}>
                    <td style={{ fontWeight: 600 }}>
                      {item.href ? <Link to={item.href} className="po-link">{item.vendor}</Link> : item.vendor}
                    </td>
                    <td>{item.requestedFor}</td>
                    <td>{item.alternative}</td>
                    <td className="n-micro tabular">{item.envVars}</td>
                    <td className="n-nowrap"><span className={`n-pill n-pill-${STATUS_CLS[item.status] || 'draft'}`}>{item.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {/* Live Slack Alert Tester */}
      <section className="n-table-card" style={{ padding: 20 }}>
        <h3 style={{ fontSize: 15, marginBottom: 4 }}>Slack Outbound Alert Tester</h3>
        <div className="cell-sub" style={{ marginBottom: 10 }}>
          Status: <strong>{data.slackConfigured ? 'Connected via SLACK_WEBHOOK_URL' : 'Set SLACK_WEBHOOK_URL in Render Environment to enable'}</strong>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input className="input" style={{ flex: 1, minWidth: 260 }} value={slackMsg} onChange={(e) => setSlackMsg(e.target.value)} />
          <button type="button" className="btn btn-primary" disabled={sending} onClick={testSlack}>
            <Send size={14} /> {sending ? 'Sending...' : 'Send Test Alert'}
          </button>
        </div>
      </section>

      {/* Audit Log */}
      <section className="n-table-card">
        <div className="n-table-meta-bar">
          <strong style={{ fontSize: 14 }}>Integration Activity Log</strong>
          <span className="n-micro">{data.logs.length} recent events</span>
        </div>
        <div className="table-scroll">
          {data.logs.length === 0 ? (
            <div className="n-empty-card" style={{ padding: 24 }}>No integration events yet.</div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Provider</th>
                  <th>Action</th>
                  <th>Summary</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {data.logs.map((l) => (
                  <tr key={l.id}>
                    <td className="n-nowrap n-micro">{formatDateTime(l.created_at)}</td>
                    <td className="n-nowrap"><span className="badge badge-brown">{l.provider}</span></td>
                    <td className="n-nowrap">{l.action}</td>
                    <td>{l.summary}</td>
                    <td className="n-nowrap">{l.created_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}
