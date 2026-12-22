import cookieParser from 'cookie-parser'
import crypto from 'node:crypto'
import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  clearSession,
  createSession,
  getSessionUser,
  makeInitials,
  requireAuth,
  sanitizeUser,
} from './auth.js'
import {
  clearAllOperationalData,
  db,
  getOperationalCounts,
  hashPassword,
  initDb,
  verifyPassword,
} from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
initDb()

const app = express()
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
  return row ? row.value : fallback
}

function getAllSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const out = {}
  for (const r of rows) out[r.key] = r.value
  return out
}

function nextSequentialNumber(table, column, prefix) {
  const rows = db
    .prepare(`SELECT ${column} AS val FROM ${table} WHERE ${column} LIKE ?`)
    .all(`${prefix}%`)
  let maxNum = 0
  for (const r of rows) {
    const match = String(r.val).match(/(\d+)$/)
    if (match) {
      const n = Number(match[1])
      if (n > maxNum) maxNum = n
    }
  }
  const next = maxNum > 0 ? maxNum + 1 : 1
  return `${prefix}${String(next).padStart(4, '0')}`
}

function hydratePo(poRow) {
  if (!poRow) return null
  const items = db.prepare('SELECT * FROM purchase_order_items WHERE po_id = ? ORDER BY id ASC').all(poRow.id)
  const activities = db.prepare('SELECT * FROM po_activities WHERE po_id = ? ORDER BY id DESC').all(poRow.id)
  const invoices = db.prepare('SELECT * FROM invoices WHERE po_id = ? ORDER BY id DESC').all(poRow.id)
  const shipments = db.prepare('SELECT * FROM shipments WHERE po_id = ? ORDER BY id DESC').all(poRow.id)
  return { ...poRow, items, activities, invoices, shipments }
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'nucleus-open', timestamp: new Date().toISOString() })
})

// ---------------------------------------------------------------------------
// Auth Routes (Phone + OTP, Email + Password, Demo Login)
// ---------------------------------------------------------------------------
app.get('/api/auth/me', (req, res) => {
  const user = getSessionUser(req)
  if (!user) return res.status(401).json({ error: 'Not authenticated' })
  res.json({ user })
})

app.post('/api/auth/otp/request', (req, res) => {
  const phone = String(req.body?.phone || '').replace(/\D/g, '')
  if (!/^[6-9]\d{9}$/.test(phone) && !/^\d{10}$/.test(phone)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit phone number.' })
  }
  const code = String(crypto.randomInt(100000, 999999))
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()
  db.prepare('INSERT INTO otp_codes (phone, code, expires_at) VALUES (?, ?, ?)').run(
    phone,
    code,
    expiresAt,
  )
  // Self-hosted open-source demo returns the OTP inline so users can sign in
  // without configuring an external SMS gateway. Replace with Twilio/MSG91 in prod.
  res.json({
    ok: true,
    phone,
    expiresInSeconds: 600,
    demoOtp: process.env.DISABLE_DEMO_OTP === 'true' ? undefined : code,
    message: 'OTP generated (demo mode active — connect an SMS provider for live delivery).',
  })
})

app.post('/api/auth/otp/verify', (req, res) => {
  const phone = String(req.body?.phone || '').replace(/\D/g, '')
  const code = String(req.body?.otp || '').trim()
  if (!/^\d{10}$/.test(phone) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Enter the 10-digit phone number and 6-digit OTP.' })
  }
  const otpRow = db
    .prepare(`
      SELECT * FROM otp_codes
      WHERE phone = ? AND code = ? AND used = 0
      ORDER BY id DESC LIMIT 1
    `)
    .get(phone, code)
  if (!otpRow || new Date(otpRow.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: 'Invalid or expired OTP code.' })
  }
  db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRow.id)

  let user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone)
  if (!user) {
    const label = `Trader ${phone.slice(-4)}`
    const inserted = db
      .prepare('INSERT INTO users (name, phone, role, company, avatar_initials) VALUES (?, ?, ?, ?, ?)')
      .run(label, phone, 'Trade Operator', getSetting('company_name', 'Nucleus Agro Foods Pvt. Ltd.'), makeInitials(label))
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(inserted.lastInsertRowid))
  }
  createSession(user.id, res)
  res.json({ user: sanitizeUser(user) })
})

app.post('/api/auth/register', (req, res) => {
  const name = String(req.body?.name || '').trim()
  const email = String(req.body?.email || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  const company = String(req.body?.company || '').trim() || getSetting('company_name', 'Nucleus Agro Foods Pvt. Ltd.')

  if (name.length < 2) return res.status(400).json({ error: 'Please enter your full name.' })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' })
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' })

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email)
  if (existing) return res.status(409).json({ error: 'An account with this email already exists.' })

  const inserted = db
    .prepare('INSERT INTO users (name, email, password_hash, role, company, avatar_initials) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, email, hashPassword(password), 'Trade Manager', company, makeInitials(name))
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(inserted.lastInsertRowid))
  createSession(user.id, res)
  res.status(201).json({ user: sanitizeUser(user) })
})

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' })
  }
  createSession(user.id, res)
  res.json({ user: sanitizeUser(user) })
})

app.get('/api/auth/config', (_req, res) => {
  res.json({
    demoLoginEnabled: process.env.DISABLE_DEMO_LOGIN !== 'true',
    demoOtpEnabled: process.env.DISABLE_DEMO_OTP !== 'true',
  })
})

