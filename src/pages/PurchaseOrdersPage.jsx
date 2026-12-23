import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Edit3, FileSearch, Maximize2, Plus, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import PoDetailDrawer from '../components/PoDetailDrawer.jsx'
import PoFormModal from '../components/PoFormModal.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { formatDate, formatINR3, statusLabel } from '../utils/format.js'

export default function PurchaseOrdersPage() {
  const { notify } = useToast()
  const [searchParams] = useSearchParams()

  const [rows, setRows] = useState([])
  const [counts, setCounts] = useState({})
  const [parties, setParties] = useState([])
  const [skus, setSkus] = useState([])

  const [search, setSearch] = useState(() => searchParams.get('q') || '')
  const [filterBy, setFilterBy] = useState('status')
  const [filterValue, setFilterValue] = useState('all')
  const [loading, setLoading] = useState(true)

  const [selectedPo, setSelectedPo] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingPo, setEditingPo] = useState(null)
  const [expanded, setExpanded] = useState(false)

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        status: filterBy === 'status' ? filterValue : 'all',
        deal_type: filterBy === 'deal_type' ? filterValue : 'all',
        search,
      })
      const res = await api(`/api/purchase-orders?${qs.toString()}`)
      setRows(res.data || [])
      setCounts(res.counts || {})
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [filterBy, filterValue, search, notify])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    Promise.all([api('/api/parties'), api('/api/skus')])
      .then(([p, s]) => {
        setParties(p || [])
        setSkus(s || [])
      })
      .catch(() => {})
  }, [])

  async function openPo(id) {
    try {
      const detail = await api(`/api/purchase-orders/${id}`)
      setSelectedPo(detail)
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function openEdit(id) {
    try {
      const detail = await api(`/api/purchase-orders/${id}`)
      setEditingPo(detail)
      setDrawerOpen(true)
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleExportCsv() {
    try {
      const qs = new URLSearchParams({ status: filterBy === 'status' ? filterValue : 'all', search })
      const csv = await api(`/api/purchase-orders/export/csv?${qs.toString()}`)
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'naitya-portal-purchase-orders.csv'
      a.click()
      URL.revokeObjectURL(url)
      notify('Exported Purchase Orders CSV')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <div style={expanded ? { position: 'fixed', inset: 0, zIndex: 55, background: '#f4f6f9', padding: 20, overflow: 'auto' } : undefined}>
      <div className="n-toolbar-row">
        <div className="n-search-box">
          <Search size={15} />
          <input
            id="po-search"
            type="search"
            placeholder="Search PO, PB, Invoice # or Customer"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="n-toolbar-controls">
          <select
            className="n-select"
            aria-label="Filter by field"
            value={filterBy}
            onChange={(e) => {
              setFilterBy(e.target.value)
              setFilterValue('all')
            }}
          >
            <option value="status">Filter: Status</option>
            <option value="deal_type">Filter: Deal Type</option>
          </select>

          <select
            className="n-select"
            aria-label="Select option"
            value={filterValue}
            onChange={(e) => setFilterValue(e.target.value)}
          >
            <option value="all">All options</option>
            {filterBy === 'status' ? (
              <>
                <option value="approved">Approved ({counts.approved || 0})</option>
                <option value="pending_approval">Pending ({counts.pending_approval || 0})</option>
                <option value="in_transit">In Transit ({counts.in_transit || 0})</option>
                <option value="delivered">Delivered ({counts.delivered || 0})</option>
                <option value="draft">Draft ({counts.draft || 0})</option>
                <option value="cancelled">Cancelled ({counts.cancelled || 0})</option>
              </>
            ) : (
              <>
                <option value="Direct">Direct</option>
                <option value="Reverse Auction">Reverse Auction</option>
                <option value="Contract">Contract</option>
              </>
            )}
          </select>

          <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '8.5px 10px' }} title="Export CSV" onClick={handleExportCsv}>
            <Download size={15} />
          </button>

          <button
            id="btn-new-po"
            type="button"
            className="btn btn-primary"
            style={{ padding: '9px 18px', borderRadius: 6 }}
            onClick={() => {
              setEditingPo(null)
              setDrawerOpen(true)
            }}
          >
            <Plus size={15} /> Create PO
          </button>
        </div>
      </div>

      <section className="n-table-card">
        <div className="n-table-meta-bar">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            title={expanded ? 'Exit fullscreen' : 'Expand table'}
            aria-label="Expand table"
            onClick={() => setExpanded((v) => !v)}
          >
            <Maximize2 size={15} />
          </button>

          <div className="n-pagination">
            <span>{loading ? 'Loading...' : rows.length > 0 ? `1 - ${rows.length} of ${counts.all ?? rows.length}` : '0 of 0'}</span>
            <ChevronLeft size={14} style={{ opacity: 0.4 }} />
            <ChevronRight size={14} style={{ opacity: 0.4 }} />
          </div>
        </div>

        <div className="table-scroll">
          {loading ? (
            <div className="n-loading-bar">Loading purchase orders...</div>
          ) : rows.length === 0 ? (
            <div className="n-empty-card">
              <h3>{counts.all === 0 ? 'Your workspace is clean and ready' : 'No matching Purchase Orders'}</h3>
              <p>
                {counts.all === 0
                  ? 'Start by adding your real buyers/vendors and product SKUs, then create your first Purchase Order.'
                  : 'Try clearing your search or status filter.'}
              </p>
              {counts.all === 0 && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <Link to="/catalog/parties" className="n-outline-btn">Add Customers &amp; Vendors</Link>
                  <Link to="/catalog/skus" className="n-outline-btn">Add Products &amp; SKUs</Link>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setEditingPo(null)
                      setDrawerOpen(true)
                    }}
                  >
                    <Plus size={14} /> Create PO
                  </button>
                </div>
              )}
            </div>
          ) : (
            <table className="n-table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Status</th>
                  <th>Customer</th>
                  <th className="num">Total Amount</th>
                  <th style={{ textAlign: 'center' }}>Items</th>
                  <th>Expiry</th>
                  <th style={{ textAlign: 'center' }}>Files</th>
                  <th>Type</th>
                  <th className="n-sticky-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((po) => (
                  <tr key={po.id} onClick={() => openPo(po.id)} style={{ cursor: 'pointer' }}>
                    <td className="n-nowrap">
                      {po.customer_po_number && (
                        <div style={{ marginBottom: 2 }}>
                          <span className="n-micro">Cust: </span>
                          <span style={{ fontWeight: 500 }}>{po.customer_po_number}</span>
                        </div>
                      )}
                      <div>
                        <span className="n-micro">PO: </span>
                        <span style={{ fontWeight: 700, color: '#0f172a' }}>{po.po_number}</span>
                      </div>
                    </td>

                    <td className="n-nowrap">
                      <span className={`n-pill n-pill-${po.status}`}>{statusLabel(po.status)}</span>
                    </td>

                    <td style={{ minWidth: 150 }}>
                      <div className="n-micro">{po.party_gstin || '—'}, {po.party_state}</div>
                      <div style={{ fontWeight: 600, margin: '1px 0' }}>{po.party_name}</div>
                      <div className="n-micro">Owner: {po.owner_name || 'Operations'}</div>
                    </td>

                    <td className="num n-nowrap tabular" style={{ fontWeight: 500 }}>
                      {formatINR3(po.total_amount)}
                    </td>

                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="n-underlined-count"
                        onClick={(e) => {
                          e.stopPropagation()
                          openPo(po.id)
                        }}
                      >
                        {po.item_count}
                      </button>
                    </td>

                    <td className="n-nowrap">{po.expiry_date ? formatDate(po.expiry_date) : '-'}</td>

                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="n-underlined-count"
                        onClick={(e) => {
                          e.stopPropagation()
                          openPo(po.id)
                        }}
                      >
                        {po.files_count || 0}
                      </button>
                    </td>

                    <td className="n-nowrap">{po.delivery_type || 'FOR'}</td>

                    <td className="n-sticky-action n-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="n-action-icons">
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          title="Edit PO"
                          aria-label={`Edit ${po.po_number}`}
                          onClick={() => openEdit(po.id)}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          title="Inspect PO"
                          aria-label={`Inspect ${po.po_number}`}
                          onClick={() => openPo(po.id)}
                        >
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

      {selectedPo && (
        <PoDetailDrawer
          po={selectedPo}
          onClose={() => setSelectedPo(null)}
          onEdit={(poToEdit) => {
            setEditingPo(poToEdit)
            setSelectedPo(null)
            setDrawerOpen(true)
          }}
          onChanged={(updated) => {
            setSelectedPo(updated)
            fetchOrders()
          }}
          onDeleted={() => {
            setSelectedPo(null)
            fetchOrders()
          }}
        />
      )}

      {drawerOpen && (
        <PoFormModal
          initialPo={editingPo}
          parties={parties}
          skus={skus}
          onClose={() => {
            setDrawerOpen(false)
            setEditingPo(null)
          }}
          onSaved={(saved) => {
            setDrawerOpen(false)
            setEditingPo(null)
            setSelectedPo(saved)
            fetchOrders()
          }}
        />
      )}
    </div>
  )
}
