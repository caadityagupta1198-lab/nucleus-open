import { useCallback, useEffect, useState } from 'react'
import { Search, Trash2, X } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR3 } from '../utils/format.js'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'unlinked', label: 'Unlinked' },
  { key: 'review', label: 'Review' },
  { key: 'linked', label: 'Linked' },
  { key: 'ignored', label: 'Ignored' },
]

export default function TransactionsPage() {
  const { notify } = useToast()
  const [rows, setRows] = useState([])
  const [counts, setCounts] = useState({})
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ txn_type: 'deposit', amount: '', reference_number: '', description: '', invoices_bills: '' })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api('/api/transactions')
      setRows(res.data || [])
      setCounts(res.counts || {})
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    load()
  }, [load])

  async function handleAdd(e) {
    e.preventDefault()
    try {
      await api('/api/transactions', { method: 'POST', body: { ...form, amount: Number(form.amount) } })
      setShowAdd(false)
      setForm({ txn_type: 'deposit', amount: '', reference_number: '', description: '', invoices_bills: '' })
      notify('Transaction logged')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function updateLinkStatus(id, linkStatus) {
    try {
      await api(`/api/transactions/${id}`, { method: 'PATCH', body: { link_status: linkStatus } })
      notify(`Marked as ${linkStatus}`)
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleDelete(t) {
    if (!window.confirm(`Delete transaction ${t.reference_number}?`)) return
    try {
      await api(`/api/transactions/${t.id}`, { method: 'DELETE' })
      notify('Transaction deleted', 'info')
      load()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const filtered = rows.filter((r) => {
    if (tab !== 'all' && r.link_status !== tab) return false
    if (!search) return true
    return [r.reference_number, r.description, r.invoices_bills].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase()))
  })

  return (
    <div>
      <div className="n-toolbar-row">
        <div className="n-search-box">
          <Search size={15} />
          <input placeholder="Search by Reference number, Customer name or Vendor name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="n-toolbar-controls">
          <button type="button" className="btn btn-primary" style={{ padding: '9px 18px', borderRadius: 6 }} onClick={() => setShowAdd(true)}>
            Add Transaction
          </button>
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-seg-tabs">
          {TABS.map((t) => (
            <button key={t.key} type="button" className={`n-seg-tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              {t.label} ({loading ? '·' : t.key === 'all' ? rows.length : counts[t.key] || 0})
            </button>
          ))}
        </div>
        <div className="table-scroll">
          {loading ? (
            <div className="n-loading-bar">Loading transactions...</div>
          ) : filtered.length === 0 ? (
            <div className="n-empty-card">
              <h3>{rows.length === 0 ? 'No bank transactions logged yet' : 'No transactions in this tab'}</h3>
              <p>Record deposits and withdrawals to reconcile against customer invoices and vendor bills.</p>
            </div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th className="num">Amount</th>
                  <th>Reference #</th>
                  <th>Description</th>
                  <th>Invoices/Bills</th>
                  <th className="n-sticky-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id}>
                    <td className="n-nowrap">{formatDate(t.txn_date)}</td>
                    <td className="n-nowrap"><span className={`n-pill n-pill-${t.txn_type}`}>{t.txn_type === 'deposit' ? 'Deposit' : 'Withdrawal'}</span></td>
                    <td className="num tabular n-nowrap" style={{ fontWeight: 500 }}>{formatINR3(t.amount)}</td>
                    <td className="tabular n-nowrap">{t.reference_number}</td>
                    <td>{t.description}</td>
                    <td className="n-nowrap">{t.invoices_bills || '-'}</td>
                    <td className="n-sticky-action n-nowrap">
                      <div className="n-action-icons">
                        <select
                          className="n-select"
                          style={{ minWidth: 96, padding: '4px 6px', fontSize: 11.5 }}
                          value={t.link_status}
                          onChange={(e) => updateLinkStatus(t.id, e.target.value)}
                          aria-label="Update link status"
                        >
                          <option value="unlinked">Unlinked</option>
                          <option value="review">Review</option>
                          <option value="linked">Linked</option>
                          <option value="ignored">Ignored</option>
                        </select>
                        <button type="button" className="btn btn-ghost btn-icon" title="Delete transaction" onClick={() => handleDelete(t)}>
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
          <form className="drawer" style={{ width: 480 }} onSubmit={handleAdd}>
            <div className="drawer-header">
              <h2>Add Transaction</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowAdd(false)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              <div className="field">
                <label className="field-label">Type</label>
                <select className="select" value={form.txn_type} onChange={(e) => setForm({ ...form, txn_type: e.target.value })}>
                  <option value="deposit">Deposit</option>
                  <option value="withdrawal">Withdrawal</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">Amount (INR) *</label>
                <input type="number" step="0.01" className="input tabular" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
              </div>
              <div className="field">
                <label className="field-label">Reference Number *</label>
                <input className="input" placeholder="RTGS / UTR / CMS reference" value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} required />
              </div>
              <div className="field">
                <label className="field-label">Description</label>
                <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label">Linked Invoice / Bill #</label>
                <input className="input" placeholder="Optional" value={form.invoices_bills} onChange={(e) => setForm({ ...form, invoices_bills: e.target.value })} />
              </div>
            </div>
            <div className="drawer-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="n-outline-btn" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