app.post('/api/auth/demo', (_req, res) => {
  if (process.env.DISABLE_DEMO_LOGIN === 'true') {
    return res.status(403).json({ error: 'Demo login is disabled in this environment.' })
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get('demo@nucleus-open.local')
    || db.prepare('SELECT * FROM users ORDER BY id ASC LIMIT 1').get()
  if (!user) return res.status(500).json({ error: 'Demo user not initialized.' })
  createSession(user.id, res)
  res.json({ user: sanitizeUser(user) })
})

app.post('/api/auth/logout', (req, res) => {
  clearSession(req, res)
  res.json({ ok: true })
})

// All routes below require authentication
app.use('/api', requireAuth)

// ---------------------------------------------------------------------------
// Purchase Orders
// ---------------------------------------------------------------------------
app.get('/api/purchase-orders/export/csv', (req, res) => {
  const status = String(req.query.status || 'all')
  const search = String(req.query.search || '').trim().toLowerCase()
  const rows = db
    .prepare(`
      SELECT po.*, p.name AS party_name, p.gstin AS party_gstin, p.city AS party_city,
        (SELECT GROUP_CONCAT(sku_name, '; ') FROM purchase_order_items WHERE po_id = po.id) AS skus
      FROM purchase_orders po
      JOIN parties p ON p.id = po.party_id
      ORDER BY po.order_date DESC, po.id DESC
    `)
    .all()
    .filter((r) => {
      if (status !== 'all' && r.status !== status) return false
      if (!search) return true
      return [r.po_number, r.party_name, r.party_city, r.skus, r.deal_type]
        .some((v) => String(v || '').toLowerCase().includes(search))
    })

  const escapeCsv = (val) => {
    const s = String(val ?? '')
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
  }
  const header = ['PO Number', 'Order Date', 'Delivery Date', 'Party', 'City', 'GSTIN', 'SKUs', 'Qty (MT)', 'Dispatched (MT)', 'Subtotal (INR)', 'GST (INR)', 'Total (INR)', 'Payment Terms', 'Deal Type', 'Status']
  const lines = [header.join(',')]
  for (const r of rows) {
    lines.push([
      r.po_number, r.order_date, r.delivery_date, r.party_name, r.party_city, r.party_gstin,
      r.skus, r.total_qty, r.dispatched_qty, r.subtotal.toFixed(2), r.tax_amount.toFixed(2),
      r.total_amount.toFixed(2), r.payment_terms, r.deal_type, r.status,
    ].map(escapeCsv).join(','))
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="nucleus-purchase-orders.csv"')
  res.send(lines.join('\n'))
})

app.get('/api/purchase-orders', (req, res) => {
  const status = String(req.query.status || 'all')
  const category = String(req.query.category || 'all')
  const dealType = String(req.query.deal_type || 'all')
  const search = String(req.query.search || '').trim().toLowerCase()
  const sort = String(req.query.sort || 'date_desc')

  const allRows = db
    .prepare(`
      SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state,
             p.gstin AS party_gstin, p.phone AS party_phone, p.contact_person AS party_contact
      FROM purchase_orders po
      JOIN parties p ON p.id = po.party_id
      ORDER BY po.order_date DESC, po.id DESC
    `)
    .all()

  const itemStmt = db.prepare('SELECT id, sku_id, sku_name, category, qty, unit, unit_rate, gst_rate, line_total FROM purchase_order_items WHERE po_id = ?')
  const enriched = allRows.map((po) => {
    const items = itemStmt.all(po.id)
    const categories = [...new Set(items.map((i) => i.category))]
    return { ...po, items, categories, primary_sku: items[0]?.sku_name || '—', item_count: items.length }
  })

  // Status counts across all POs
  const counts = { all: enriched.length, draft: 0, pending_approval: 0, approved: 0, confirmed: 0, in_transit: 0, delivered: 0, cancelled: 0 }
  let totalValue = 0
  let openOrders = 0
  let pendingApprovalCount = 0
  let deliveredQty = 0
  for (const po of enriched) {
    counts[po.status] = (counts[po.status] || 0) + 1
    if (po.status !== 'cancelled') totalValue += po.total_amount
    if (['approved', 'confirmed', 'in_transit'].includes(po.status)) openOrders += 1
    if (po.status === 'pending_approval') pendingApprovalCount += 1
    if (po.status === 'delivered') deliveredQty += po.total_qty
  }

  let filtered = enriched.filter((po) => {
    if (status !== 'all' && po.status !== status) return false
    if (category !== 'all' && !po.categories.includes(category)) return false
    if (dealType !== 'all' && po.deal_type !== dealType) return false
    if (!search) return true
    return [
      po.po_number,
      po.customer_po_number,
      po.party_name,
      po.owner_name,
      po.party_city,
      po.party_gstin,
      po.delivery_location,
      ...po.items.map((i) => i.sku_name),
    ].some((v) => String(v || '').toLowerCase().includes(search))
  })

  filtered.sort((a, b) => {
    switch (sort) {
      case 'date_asc': return a.order_date.localeCompare(b.order_date) || a.id - b.id
      case 'amount_desc': return b.total_amount - a.total_amount
      case 'amount_asc': return a.total_amount - b.total_amount
      case 'delivery_asc': return a.delivery_date.localeCompare(b.delivery_date)
      default: return b.order_date.localeCompare(a.order_date) || b.id - a.id
    }
  })

  res.json({
    data: filtered,
    counts,
    summary: {
      totalValue,
      openOrders,
      pendingApprovalCount,
      deliveredQty,
      avgOrderValue: enriched.length ? totalValue / Math.max(1, enriched.length - counts.cancelled) : 0,
    },
    categories: [...new Set(enriched.flatMap((p) => p.categories))].sort(),
  })
})

app.get('/api/purchase-orders/:id', (req, res) => {
  const po = db
    .prepare(`
      SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state,
             p.gstin AS party_gstin, p.phone AS party_phone, p.email AS party_email,
             p.address AS party_address, p.contact_person AS party_contact
      FROM purchase_orders po
      JOIN parties p ON p.id = po.party_id
      WHERE po.id = ?
    `)
    .get(Number(req.params.id))
  if (!po) return res.status(404).json({ error: 'Purchase order not found' })
  res.json(hydratePo(po))
})

function computeLineItems(rawItems) {
  let subtotal = 0
  let taxAmount = 0
  let totalQty = 0
  const items = []
  for (const item of rawItems) {
    const qty = Number(item.qty)
    const unitRate = Number(item.unit_rate)
    const gstRate = Number(item.gst_rate ?? 5)
    if (!item.sku_name || !(qty > 0) || !(unitRate > 0)) continue
    const taxable = qty * unitRate
    const tax = taxable * (gstRate / 100)
    subtotal += taxable
    taxAmount += tax
    totalQty += qty
    items.push({
      sku_id: item.sku_id ? Number(item.sku_id) : null,
      sku_name: String(item.sku_name).trim(),
      category: String(item.category || 'Grains & Rice').trim(),
      hsn_code: String(item.hsn_code || '').trim(),
      spec: String(item.spec || '').trim(),
      qty,
      unit: String(item.unit || 'MT').trim(),
      unit_rate: unitRate,
      gst_rate: gstRate,
      taxable_amount: taxable,
      tax_amount: tax,
      line_total: taxable + tax,
    })
  }
  return { items, subtotal, taxAmount, totalAmount: subtotal + taxAmount, totalQty }
}

app.post('/api/purchase-orders', (req, res) => {
  const {
    party_id, customer_po_number, owner_name, order_date, expiry_date, delivery_date,
    payment_terms, deal_type, delivery_type, bill_to, ship_to, delivery_location, notes, status,
  } = req.body || {}
  const party = db.prepare('SELECT * FROM parties WHERE id = ?').get(Number(party_id))
  if (!party) return res.status(400).json({ error: 'Please select a valid party.' })

  const computed = computeLineItems(Array.isArray(req.body?.items) ? req.body.items : [])
  if (computed.items.length === 0) {
    return res.status(400).json({ error: 'Add at least one valid line item with quantity and rate.' })
  }

  const allowedInitial = ['draft', 'pending_approval', 'approved', 'confirmed']
  const threshold = Number(getSetting('auto_approve_threshold', '500000'))
  let targetStatus = allowedInitial.includes(status) ? status : 'approved'
  if (['approved', 'confirmed'].includes(targetStatus) && getSetting('require_approval_above_threshold') === 'true' && computed.totalAmount > threshold) {
    targetStatus = 'pending_approval'
  }

  const prefix = getSetting('po_prefix', 'PO-2026-')
  const poNumber = nextSequentialNumber('purchase_orders', 'po_number', prefix)
  const today = new Date().toISOString().slice(0, 10)
  const addrFallback = `${party.address || party.city}, ${party.state}`

  const info = db
    .prepare(`
      INSERT INTO purchase_orders (
        po_number, customer_po_number, party_id, owner_name, order_date, expiry_date, delivery_date,
        status, deal_type, delivery_type, payment_terms, bill_to, ship_to, delivery_location,
        subtotal, tax_amount, total_amount, total_qty, dispatched_qty, files_count, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
    `)
    .run(
      poNumber,
      String(customer_po_number || '').trim() || null,
      party.id,
      String(owner_name || req.user.name).trim(),
      order_date || today,
      expiry_date || null,
      delivery_date || today,
      targetStatus,
      ['Direct', 'Reverse Auction', 'Contract'].includes(deal_type) ? deal_type : 'Direct',
      String(delivery_type || 'FOR').trim(),
      payment_terms || party.payment_terms || getSetting('default_payment_terms', 'Net 15'),
      String(bill_to || addrFallback).trim(),
      String(ship_to || delivery_location || addrFallback).trim(),
      String(delivery_location || ship_to || addrFallback).trim(),
      computed.subtotal,
      computed.taxAmount,
      computed.totalAmount,
      computed.totalQty,
      String(notes || '').trim(),
      req.user.id,
    )
  const poId = Number(info.lastInsertRowid)
  const insertItem = db.prepare(`
    INSERT INTO purchase_order_items (
      po_id, sku_id, sku_name, category, hsn_code, spec, qty, unit,
      unit_rate, gst_rate, taxable_amount, tax_amount, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  for (const it of computed.items) {
    insertItem.run(poId, it.sku_id, it.sku_name, it.category, it.hsn_code, it.spec, it.qty, it.unit, it.unit_rate, it.gst_rate, it.taxable_amount, it.tax_amount, it.line_total)
  }
  db.prepare('INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)').run(
    poId,
    req.user.name,
    'created',
    `Created ${poNumber} for ${party.name} totaling ₹${computed.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}.`,
  )

  const created = db
    .prepare(`SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state, p.gstin AS party_gstin FROM purchase_orders po JOIN parties p ON p.id = po.party_id WHERE po.id = ?`)
    .get(poId)
  res.status(201).json(hydratePo(created))
})

app.put('/api/purchase-orders/:id', (req, res) => {
  const poId = Number(req.params.id)
  const existing = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId)
  if (!existing) return res.status(404).json({ error: 'Purchase order not found' })

  const partyId = Number(req.body?.party_id || existing.party_id)
  const party = db.prepare('SELECT * FROM parties WHERE id = ?').get(partyId)
  if (!party) return res.status(400).json({ error: 'Invalid party selected.' })

  const computed = computeLineItems(Array.isArray(req.body?.items) ? req.body.items : [])
  if (computed.items.length === 0) {
    return res.status(400).json({ error: 'At least one valid line item is required.' })
  }

  db.prepare(`
    UPDATE purchase_orders
    SET party_id = ?, customer_po_number = ?, order_date = ?, expiry_date = ?, delivery_date = ?,
        deal_type = ?, delivery_type = ?, payment_terms = ?, bill_to = ?, ship_to = ?,
        delivery_location = ?, subtotal = ?, tax_amount = ?, total_amount = ?, total_qty = ?,
        notes = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    partyId,
    String(req.body.customer_po_number ?? existing.customer_po_number ?? '').trim() || null,
    req.body.order_date || existing.order_date,
    req.body.expiry_date ?? existing.expiry_date ?? null,
    req.body.delivery_date || existing.delivery_date,
    req.body.deal_type || existing.deal_type,
    req.body.delivery_type || existing.delivery_type || 'FOR',
    req.body.payment_terms || existing.payment_terms,
    req.body.bill_to || existing.bill_to,
    req.body.ship_to || existing.ship_to,
    req.body.delivery_location || req.body.ship_to || existing.delivery_location,
    computed.subtotal,
    computed.taxAmount,
    computed.totalAmount,
    computed.totalQty,
    String(req.body.notes ?? existing.notes ?? '').trim(),
    poId,
  )

  db.prepare('DELETE FROM purchase_order_items WHERE po_id = ?').run(poId)
  const insertItem = db.prepare(`
    INSERT INTO purchase_order_items (
      po_id, sku_id, sku_name, category, hsn_code, spec, qty, unit,
      unit_rate, gst_rate, taxable_amount, tax_amount, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  for (const it of computed.items) {
    insertItem.run(poId, it.sku_id, it.sku_name, it.category, it.hsn_code, it.spec, it.qty, it.unit, it.unit_rate, it.gst_rate, it.taxable_amount, it.tax_amount, it.line_total)
  }

  db.prepare('INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)').run(
    poId,
    req.user.name,
    'updated',
    `Updated PO details and line items. New total: ₹${computed.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}.`,
  )

  const updated = db
    .prepare(`SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state, p.gstin AS party_gstin FROM purchase_orders po JOIN parties p ON p.id = po.party_id WHERE po.id = ?`)
    .get(poId)
  res.json(hydratePo(updated))
})

app.patch('/api/purchase-orders/:id/status', (req, res) => {
  const poId = Number(req.params.id)
  const nextStatus = String(req.body?.status || '')
  const validStatuses = ['draft', 'pending_approval', 'approved', 'confirmed', 'in_transit', 'delivered', 'cancelled']
  if (!validStatuses.includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid status value.' })
  }
  const existing = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId)
  if (!existing) return res.status(404).json({ error: 'Purchase order not found' })

  const dispatchedQty = nextStatus === 'delivered' ? existing.total_qty : existing.dispatched_qty
  db.prepare("UPDATE purchase_orders SET status = ?, dispatched_qty = ?, updated_at = datetime('now') WHERE id = ?").run(
    nextStatus,
    dispatchedQty,
    poId,
  )
  db.prepare('INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)').run(
    poId,
    req.user.name,
    'status_changed',
    `Status updated from ${existing.status.replace('_', ' ')} to ${nextStatus.replace('_', ' ')}.`,
  )

  const updated = db
    .prepare(`SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state, p.gstin AS party_gstin FROM purchase_orders po JOIN parties p ON p.id = po.party_id WHERE po.id = ?`)
    .get(poId)
  res.json(hydratePo(updated))
})

app.delete('/api/purchase-orders/:id', (req, res) => {
  const poId = Number(req.params.id)
  const result = db.prepare('DELETE FROM purchase_orders WHERE id = ?').run(poId)
  if (result.changes === 0) return res.status(404).json({ error: 'Purchase order not found' })
  res.json({ ok: true })
})

app.post('/api/purchase-orders/:id/notes', (req, res) => {
  const poId = Number(req.params.id)
  const detail = String(req.body?.note || '').trim()
  if (!detail) return res.status(400).json({ error: 'Note cannot be empty.' })
  const existing = db.prepare('SELECT id FROM purchase_orders WHERE id = ?').get(poId)
  if (!existing) return res.status(404).json({ error: 'Purchase order not found' })
  const info = db
    .prepare('INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)')
    .run(poId, req.user.name, 'note', detail)
  const row = db.prepare('SELECT * FROM po_activities WHERE id = ?').get(Number(info.lastInsertRowid))
  res.status(201).json(row)
})

app.post('/api/purchase-orders/:id/invoice', (req, res) => {
  const poId = Number(req.params.id)
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId)
  if (!po) return res.status(404).json({ error: 'Purchase order not found' })

  const prefix = getSetting('invoice_prefix', 'INV-2026-')
  const invNumber = nextSequentialNumber('invoices', 'invoice_number', prefix)
  const issueDate = new Date().toISOString().slice(0, 10)
  const dueDate = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  const info = db
    .prepare(`
      INSERT INTO invoices (invoice_number, po_id, party_id, issue_date, due_date, subtotal, tax_amount, total_amount, paid_amount, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'unpaid')
    `)
    .run(invNumber, po.id, po.party_id, issueDate, dueDate, po.subtotal, po.tax_amount, po.total_amount)
  db.prepare('INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)').run(
    po.id,
    req.user.name,
    'invoice_created',
    `Generated tax invoice ${invNumber} for ₹${Math.round(po.total_amount).toLocaleString('en-IN')}.`,
  )
  res.status(201).json(db.prepare('SELECT * FROM invoices WHERE id = ?').get(Number(info.lastInsertRowid)))
})

app.post('/api/purchase-orders/:id/shipments', (req, res) => {
  const poId = Number(req.params.id)
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId)
  if (!po) return res.status(404).json({ error: 'Purchase order not found' })

  const qty = Number(req.body?.qty_dispatched)
  const vehicleNumber = String(req.body?.vehicle_number || '').trim().toUpperCase()
  if (!vehicleNumber || !(qty > 0)) {
    return res.status(400).json({ error: 'Vehicle number and dispatch quantity (> 0) are required.' })
  }

  const challanNo = nextSequentialNumber('shipments', 'challan_number', 'CHN-2026-')
  const today = new Date().toISOString().slice(0, 10)
  const eta = req.body?.eta_date || new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  const info = db
    .prepare(`
      INSERT INTO shipments (challan_number, po_id, vehicle_number, transporter, driver_name, driver_phone, qty_dispatched, unit, dispatch_date, eta_date, origin, destination, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'MT', ?, ?, ?, ?, 'in_transit')
    `)
    .run(
      challanNo,
      po.id,
      vehicleNumber,
      String(req.body?.transporter || 'Nucleus Partner Fleet').trim(),
      String(req.body?.driver_name || '').trim(),
      String(req.body?.driver_phone || '').trim(),
      qty,
      today,
      eta,
      String(req.body?.origin || 'Central Warehouse').trim(),
      po.delivery_location,
    )

  const newDispatched = Math.min(po.total_qty, po.dispatched_qty + qty)
  const newStatus = newDispatched >= po.total_qty ? 'delivered' : 'in_transit'
  db.prepare("UPDATE purchase_orders SET dispatched_qty = ?, status = ?, updated_at = datetime('now') WHERE id = ?").run(
    newDispatched,
    po.status === 'cancelled' ? 'cancelled' : newStatus,
    po.id,
  )
  db.prepare('INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)').run(
    po.id,
    req.user.name,
    'dispatched',
    `Dispatched ${qty} MT via ${vehicleNumber} (Challan ${challanNo}).`,
  )
  res.status(201).json(db.prepare('SELECT * FROM shipments WHERE id = ?').get(Number(info.lastInsertRowid)))
})

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------
app.get('/api/invoices', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT i.*, p.name AS party_name, p.gstin AS party_gstin, po.po_number
      FROM invoices i
      JOIN parties p ON p.id = i.party_id
      LEFT JOIN purchase_orders po ON po.id = i.po_id
      ORDER BY i.issue_date DESC, i.id DESC
    `)
    .all()
  res.json(rows)
})

app.patch('/api/invoices/:id/status', (req, res) => {
  const invId = Number(req.params.id)
  const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invId)
  if (!inv) return res.status(404).json({ error: 'Invoice not found' })
  const status = String(req.body?.status || '')
  if (!['unpaid', 'partial', 'paid', 'overdue'].includes(status)) {
    return res.status(400).json({ error: 'Invalid invoice status.' })
  }
  const paidAmount = status === 'paid'
    ? inv.total_amount
    : status === 'partial'
      ? Number(req.body?.paid_amount ?? Math.round(inv.total_amount * 0.5))
      : status === 'unpaid'
        ? 0
        : inv.paid_amount
  db.prepare('UPDATE invoices SET status = ?, paid_amount = ? WHERE id = ?').run(status, paidAmount, invId)
  res.json(db.prepare('SELECT * FROM invoices WHERE id = ?').get(invId))
})

// ---------------------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------------------
app.get('/api/shipments', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT s.*, po.po_number, p.name AS party_name
      FROM shipments s
      JOIN purchase_orders po ON po.id = s.po_id
      JOIN parties p ON p.id = po.party_id
      ORDER BY s.dispatch_date DESC, s.id DESC
    `)
    .all()
  res.json(rows)
})

app.patch('/api/shipments/:id/status', (req, res) => {
  const id = Number(req.params.id)
  const status = String(req.body?.status || '')
  if (!['loading', 'in_transit', 'delivered'].includes(status)) {
    return res.status(400).json({ error: 'Invalid shipment status.' })
  }
  const result = db.prepare('UPDATE shipments SET status = ? WHERE id = ?').run(status, id)
  if (result.changes === 0) return res.status(404).json({ error: 'Shipment not found' })
  res.json(db.prepare('SELECT * FROM shipments WHERE id = ?').get(id))
})

// ---------------------------------------------------------------------------
// Reverse Auctions
// ---------------------------------------------------------------------------
app.get('/api/auctions', (_req, res) => {
  const auctions = db
    .prepare(`
      SELECT a.*, po.po_number AS awarded_po_number
      FROM auctions a
      LEFT JOIN purchase_orders po ON po.id = a.awarded_po_id
      ORDER BY CASE a.status WHEN 'live' THEN 0 ELSE 1 END, a.id DESC
    `)
    .all()
  const bidStmt = db.prepare(`
    SELECT b.*, p.name AS party_name, p.city AS party_city
    FROM auction_bids b
    JOIN parties p ON p.id = b.party_id
    WHERE b.auction_id = ?
    ORDER BY b.bid_rate ASC
  `)
  res.json(auctions.map((a) => ({ ...a, bids: bidStmt.all(a.id) })))
})

app.post('/api/auctions', (req, res) => {
  const { sku_id, commodity_name, category, qty, ceiling_rate, delivery_location, closes_at } = req.body || {}
  if (!commodity_name || !(Number(qty) > 0) || !(Number(ceiling_rate) > 0)) {
    return res.status(400).json({ error: 'Commodity, quantity, and ceiling rate are required.' })
  }
  const rfqNo = nextSequentialNumber('auctions', 'rfq_number', 'RFQ-2026-')
  const info = db
    .prepare(`
      INSERT INTO auctions (rfq_number, sku_id, commodity_name, category, qty, unit, ceiling_rate, delivery_location, closes_at, status)
      VALUES (?, ?, ?, ?, ?, 'MT', ?, ?, ?, 'live')
    `)
    .run(
      rfqNo,
      sku_id ? Number(sku_id) : null,
      String(commodity_name).trim(),
      String(category || 'Grains & Rice').trim(),
      Number(qty),
      Number(ceiling_rate),
      String(delivery_location || 'Indore Central Silo').trim(),
      closes_at || new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' '),
    )
  res.status(201).json({ ...db.prepare('SELECT * FROM auctions WHERE id = ?').get(Number(info.lastInsertRowid)), bids: [] })
})

app.post('/api/auctions/:id/bids', (req, res) => {
  const auctionId = Number(req.params.id)
  const auction = db.prepare('SELECT * FROM auctions WHERE id = ?').get(auctionId)
  if (!auction || auction.status !== 'live') {
    return res.status(400).json({ error: 'Auction is not accepting bids.' })
  }
  const partyId = Number(req.body?.party_id)
  const bidRate = Number(req.body?.bid_rate)
  if (!partyId || !(bidRate > 0)) {
    return res.status(400).json({ error: 'Select a bidder and enter a valid rate.' })
  }
  const info = db
    .prepare('INSERT INTO auction_bids (auction_id, party_id, bid_rate, lead_days, note) VALUES (?, ?, ?, ?, ?)')
    .run(auctionId, partyId, bidRate, Number(req.body?.lead_days || 5), String(req.body?.note || '').trim())
  res.status(201).json(db.prepare('SELECT * FROM auction_bids WHERE id = ?').get(Number(info.lastInsertRowid)))
})

app.post('/api/auctions/:id/award', (req, res) => {
  const auctionId = Number(req.params.id)
  const bidId = Number(req.body?.bid_id)
  const auction = db.prepare('SELECT * FROM auctions WHERE id = ?').get(auctionId)
  const bid = db.prepare('SELECT * FROM auction_bids WHERE id = ? AND auction_id = ?').get(bidId, auctionId)
  if (!auction || !bid) return res.status(404).json({ error: 'Auction or bid not found.' })
  if (auction.status === 'awarded') return res.status(400).json({ error: 'Auction already awarded.' })

  const sku = auction.sku_id ? db.prepare('SELECT * FROM skus WHERE id = ?').get(auction.sku_id) : null
  const gstRate = sku ? sku.gst_rate : Number(getSetting('default_gst_rate', '5'))
  const taxable = auction.qty * bid.bid_rate
  const tax = taxable * (gstRate / 100)
  const total = taxable + tax

  const prefix = getSetting('po_prefix', 'PO-2026-')
  const poNumber = nextSequentialNumber('purchase_orders', 'po_number', prefix)
  const today = new Date().toISOString().slice(0, 10)
  const deliveryDate = new Date(Date.now() + bid.lead_days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  const poInfo = db
    .prepare(`
      INSERT INTO purchase_orders (
        po_number, party_id, order_date, delivery_date, status, deal_type,
        payment_terms, delivery_location, subtotal, tax_amount, total_amount,
        total_qty, dispatched_qty, notes, created_by
      ) VALUES (?, ?, ?, ?, 'confirmed', 'Reverse Auction', 'Net 15', ?, ?, ?, ?, ?, 0, ?, ?)
    `)
    .run(poNumber, bid.party_id, today, deliveryDate, auction.delivery_location, taxable, tax, total, auction.qty, `Auto-created from winning bid on ${auction.rfq_number}. ${bid.note || ''}`.trim(), req.user.id)
  const poId = Number(poInfo.lastInsertRowid)

  db.prepare(`
    INSERT INTO purchase_order_items (
      po_id, sku_id, sku_name, category, hsn_code, spec, qty, unit,
      unit_rate, gst_rate, taxable_amount, tax_amount, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(poId, sku?.id || null, auction.commodity_name, auction.category, sku?.hsn_code || '', sku?.grade || '', auction.qty, auction.unit, bid.bid_rate, gstRate, taxable, tax, total)

  db.prepare('INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)').run(
    poId,
    req.user.name,
    'created',
    `Awarded ${auction.rfq_number} at ₹${bid.bid_rate.toLocaleString('en-IN')}/${auction.unit} and generated ${poNumber}.`,
  )
  db.prepare('UPDATE auction_bids SET is_awarded = 1 WHERE id = ?').run(bid.id)
  db.prepare("UPDATE auctions SET status = 'awarded', awarded_po_id = ? WHERE id = ?").run(poId, auction.id)

  res.json({ ok: true, po_id: poId, po_number: poNumber })
})

// ---------------------------------------------------------------------------
// Catalog SKUs
// ---------------------------------------------------------------------------
app.get('/api/skus', (_req, res) => {
  res.json(db.prepare('SELECT * FROM skus ORDER BY category ASC, name ASC').all())
})

app.post('/api/skus', (req, res) => {
  const { code, name, category, hsn_code, grade, unit, unit_rate, gst_rate, stock_qty, reorder_level, warehouse } = req.body || {}
  if (!code || !name || !(Number(unit_rate) > 0)) {
    return res.status(400).json({ error: 'SKU code, name, and unit rate are required.' })
  }
  try {
    const info = db
      .prepare(`
        INSERT INTO skus (code, name, category, hsn_code, grade, unit, unit_rate, gst_rate, stock_qty, reorder_level, warehouse)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        String(code).trim().toUpperCase(),
        String(name).trim(),
        String(category || 'Grains & Rice').trim(),
        String(hsn_code || '10019910').trim(),
        String(grade || '').trim(),
        String(unit || 'MT').trim(),
        Number(unit_rate),
        Number(gst_rate ?? 5),
        Number(stock_qty ?? 0),
        Number(reorder_level ?? 20),
        String(warehouse || 'Indore Central Silo').trim(),
      )
    res.status(201).json(db.prepare('SELECT * FROM skus WHERE id = ?').get(Number(info.lastInsertRowid)))
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'SKU code already exists.' })
    }
    throw err
  }
})

app.patch('/api/skus/:id/stock', (req, res) => {
  const id = Number(req.params.id)
  const stockQty = Number(req.body?.stock_qty)
  if (Number.isNaN(stockQty) || stockQty < 0) return res.status(400).json({ error: 'Invalid stock quantity.' })
  const result = db.prepare("UPDATE skus SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?").run(stockQty, id)
  if (result.changes === 0) return res.status(404).json({ error: 'SKU not found' })
  res.json(db.prepare('SELECT * FROM skus WHERE id = ?').get(id))
})

// ---------------------------------------------------------------------------
// Parties (Buyers & Suppliers)
// ---------------------------------------------------------------------------
app.get('/api/parties', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT p.*,
        (SELECT COUNT(*) FROM purchase_orders po WHERE po.party_id = p.id) AS po_count,
        (SELECT COALESCE(SUM(total_amount), 0) FROM purchase_orders po WHERE po.party_id = p.id AND po.status != 'cancelled') AS lifetime_volume
      FROM parties p
      ORDER BY p.name ASC
    `)
    .all()
  res.json(rows)
})

app.post('/api/parties', (req, res) => {
  const { name, type, gstin, contact_person, phone, email, city, state, address, credit_limit, payment_terms } = req.body || {}
  if (!name || !city || !state) {
    return res.status(400).json({ error: 'Party name, city, and state are required.' })
  }
  const info = db
    .prepare(`
      INSERT INTO parties (name, type, gstin, contact_person, phone, email, city, state, address, credit_limit, outstanding_balance, payment_terms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `)
    .run(
      String(name).trim(),
      ['buyer', 'supplier', 'both'].includes(type) ? type : 'buyer',
      String(gstin || '').trim().toUpperCase(),
      String(contact_person || '').trim(),
      String(phone || '').trim(),
      String(email || '').trim(),
      String(city).trim(),
      String(state).trim(),
      String(address || '').trim(),
      Number(credit_limit || 2500000),
      String(payment_terms || 'Net 15').trim(),
    )
  res.status(201).json(db.prepare('SELECT * FROM parties WHERE id = ?').get(Number(info.lastInsertRowid)))
})

// ---------------------------------------------------------------------------
// Insights / Analytics
// ---------------------------------------------------------------------------
app.get('/api/insights', (_req, res) => {
  const byStatus = db
    .prepare('SELECT status, COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS value FROM purchase_orders GROUP BY status')
    .all()
  const byCategory = db
    .prepare('SELECT category, SUM(qty) AS total_qty, SUM(line_total) AS value FROM purchase_order_items GROUP BY category ORDER BY value DESC')
    .all()
  const topParties = db
    .prepare(`
      SELECT p.name, p.city, COUNT(po.id) AS orders, SUM(po.total_amount) AS value
      FROM purchase_orders po
      JOIN parties p ON p.id = po.party_id
      WHERE po.status != 'cancelled'
      GROUP BY p.id
      ORDER BY value DESC
      LIMIT 6
    `)
    .all()
  const receivables = db
    .prepare('SELECT COALESCE(SUM(total_amount - paid_amount), 0) AS pending, COALESCE(SUM(paid_amount), 0) AS collected FROM invoices')
    .get()
  const auctionStats = db
    .prepare(`
      SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'live' THEN 1 ELSE 0 END) AS live
      FROM auctions
    `)
    .get()
  const totals = db
    .prepare("SELECT COUNT(*) AS po_count, COALESCE(SUM(total_amount), 0) AS gmv, COALESCE(SUM(total_qty), 0) AS total_mt FROM purchase_orders WHERE status != 'cancelled'")
    .get()
  res.json({ byStatus, byCategory, topParties, receivables, auctionStats, totals })
})

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------
app.get('/api/conversations', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT c.*, po.po_number
      FROM conversations c
      LEFT JOIN purchase_orders po ON po.id = c.po_id
      ORDER BY c.id ASC
    `)
    .all()
  res.json(rows)
})

app.post('/api/conversations', (req, res) => {
  const { po_id, party_name, message } = req.body || {}
  if (!String(message || '').trim()) return res.status(400).json({ error: 'Message cannot be empty.' })
  const po = po_id ? db.prepare('SELECT id, party_id FROM purchase_orders WHERE id = ?').get(Number(po_id)) : null
  const party = po ? db.prepare('SELECT name FROM parties WHERE id = ?').get(po.party_id) : null
  const resolvedParty = String(party_name || party?.name || 'General Trade Desk').trim()
  const info = db
    .prepare('INSERT INTO conversations (po_id, party_name, sender_name, sender_role, message) VALUES (?, ?, ?, ?, ?)')
    .run(po?.id || null, resolvedParty, req.user.name, 'internal', String(message).trim())
  const row = db
    .prepare('SELECT c.*, po.po_number FROM conversations c LEFT JOIN purchase_orders po ON po.id = c.po_id WHERE c.id = ?')
    .get(Number(info.lastInsertRowid))
  res.status(201).json(row)
})

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
app.get('/api/settings', (_req, res) => {
  res.json(getAllSettings())
})

app.put('/api/settings', (req, res) => {
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
  const allowedKeys = [
    'company_name',
    'company_gstin',
    'company_address',
    'po_prefix',
    'invoice_prefix',
    'default_payment_terms',
    'default_gst_rate',
    'auto_approve_threshold',
    'require_approval_above_threshold',
    'allow_partial_dispatch',
    'currency',
  ]
  for (const key of allowedKeys) {
    if (req.body && key in req.body) {
      upsert.run(key, String(req.body[key]))
    }
  }
  res.json(getAllSettings())
})

// ---------------------------------------------------------------------------
// Purchase Bills (Purchases -> Purchase Bills)
// ---------------------------------------------------------------------------
app.get('/api/purchase-bills', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT b.*, p.name AS vendor_name, p.gstin AS vendor_gstin, p.state AS vendor_state
      FROM purchase_bills b
      JOIN parties p ON p.id = b.party_id
      ORDER BY b.bill_date DESC, b.id DESC
    `)
    .all()
  const totalBilled = rows.reduce((s, r) => s + r.total_amount, 0)
  const totalPaid = rows.reduce((s, r) => s + r.paid_amount, 0)
  res.json({
    data: rows,
    summary: {
      billsCount: rows.length,
      billedAmount: totalBilled,
      paidAmount: totalPaid,
      outstandingAmount: Math.max(0, totalBilled - totalPaid),
    },
  })
})

app.post('/api/purchase-bills', (req, res) => {
  const { bill_number, bill_date, party_id, total_amount, due_in_days } = req.body || {}
  const party = db.prepare('SELECT id FROM parties WHERE id = ?').get(Number(party_id))
  if (!party || !(Number(total_amount) > 0)) {
    return res.status(400).json({ error: 'Vendor and valid total amount are required.' })
  }
  const billNo = String(bill_number || '').trim() || nextSequentialNumber('purchase_bills', 'bill_number', 'PB/26-27/')
  const info = db
    .prepare(`
      INSERT INTO purchase_bills (bill_number, bill_date, due_in_days, party_id, status, total_amount, paid_amount, added_by)
      VALUES (?, ?, ?, ?, 'active', ?, 0, ?)
    `)
    .run(billNo, bill_date || new Date().toISOString().slice(0, 10), Number(due_in_days || 7), party.id, Number(total_amount), req.user.name)
  res.status(201).json(db.prepare('SELECT * FROM purchase_bills WHERE id = ?').get(Number(info.lastInsertRowid)))
})

app.patch('/api/purchase-bills/:id/status', (req, res) => {
  const id = Number(req.params.id)
  const bill = db.prepare('SELECT * FROM purchase_bills WHERE id = ?').get(id)
  if (!bill) return res.status(404).json({ error: 'Bill not found' })
  const status = String(req.body?.status || '')
  if (!['active', 'partially_paid', 'paid', 'overdue'].includes(status)) {
    return res.status(400).json({ error: 'Invalid bill status.' })
  }
  const paid = status === 'paid' ? bill.total_amount : status === 'partially_paid' ? bill.total_amount * 0.5 : 0
  db.prepare('UPDATE purchase_bills SET status = ?, paid_amount = ?, updated_by = ? WHERE id = ?').run(status, paid, req.user.name, id)
  res.json(db.prepare('SELECT * FROM purchase_bills WHERE id = ?').get(id))
})

app.delete('/api/purchase-bills/:id', (req, res) => {
  const result = db.prepare('DELETE FROM purchase_bills WHERE id = ?').run(Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Bill not found' })
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// Payment Requests (Accounts -> Payment Requests)
// ---------------------------------------------------------------------------
function generateRequestId() {
  const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '')
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase()
  return `PR-${stamp}-${suffix}`
}

app.get('/api/payment-requests/export/csv', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT r.*, p.name AS vendor_name, p.gstin AS vendor_gstin
      FROM payment_requests r
      JOIN parties p ON p.id = r.party_id
      ORDER BY r.id DESC
    `)
    .all()
  const esc = (v) => {
    const s = String(v ?? '')
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
  }
  const lines = ['Request ID,Requested On,Requested By,Vendor,GSTIN,Purchase Bill,Net Amount,Applied Credits,Vendor Advance,Status,Remarks']
  for (const r of rows) {
    lines.push([
      r.request_id, r.requested_on, r.requested_by, r.vendor_name, r.vendor_gstin,
      r.purchase_bill_no || '', r.net_amount.toFixed(3), (r.applied_credits || 0).toFixed(3),
      (r.vendor_advance || 0).toFixed(3), r.tab_status, r.remarks || '',
    ].map(esc).join(','))
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="payment-requests.csv"')
  res.send(lines.join('\n'))
})

app.get('/api/payment-requests', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT r.*, p.name AS vendor_name, p.gstin AS vendor_gstin
      FROM payment_requests r
      JOIN parties p ON p.id = r.party_id
      ORDER BY r.id DESC
    `)
    .all()
  const counts = {
    all: rows.length,
    pending: 0,
    sent_for_approval: 0,
    approved: 0,
    partially_approved: 0,
    rejected: 0,
    cancelled: 0,
    initiated: 0,
    processed: 0,
    on_hold: 0,
  }
  for (const r of rows) counts[r.tab_status] = (counts[r.tab_status] || 0) + 1
  res.json({
    data: rows,
    counts,
    totalPendencies: counts.pending + counts.sent_for_approval + counts.partially_approved + counts.on_hold,
  })
})

app.post('/api/payment-requests', (req, res) => {
  const { party_id, purchase_bill_no, net_amount, applied_credits, vendor_advance, remarks, tab_status } = req.body || {}
  const party = db.prepare('SELECT id, name FROM parties WHERE id = ?').get(Number(party_id))
  if (!party) return res.status(400).json({ error: 'Please select a valid vendor.' })
  if (!(Number(net_amount) > 0)) return res.status(400).json({ error: 'Net amount must be greater than 0.' })

  const valid = ['pending', 'sent_for_approval', 'approved', 'partially_approved', 'on_hold']
  const status = valid.includes(tab_status) ? tab_status : 'pending'
  const now = new Date()
  const requestedOn = now.toISOString().slice(0, 16).replace('T', ' ')
  let requestId = generateRequestId()
  while (db.prepare('SELECT 1 FROM payment_requests WHERE request_id = ?').get(requestId)) {
    requestId = generateRequestId()
  }

  const info = db
    .prepare(`
      INSERT INTO payment_requests (
        request_id, requested_on, requested_by, party_id, purchase_bill_no,
        net_amount, applied_credits, vendor_advance, remarks, tab_status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `)
    .run(
      requestId,
      requestedOn,
      req.user.name,
      party.id,
      String(purchase_bill_no || '').trim() || null,
      Number(net_amount),
      Math.max(0, Number(applied_credits || 0)),
      Math.max(0, Number(vendor_advance || 0)),
      String(remarks || '').trim() || null,
      status,
    )
  const created = db
    .prepare(`
      SELECT r.*, p.name AS vendor_name, p.gstin AS vendor_gstin
      FROM payment_requests r JOIN parties p ON p.id = r.party_id WHERE r.id = ?
    `)
    .get(Number(info.lastInsertRowid))
  res.status(201).json(created)
})

app.patch('/api/payment-requests/:id', (req, res) => {
  const id = Number(req.params.id)
  const existing = db.prepare('SELECT * FROM payment_requests WHERE id = ?').get(id)
  if (!existing) return res.status(404).json({ error: 'Payment request not found' })

  const valid = ['pending', 'sent_for_approval', 'approved', 'partially_approved', 'rejected', 'cancelled', 'initiated', 'processed', 'on_hold']
  const nextStatus = req.body?.tab_status !== undefined ? String(req.body.tab_status) : existing.tab_status
  if (!valid.includes(nextStatus)) return res.status(400).json({ error: 'Invalid status' })

  const netAmount = req.body?.net_amount !== undefined ? Number(req.body.net_amount) : existing.net_amount
  if (!(netAmount > 0)) return res.status(400).json({ error: 'Net amount must be greater than 0.' })
  const appliedCredits = req.body?.applied_credits !== undefined ? Math.max(0, Number(req.body.applied_credits)) : existing.applied_credits
  const vendorAdvance = req.body?.vendor_advance !== undefined ? Math.max(0, Number(req.body.vendor_advance)) : existing.vendor_advance
  const remarks = req.body?.remarks !== undefined ? String(req.body.remarks).trim() : existing.remarks
  const purchaseBillNo = req.body?.purchase_bill_no !== undefined ? (String(req.body.purchase_bill_no).trim() || null) : existing.purchase_bill_no
  const approvedBy = ['approved', 'partially_approved', 'processed', 'rejected'].includes(nextStatus) ? req.user.name : existing.approved_by

  db.prepare(`
    UPDATE payment_requests
    SET tab_status = ?, net_amount = ?, applied_credits = ?, vendor_advance = ?,
        remarks = ?, purchase_bill_no = ?, approved_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(nextStatus, netAmount, appliedCredits, vendorAdvance, remarks, purchaseBillNo, approvedBy, id)

  const updated = db
    .prepare(`
      SELECT r.*, p.name AS vendor_name, p.gstin AS vendor_gstin
      FROM payment_requests r JOIN parties p ON p.id = r.party_id WHERE r.id = ?
    `)
    .get(id)
  res.json(updated)
})

app.delete('/api/payment-requests/:id', (req, res) => {
  const result = db.prepare('DELETE FROM payment_requests WHERE id = ?').run(Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Payment request not found' })
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// Bank Transactions (Accounts -> Transactions)
// ---------------------------------------------------------------------------
app.get('/api/transactions', (_req, res) => {
  const rows = db.prepare('SELECT * FROM bank_transactions ORDER BY txn_date DESC, id DESC').all()
  const counts = { unlinked: 0, review: 0, linked: 0, ignored: 0 }
  for (const r of rows) counts[r.link_status] = (counts[r.link_status] || 0) + 1
  res.json({ data: rows, counts })
})

app.post('/api/transactions', (req, res) => {
  const { txn_date, txn_type, amount, reference_number, description, invoices_bills } = req.body || {}
  if (!reference_number || !(Number(amount) > 0)) {
    return res.status(400).json({ error: 'Reference number and positive amount are required.' })
  }
  try {
    const info = db
      .prepare(`
        INSERT INTO bank_transactions (txn_date, txn_type, amount, reference_number, description, invoices_bills, link_status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        txn_date || new Date().toISOString().slice(0, 10),
        txn_type === 'withdrawal' ? 'withdrawal' : 'deposit',
        Number(amount),
        String(reference_number).trim(),
        String(description || '').trim() || 'Manual bank entry',
        String(invoices_bills || '').trim(),
        invoices_bills ? 'linked' : 'unlinked',
      )
    res.status(201).json(db.prepare('SELECT * FROM bank_transactions WHERE id = ?').get(Number(info.lastInsertRowid)))
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'A transaction with this reference number already exists.' })
    }
    throw err
  }
})

app.patch('/api/transactions/:id', (req, res) => {
  const id = Number(req.params.id)
  const linkStatus = String(req.body?.link_status || '')
  if (!['unlinked', 'review', 'linked', 'ignored'].includes(linkStatus)) {
    return res.status(400).json({ error: 'Invalid link status.' })
  }
  const result = db.prepare('UPDATE bank_transactions SET link_status = ? WHERE id = ?').run(linkStatus, id)
  if (result.changes === 0) return res.status(404).json({ error: 'Transaction not found' })
  res.json(db.prepare('SELECT * FROM bank_transactions WHERE id = ?').get(id))
})

app.delete('/api/transactions/:id', (req, res) => {
  const result = db.prepare('DELETE FROM bank_transactions WHERE id = ?').run(Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Transaction not found' })
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// Customer Payments (Cashflow Manager -> Customer Payments)
// ---------------------------------------------------------------------------
app.get('/api/customer-payments', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT cp.*, p.name AS customer_name, p.gstin AS customer_gstin, p.state AS customer_state
      FROM customer_payments cp
      JOIN parties p ON p.id = cp.party_id
      ORDER BY cp.payment_date DESC, cp.id DESC
    `)
    .all()
  res.json(rows)
})

app.post('/api/customer-payments', (req, res) => {
  const { party_id, payment_date, reference_number, amount, invoice_number } = req.body || {}
  const party = db.prepare('SELECT id FROM parties WHERE id = ?').get(Number(party_id))
  if (!party || !String(reference_number || '').trim() || !(Number(amount) > 0)) {
    return res.status(400).json({ error: 'Customer, reference number, and amount (> 0) are required.' })
  }
  const prefix = getSetting('payment_prefix', 'CP/26-27/')
  const paymentNumber = nextSequentialNumber('customer_payments', 'payment_number', prefix)
  const invNo = String(invoice_number || '').trim() || null
  const info = db
    .prepare(`
      INSERT INTO customer_payments (payment_date, payment_number, party_id, reference_number, amount, status, invoice_number)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      payment_date || new Date().toISOString().slice(0, 10),
      paymentNumber,
      party.id,
      String(reference_number).trim(),
      Number(amount),
      invNo ? 'reconciled' : 'not_reconciled',
      invNo,
    )
  res.status(201).json(db.prepare('SELECT * FROM customer_payments WHERE id = ?').get(Number(info.lastInsertRowid)))
})

app.patch('/api/customer-payments/:id/reconcile', (req, res) => {
  const id = Number(req.params.id)
  const payment = db.prepare('SELECT * FROM customer_payments WHERE id = ?').get(id)
  if (!payment) return res.status(404).json({ error: 'Payment not found' })
  const invoiceNumber = String(req.body?.invoice_number || '').trim()
  if (!invoiceNumber) {
    return res.status(400).json({ error: 'Please select or enter an invoice number to reconcile.' })
  }
  db.prepare("UPDATE customer_payments SET status = 'reconciled', invoice_number = ? WHERE id = ?").run(invoiceNumber, id)

  // If a matching invoice exists in SQLite, apply this payment to its paid balance
  const inv = db.prepare('SELECT * FROM invoices WHERE invoice_number = ?').get(invoiceNumber)
  if (inv) {
    const newPaid = Math.min(inv.total_amount, Number(inv.paid_amount || 0) + Number(payment.amount || 0))
    const newStatus = newPaid >= inv.total_amount - 0.01 ? 'paid' : newPaid > 0 ? 'partial' : inv.status
    db.prepare('UPDATE invoices SET paid_amount = ?, status = ? WHERE id = ?').run(newPaid, newStatus, inv.id)
  }

  res.json(db.prepare('SELECT * FROM customer_payments WHERE id = ?').get(id))
})

app.delete('/api/customer-payments/:id', (req, res) => {
  const result = db.prepare('DELETE FROM customer_payments WHERE id = ?').run(Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Payment not found' })
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// Admin Data Summary & Clean Slate Reset
// ---------------------------------------------------------------------------
app.get('/api/admin/data-summary', (_req, res) => {
  res.json({
    ...getOperationalCounts(),
    demoLoginEnabled: process.env.DISABLE_DEMO_LOGIN !== 'true',
    demoOtpEnabled: process.env.DISABLE_DEMO_OTP !== 'true',
    seedDemoData: process.env.SEED_DEMO_DATA === 'true',
  })
})

app.post('/api/admin/clean-data', (req, res) => {
  if (req.body?.confirm !== 'CLEAN_DATA') {
    return res.status(400).json({ error: 'Confirmation phrase required.' })
  }
  const summary = clearAllOperationalData()
  res.json({ ok: true, ...summary })
})

// ---------------------------------------------------------------------------
// Production static assets (Vite build in dist/)
// ---------------------------------------------------------------------------
const distDir = path.resolve(__dirname, '../dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(distDir, 'index.html'))
    }
    next()
  })
}

// Error handler
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err)
  res.status(500).json({ error: 'Internal server error' })
})

const PORT = Number(process.env.PORT || 3001)
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Nucleus Open API listening on http://localhost:${PORT}`)
})
