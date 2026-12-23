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
  dbEngine,
  getOperationalCounts,
  hashPassword,
  initDb,
  isUniqueViolation,
  verifyPassword,
} from './db.js'

import { extensionsRouter } from './extensions.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
app.use(express.json({ limit: '8mb' }))
app.use(cookieParser())

async function getSetting(key, fallback = '') {
  const row = await db.get('SELECT value FROM settings WHERE key = ?', key)
  return row ? row.value : fallback
}

async function getAllSettings() {
  const rows = await db.all('SELECT key, value FROM settings')
  const out = {}
  for (const r of rows) out[r.key] = r.value
  return out
}

async function nextSequentialNumber(table, column, prefix) {
  const rows = await db.all(`SELECT ${column} AS val FROM ${table} WHERE ${column} LIKE ?`, `${prefix}%`)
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

async function hydratePo(poRow) {
  if (!poRow) return null
  const [items, activities, invoices, shipments] = await Promise.all([
    db.all('SELECT * FROM purchase_order_items WHERE po_id = ? ORDER BY id ASC', poRow.id),
    db.all('SELECT * FROM po_activities WHERE po_id = ? ORDER BY id DESC', poRow.id),
    db.all('SELECT * FROM invoices WHERE po_id = ? ORDER BY id DESC', poRow.id),
    db.all('SELECT * FROM shipments WHERE po_id = ? ORDER BY id DESC', poRow.id),
  ])
  return { ...poRow, items, activities, invoices, shipments }
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'naitya-portal', database: dbEngine, timestamp: new Date().toISOString() })
})

// ---------------------------------------------------------------------------
// Auth Routes (Phone + OTP, Email + Password, Demo Login)
// ---------------------------------------------------------------------------
app.get('/api/auth/me', async (req, res) => {
  const user = await getSessionUser(req)
  if (!user) return res.status(401).json({ error: 'Not authenticated' })
  res.json({ user })
})

app.get('/api/auth/config', (_req, res) => {
  res.json({
    demoLoginEnabled: process.env.DISABLE_DEMO_LOGIN !== 'true',
    demoOtpEnabled: process.env.DISABLE_DEMO_OTP !== 'true',
    databaseEngine: dbEngine,
  })
})

app.post('/api/auth/otp/request', async (req, res) => {
  const phone = String(req.body?.phone || '').replace(/\D/g, '')
  if (!/^[6-9]\d{9}$/.test(phone) && !/^\d{10}$/.test(phone)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit phone number.' })
  }
  const code = String(crypto.randomInt(100000, 999999))
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()
  await db.run('INSERT INTO otp_codes (phone, code, expires_at) VALUES (?, ?, ?)', phone, code, expiresAt)

  const sid = process.env.TWILIO_ACCOUNT_SID
  const authToken = process.env.TWILIO_AUTH_TOKEN
  const fromNo = process.env.TWILIO_FROM_NUMBER
  let smsSent = false
  if (sid && authToken && fromNo) {
    try {
      const form = new URLSearchParams({
        To: `+91${phone}`,
        From: fromNo,
        Body: `Your Naitya Portal verification code is ${code}. Valid for 10 minutes.`,
      })
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      })
      smsSent = r.ok
    } catch (err) {
      console.warn('[Twilio OTP Error]', err.message)
    }
  }

  res.json({
    ok: true,
    phone,
    smsSent,
    expiresInSeconds: 600,
    demoOtp: process.env.DISABLE_DEMO_OTP === 'true' ? undefined : code,
    message: smsSent
      ? 'OTP sent via SMS.'
      : 'OTP generated (demo mode active — connect Twilio env vars for live SMS delivery).',
  })
})

app.post('/api/auth/otp/verify', async (req, res) => {
  const phone = String(req.body?.phone || '').replace(/\D/g, '')
  const code = String(req.body?.otp || '').trim()
  if (!/^\d{10}$/.test(phone) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Enter the 10-digit phone number and 6-digit OTP.' })
  }
  const otpRow = await db.get(
    `SELECT * FROM otp_codes
     WHERE phone = ? AND code = ? AND used = 0
     ORDER BY id DESC LIMIT 1`,
    phone,
    code,
  )
  if (!otpRow || new Date(otpRow.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: 'Invalid or expired OTP code.' })
  }
  await db.run('UPDATE otp_codes SET used = 1 WHERE id = ?', otpRow.id)

  let user = await db.get('SELECT * FROM users WHERE phone = ?', phone)
  if (!user) {
    const label = `Trader ${phone.slice(-4)}`
    const company = await getSetting('company_name', 'Your Company Pvt. Ltd.')
    const inserted = await db.run(
      'INSERT INTO users (name, phone, role, company, avatar_initials) VALUES (?, ?, ?, ?, ?)',
      label,
      phone,
      'Trade Operator',
      company,
      makeInitials(label),
    )
    user = await db.get('SELECT * FROM users WHERE id = ?', inserted.lastInsertRowid)
  }
  await createSession(user.id, res)
  res.json({ user: sanitizeUser(user) })
})

app.post('/api/auth/register', async (req, res) => {
  const name = String(req.body?.name || '').trim()
  const email = String(req.body?.email || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  const defaultCompany = await getSetting('company_name', 'Your Company Pvt. Ltd.')
  const company = String(req.body?.company || '').trim() || defaultCompany

  if (name.length < 2) return res.status(400).json({ error: 'Please enter your full name.' })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' })
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' })

  const existing = await db.get('SELECT id FROM users WHERE email = ?', email)
  if (existing) return res.status(409).json({ error: 'An account with this email already exists.' })

  const inserted = await db.run(
    'INSERT INTO users (name, email, password_hash, role, company, avatar_initials) VALUES (?, ?, ?, ?, ?, ?)',
    name,
    email,
    hashPassword(password),
    'Trade Manager',
    company,
    makeInitials(name),
  )
  const user = await db.get('SELECT * FROM users WHERE id = ?', inserted.lastInsertRowid)
  await createSession(user.id, res)
  res.status(201).json({ user: sanitizeUser(user) })
})

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  const user = await db.get('SELECT * FROM users WHERE email = ?', email)
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' })
  }
  await createSession(user.id, res)
  res.json({ user: sanitizeUser(user) })
})

app.post('/api/auth/demo', async (_req, res) => {
  if (process.env.DISABLE_DEMO_LOGIN === 'true') {
    return res.status(403).json({ error: 'Demo login is disabled in this environment.' })
  }
  const user = (await db.get('SELECT * FROM users WHERE email = ?', 'demo@nucleus-open.local'))
    || (await db.get('SELECT * FROM users ORDER BY id ASC LIMIT 1'))
  if (!user) return res.status(500).json({ error: 'Demo user not initialized.' })
  await createSession(user.id, res)
  res.json({ user: sanitizeUser(user) })
})

app.post('/api/auth/logout', async (req, res) => {
  await clearSession(req, res)
  res.json({ ok: true })
})

// All routes below require authentication
app.use('/api', requireAuth)

// ---------------------------------------------------------------------------
// Purchase Orders
// ---------------------------------------------------------------------------
app.get('/api/purchase-orders/export/csv', async (req, res) => {
  const status = String(req.query.status || 'all')
  const search = String(req.query.search || '').trim().toLowerCase()
  const allRows = await db.all(`
    SELECT po.*, p.name AS party_name, p.gstin AS party_gstin, p.city AS party_city,
      (SELECT GROUP_CONCAT(sku_name, '; ') FROM purchase_order_items WHERE po_id = po.id) AS skus
    FROM purchase_orders po
    JOIN parties p ON p.id = po.party_id
    ORDER BY po.order_date DESC, po.id DESC
  `)
  const rows = allRows.filter((r) => {
    if (status !== 'all' && r.status !== status) return false
    if (!search) return true
    return [r.po_number, r.customer_po_number, r.party_name, r.party_city, r.skus, r.deal_type]
      .some((v) => String(v || '').toLowerCase().includes(search))
  })

  const escapeCsv = (val) => {
    const s = String(val ?? '')
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
  }
  const header = ['PO Number', 'Customer PO', 'Order Date', 'Expiry Date', 'Delivery Date', 'Party', 'City', 'GSTIN', 'SKUs', 'Qty (MT)', 'Dispatched (MT)', 'Subtotal (INR)', 'GST (INR)', 'Total (INR)', 'Payment Terms', 'Delivery Type', 'Deal Type', 'Status']
  const lines = [header.join(',')]
  for (const r of rows) {
    lines.push([
      r.po_number, r.customer_po_number || '', r.order_date, r.expiry_date || '', r.delivery_date,
      r.party_name, r.party_city, r.party_gstin, r.skus, r.total_qty, r.dispatched_qty,
      Number(r.subtotal).toFixed(3), Number(r.tax_amount).toFixed(3), Number(r.total_amount).toFixed(3),
      r.payment_terms, r.delivery_type, r.deal_type, r.status,
    ].map(escapeCsv).join(','))
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="naitya-portal-purchase-orders.csv"')
  res.send(lines.join('\n'))
})

app.get('/api/purchase-orders', async (req, res) => {
  const status = String(req.query.status || 'all')
  const category = String(req.query.category || 'all')
  const dealType = String(req.query.deal_type || 'all')
  const search = String(req.query.search || '').trim().toLowerCase()
  const sort = String(req.query.sort || 'date_desc')

  const allRows = await db.all(`
    SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state,
           p.gstin AS party_gstin, p.phone AS party_phone, p.contact_person AS party_contact
    FROM purchase_orders po
    JOIN parties p ON p.id = po.party_id
    ORDER BY po.order_date DESC, po.id DESC
  `)

  const allItems = await db.all('SELECT id, po_id, sku_id, sku_name, category, qty, unit, unit_rate, gst_rate, line_total FROM purchase_order_items')
  const itemsByPo = new Map()
  for (const it of allItems) {
    if (!itemsByPo.has(it.po_id)) itemsByPo.set(it.po_id, [])
    itemsByPo.get(it.po_id).push(it)
  }

  const enriched = allRows.map((po) => {
    const items = itemsByPo.get(po.id) || []
    const categories = [...new Set(items.map((i) => i.category))]
    return { ...po, items, categories, primary_sku: items[0]?.sku_name || '—', item_count: items.length }
  })

  const counts = { all: enriched.length, draft: 0, pending_approval: 0, approved: 0, confirmed: 0, in_transit: 0, delivered: 0, cancelled: 0 }
  let totalValue = 0
  let openOrders = 0
  let pendingApprovalCount = 0
  let deliveredQty = 0
  for (const po of enriched) {
    counts[po.status] = (counts[po.status] || 0) + 1
    if (po.status !== 'cancelled') totalValue += Number(po.total_amount)
    if (['approved', 'confirmed', 'in_transit'].includes(po.status)) openOrders += 1
    if (po.status === 'pending_approval') pendingApprovalCount += 1
    if (po.status === 'delivered') deliveredQty += Number(po.total_qty)
  }

  const filtered = enriched.filter((po) => {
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

app.get('/api/purchase-orders/:id', async (req, res) => {
  const po = await db.get(
    `SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state,
            p.gstin AS party_gstin, p.phone AS party_phone, p.email AS party_email,
            p.address AS party_address, p.contact_person AS party_contact
     FROM purchase_orders po
     JOIN parties p ON p.id = po.party_id
     WHERE po.id = ?`,
    Number(req.params.id),
  )
  if (!po) return res.status(404).json({ error: 'Purchase order not found' })
  res.json(await hydratePo(po))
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

app.post('/api/purchase-orders', async (req, res) => {
  const {
    party_id, customer_po_number, owner_name, order_date, expiry_date, delivery_date,
    payment_terms, deal_type, delivery_type, bill_to, ship_to, delivery_location, notes, status,
  } = req.body || {}
  const party = await db.get('SELECT * FROM parties WHERE id = ?', Number(party_id))
  if (!party) return res.status(400).json({ error: 'Please select a valid party.' })

  const computed = computeLineItems(Array.isArray(req.body?.items) ? req.body.items : [])
  if (computed.items.length === 0) {
    return res.status(400).json({ error: 'Add at least one valid line item with quantity and rate.' })
  }

  const allowedInitial = ['draft', 'pending_approval', 'approved', 'confirmed']
  const threshold = Number(await getSetting('auto_approve_threshold', '500000'))
  const requireApproval = (await getSetting('require_approval_above_threshold', 'true')) === 'true'
  let targetStatus = allowedInitial.includes(status) ? status : 'approved'
  if (['approved', 'confirmed'].includes(targetStatus) && requireApproval && computed.totalAmount > threshold) {
    targetStatus = 'pending_approval'
  }

  const prefix = await getSetting('po_prefix', 'PO-2026-')
  const poNumber = await nextSequentialNumber('purchase_orders', 'po_number', prefix)
  const today = new Date().toISOString().slice(0, 10)
  const addrFallback = `${party.address || party.city}, ${party.state}`
  const defaultTerms = await getSetting('default_payment_terms', 'Net 15')

  const info = await db.run(
    `INSERT INTO purchase_orders (
      po_number, customer_po_number, party_id, owner_name, order_date, expiry_date, delivery_date,
      status, deal_type, delivery_type, payment_terms, bill_to, ship_to, delivery_location,
      subtotal, tax_amount, total_amount, total_qty, dispatched_qty, files_count, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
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
    payment_terms || party.payment_terms || defaultTerms,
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
  const poId = info.lastInsertRowid

  for (const it of computed.items) {
    await db.run(
      `INSERT INTO purchase_order_items (
        po_id, sku_id, sku_name, category, hsn_code, spec, qty, unit,
        unit_rate, gst_rate, taxable_amount, tax_amount, line_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      poId, it.sku_id, it.sku_name, it.category, it.hsn_code, it.spec, it.qty, it.unit,
      it.unit_rate, it.gst_rate, it.taxable_amount, it.tax_amount, it.line_total,
    )
  }
  await db.run(
    'INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)',
    poId,
    req.user.name,
    'created',
    `Created ${poNumber} for ${party.name} totaling ₹${computed.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}.`,
  )

  const created = await db.get(
    `SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state, p.gstin AS party_gstin
     FROM purchase_orders po JOIN parties p ON p.id = po.party_id WHERE po.id = ?`,
    poId,
  )
  res.status(201).json(await hydratePo(created))
})

app.put('/api/purchase-orders/:id', async (req, res) => {
  const poId = Number(req.params.id)
  const existing = await db.get('SELECT * FROM purchase_orders WHERE id = ?', poId)
  if (!existing) return res.status(404).json({ error: 'Purchase order not found' })

  const partyId = Number(req.body?.party_id || existing.party_id)
  const party = await db.get('SELECT * FROM parties WHERE id = ?', partyId)
  if (!party) return res.status(400).json({ error: 'Invalid party selected.' })

  const computed = computeLineItems(Array.isArray(req.body?.items) ? req.body.items : [])
  if (computed.items.length === 0) {
    return res.status(400).json({ error: 'At least one valid line item is required.' })
  }

  await db.run(
    `UPDATE purchase_orders
     SET party_id = ?, customer_po_number = ?, order_date = ?, expiry_date = ?, delivery_date = ?,
         deal_type = ?, delivery_type = ?, payment_terms = ?, bill_to = ?, ship_to = ?,
         delivery_location = ?, subtotal = ?, tax_amount = ?, total_amount = ?, total_qty = ?,
         notes = ?, updated_at = datetime('now')
     WHERE id = ?`,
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

  await db.run('DELETE FROM purchase_order_items WHERE po_id = ?', poId)
  for (const it of computed.items) {
    await db.run(
      `INSERT INTO purchase_order_items (
        po_id, sku_id, sku_name, category, hsn_code, spec, qty, unit,
        unit_rate, gst_rate, taxable_amount, tax_amount, line_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      poId, it.sku_id, it.sku_name, it.category, it.hsn_code, it.spec, it.qty, it.unit,
      it.unit_rate, it.gst_rate, it.taxable_amount, it.tax_amount, it.line_total,
    )
  }

  await db.run(
    'INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)',
    poId,
    req.user.name,
    'updated',
    `Updated PO details and line items. New total: ₹${computed.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}.`,
  )

  const updated = await db.get(
    `SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state, p.gstin AS party_gstin
     FROM purchase_orders po JOIN parties p ON p.id = po.party_id WHERE po.id = ?`,
    poId,
  )
  res.json(await hydratePo(updated))
})

app.patch('/api/purchase-orders/:id/status', async (req, res) => {
  const poId = Number(req.params.id)
  const nextStatus = String(req.body?.status || '')
  const validStatuses = ['draft', 'pending_approval', 'approved', 'confirmed', 'in_transit', 'delivered', 'cancelled']
  if (!validStatuses.includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid status value.' })
  }
  const existing = await db.get('SELECT * FROM purchase_orders WHERE id = ?', poId)
  if (!existing) return res.status(404).json({ error: 'Purchase order not found' })

  const dispatchedQty = nextStatus === 'delivered' ? existing.total_qty : existing.dispatched_qty
  await db.run("UPDATE purchase_orders SET status = ?, dispatched_qty = ?, updated_at = datetime('now') WHERE id = ?", nextStatus, dispatchedQty, poId)
  await db.run(
    'INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)',
    poId,
    req.user.name,
    'status_changed',
    `Status updated from ${existing.status.replace('_', ' ')} to ${nextStatus.replace('_', ' ')}.`,
  )

  const updated = await db.get(
    `SELECT po.*, p.name AS party_name, p.city AS party_city, p.state AS party_state, p.gstin AS party_gstin
     FROM purchase_orders po JOIN parties p ON p.id = po.party_id WHERE po.id = ?`,
    poId,
  )
  res.json(await hydratePo(updated))
})

app.delete('/api/purchase-orders/:id', async (req, res) => {
  const result = await db.run('DELETE FROM purchase_orders WHERE id = ?', Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Purchase order not found' })
  res.json({ ok: true })
})

app.post('/api/purchase-orders/:id/notes', async (req, res) => {
  const poId = Number(req.params.id)
  const detail = String(req.body?.note || '').trim()
  if (!detail) return res.status(400).json({ error: 'Note cannot be empty.' })
  const existing = await db.get('SELECT id FROM purchase_orders WHERE id = ?', poId)
  if (!existing) return res.status(404).json({ error: 'Purchase order not found' })
  const info = await db.run('INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)', poId, req.user.name, 'note', detail)
  res.status(201).json(await db.get('SELECT * FROM po_activities WHERE id = ?', info.lastInsertRowid))
})

app.post('/api/purchase-orders/:id/invoice', async (req, res) => {
  const poId = Number(req.params.id)
  const po = await db.get('SELECT * FROM purchase_orders WHERE id = ?', poId)
  if (!po) return res.status(404).json({ error: 'Purchase order not found' })

  const prefix = await getSetting('invoice_prefix', 'INV-2026-')
  const invNumber = await nextSequentialNumber('invoices', 'invoice_number', prefix)
  const issueDate = new Date().toISOString().slice(0, 10)
  const dueDate = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  const info = await db.run(
    `INSERT INTO invoices (invoice_number, po_id, party_id, issue_date, due_date, subtotal, tax_amount, total_amount, paid_amount, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'unpaid')`,
    invNumber, po.id, po.party_id, issueDate, dueDate, po.subtotal, po.tax_amount, po.total_amount,
  )
  await db.run(
    'INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)',
    po.id,
    req.user.name,
    'invoice_created',
    `Generated tax invoice ${invNumber} for ₹${Math.round(po.total_amount).toLocaleString('en-IN')}.`,
  )
  res.status(201).json(await db.get('SELECT * FROM invoices WHERE id = ?', info.lastInsertRowid))
})

app.post('/api/purchase-orders/:id/shipments', async (req, res) => {
  const poId = Number(req.params.id)
  const po = await db.get('SELECT * FROM purchase_orders WHERE id = ?', poId)
  if (!po) return res.status(404).json({ error: 'Purchase order not found' })

  const qty = Number(req.body?.qty_dispatched)
  const vehicleNumber = String(req.body?.vehicle_number || '').trim().toUpperCase()
  if (!vehicleNumber || !(qty > 0)) {
    return res.status(400).json({ error: 'Vehicle number and dispatch quantity (> 0) are required.' })
  }

  const challanNo = await nextSequentialNumber('shipments', 'challan_number', 'CHN-2026-')
  const today = new Date().toISOString().slice(0, 10)
  const eta = req.body?.eta_date || new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  const info = await db.run(
    `INSERT INTO shipments (challan_number, po_id, vehicle_number, transporter, driver_name, driver_phone, qty_dispatched, unit, dispatch_date, eta_date, origin, destination, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'MT', ?, ?, ?, ?, 'in_transit')`,
    challanNo,
    po.id,
    vehicleNumber,
    String(req.body?.transporter || 'Partner Fleet').trim(),
    String(req.body?.driver_name || '').trim(),
    String(req.body?.driver_phone || '').trim(),
    qty,
    today,
    eta,
    String(req.body?.origin || 'Central Warehouse').trim(),
    po.delivery_location,
  )

  const newDispatched = Math.min(Number(po.total_qty), Number(po.dispatched_qty) + qty)
  const newStatus = newDispatched >= Number(po.total_qty) ? 'delivered' : 'in_transit'
  await db.run(
    "UPDATE purchase_orders SET dispatched_qty = ?, status = ?, updated_at = datetime('now') WHERE id = ?",
    newDispatched,
    po.status === 'cancelled' ? 'cancelled' : newStatus,
    po.id,
  )
  await db.run(
    'INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)',
    po.id,
    req.user.name,
    'dispatched',
    `Dispatched ${qty} MT via ${vehicleNumber} (Challan ${challanNo}).`,
  )
  res.status(201).json(await db.get('SELECT * FROM shipments WHERE id = ?', info.lastInsertRowid))
})

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------
app.get('/api/invoices', async (_req, res) => {
  const rows = await db.all(`
    SELECT i.*, p.name AS party_name, p.gstin AS party_gstin, po.po_number
    FROM invoices i
    JOIN parties p ON p.id = i.party_id
    LEFT JOIN purchase_orders po ON po.id = i.po_id
    ORDER BY i.issue_date DESC, i.id DESC
  `)
  res.json(rows)
})

app.patch('/api/invoices/:id/status', async (req, res) => {
  const invId = Number(req.params.id)
  const inv = await db.get('SELECT * FROM invoices WHERE id = ?', invId)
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
  await db.run('UPDATE invoices SET status = ?, paid_amount = ? WHERE id = ?', status, paidAmount, invId)
  res.json(await db.get('SELECT * FROM invoices WHERE id = ?', invId))
})

// ---------------------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------------------
app.get('/api/shipments', async (_req, res) => {
  const rows = await db.all(`
    SELECT s.*, po.po_number, p.name AS party_name
    FROM shipments s
    JOIN purchase_orders po ON po.id = s.po_id
    JOIN parties p ON p.id = po.party_id
    ORDER BY s.dispatch_date DESC, s.id DESC
  `)
  res.json(rows)
})

app.patch('/api/shipments/:id/status', async (req, res) => {
  const id = Number(req.params.id)
  const status = String(req.body?.status || '')
  if (!['loading', 'in_transit', 'delivered'].includes(status)) {
    return res.status(400).json({ error: 'Invalid shipment status.' })
  }
  const result = await db.run('UPDATE shipments SET status = ? WHERE id = ?', status, id)
  if (result.changes === 0) return res.status(404).json({ error: 'Shipment not found' })
  res.json(await db.get('SELECT * FROM shipments WHERE id = ?', id))
})

// ---------------------------------------------------------------------------
// Reverse Auctions
// ---------------------------------------------------------------------------
app.get('/api/auctions', async (_req, res) => {
  const auctions = await db.all(`
    SELECT a.*, po.po_number AS awarded_po_number
    FROM auctions a
    LEFT JOIN purchase_orders po ON po.id = a.awarded_po_id
    ORDER BY CASE a.status WHEN 'live' THEN 0 ELSE 1 END, a.id DESC
  `)
  const allBids = await db.all(`
    SELECT b.*, p.name AS party_name, p.city AS party_city
    FROM auction_bids b
    JOIN parties p ON p.id = b.party_id
    ORDER BY b.bid_rate ASC
  `)
  const bidsByAuction = new Map()
  for (const b of allBids) {
    if (!bidsByAuction.has(b.auction_id)) bidsByAuction.set(b.auction_id, [])
    bidsByAuction.get(b.auction_id).push(b)
  }
  res.json(auctions.map((a) => ({ ...a, bids: bidsByAuction.get(a.id) || [] })))
})

app.post('/api/auctions', async (req, res) => {
  const { sku_id, commodity_name, category, qty, ceiling_rate, delivery_location, closes_at } = req.body || {}
  if (!commodity_name || !(Number(qty) > 0) || !(Number(ceiling_rate) > 0)) {
    return res.status(400).json({ error: 'Commodity, quantity, and ceiling rate are required.' })
  }
  const rfqNo = await nextSequentialNumber('auctions', 'rfq_number', 'RFQ-2026-')
  const info = await db.run(
    `INSERT INTO auctions (rfq_number, sku_id, commodity_name, category, qty, unit, ceiling_rate, delivery_location, closes_at, status)
     VALUES (?, ?, ?, ?, ?, 'MT', ?, ?, ?, 'live')`,
    rfqNo,
    sku_id ? Number(sku_id) : null,
    String(commodity_name).trim(),
    String(category || 'Grains & Rice').trim(),
    Number(qty),
    Number(ceiling_rate),
    String(delivery_location || 'Main Warehouse').trim(),
    closes_at || new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' '),
  )
  const created = await db.get('SELECT * FROM auctions WHERE id = ?', info.lastInsertRowid)
  res.status(201).json({ ...created, bids: [] })
})

app.post('/api/auctions/:id/bids', async (req, res) => {
  const auctionId = Number(req.params.id)
  const auction = await db.get('SELECT * FROM auctions WHERE id = ?', auctionId)
  if (!auction || auction.status !== 'live') {
    return res.status(400).json({ error: 'Auction is not accepting bids.' })
  }
  const partyId = Number(req.body?.party_id)
  const bidRate = Number(req.body?.bid_rate)
  if (!partyId || !(bidRate > 0)) {
    return res.status(400).json({ error: 'Select a bidder and enter a valid rate.' })
  }
  const info = await db.run(
    'INSERT INTO auction_bids (auction_id, party_id, bid_rate, lead_days, note) VALUES (?, ?, ?, ?, ?)',
    auctionId, partyId, bidRate, Number(req.body?.lead_days || 5), String(req.body?.note || '').trim(),
  )
  res.status(201).json(await db.get('SELECT * FROM auction_bids WHERE id = ?', info.lastInsertRowid))
})

app.post('/api/auctions/:id/award', async (req, res) => {
  const auctionId = Number(req.params.id)
  const bidId = Number(req.body?.bid_id)
  const auction = await db.get('SELECT * FROM auctions WHERE id = ?', auctionId)
  const bid = await db.get('SELECT * FROM auction_bids WHERE id = ? AND auction_id = ?', bidId, auctionId)
  if (!auction || !bid) return res.status(404).json({ error: 'Auction or bid not found.' })
  if (auction.status === 'awarded') return res.status(400).json({ error: 'Auction already awarded.' })

  const sku = auction.sku_id ? await db.get('SELECT * FROM skus WHERE id = ?', auction.sku_id) : null
  const gstRate = sku ? Number(sku.gst_rate) : Number(await getSetting('default_gst_rate', '5'))
  const taxable = Number(auction.qty) * Number(bid.bid_rate)
  const tax = taxable * (gstRate / 100)
  const total = taxable + tax

  const prefix = await getSetting('po_prefix', 'PO-2026-')
  const poNumber = await nextSequentialNumber('purchase_orders', 'po_number', prefix)
  const today = new Date().toISOString().slice(0, 10)
  const deliveryDate = new Date(Date.now() + Number(bid.lead_days) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  const poInfo = await db.run(
    `INSERT INTO purchase_orders (
      po_number, party_id, order_date, delivery_date, status, deal_type,
      payment_terms, delivery_location, subtotal, tax_amount, total_amount,
      total_qty, dispatched_qty, notes, created_by
    ) VALUES (?, ?, ?, ?, 'approved', 'Reverse Auction', 'Net 15', ?, ?, ?, ?, ?, 0, ?, ?)`,
    poNumber, bid.party_id, today, deliveryDate, auction.delivery_location, taxable, tax, total, auction.qty,
    `Auto-created from winning bid on ${auction.rfq_number}. ${bid.note || ''}`.trim(), req.user.id,
  )
  const poId = poInfo.lastInsertRowid

  await db.run(
    `INSERT INTO purchase_order_items (
      po_id, sku_id, sku_name, category, hsn_code, spec, qty, unit,
      unit_rate, gst_rate, taxable_amount, tax_amount, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    poId, sku?.id || null, auction.commodity_name, auction.category, sku?.hsn_code || '', sku?.grade || '',
    auction.qty, auction.unit, bid.bid_rate, gstRate, taxable, tax, total,
  )

  await db.run(
    'INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)',
    poId,
    req.user.name,
    'created',
    `Awarded ${auction.rfq_number} at ₹${Number(bid.bid_rate).toLocaleString('en-IN')}/${auction.unit} and generated ${poNumber}.`,
  )
  await db.run('UPDATE auction_bids SET is_awarded = 1 WHERE id = ?', bid.id)
  await db.run("UPDATE auctions SET status = 'awarded', awarded_po_id = ? WHERE id = ?", poId, auction.id)

  res.json({ ok: true, po_id: poId, po_number: poNumber })
})

// ---------------------------------------------------------------------------
// Catalog SKUs
// ---------------------------------------------------------------------------
app.get('/api/skus', async (_req, res) => {
  res.json(await db.all('SELECT * FROM skus ORDER BY category ASC, name ASC'))
})

app.post('/api/skus', async (req, res) => {
  const { code, name, category, hsn_code, grade, unit, unit_rate, gst_rate, stock_qty, reorder_level, warehouse } = req.body || {}
  if (!code || !name || !(Number(unit_rate) > 0)) {
    return res.status(400).json({ error: 'SKU code, name, and unit rate are required.' })
  }
  try {
    const info = await db.run(
      `INSERT INTO skus (code, name, category, hsn_code, grade, unit, unit_rate, gst_rate, stock_qty, reorder_level, warehouse)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      String(warehouse || 'Main Warehouse').trim(),
    )
    res.status(201).json(await db.get('SELECT * FROM skus WHERE id = ?', info.lastInsertRowid))
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ error: 'SKU code already exists.' })
    }
    throw err
  }
})

app.patch('/api/skus/:id/stock', async (req, res) => {
  const id = Number(req.params.id)
  const stockQty = Number(req.body?.stock_qty)
  if (Number.isNaN(stockQty) || stockQty < 0) return res.status(400).json({ error: 'Invalid stock quantity.' })
  const result = await db.run("UPDATE skus SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?", stockQty, id)
  if (result.changes === 0) return res.status(404).json({ error: 'SKU not found' })
  res.json(await db.get('SELECT * FROM skus WHERE id = ?', id))
})

// ---------------------------------------------------------------------------
// Parties (Buyers & Suppliers)
// ---------------------------------------------------------------------------
app.get('/api/parties', async (_req, res) => {
  const rows = await db.all(`
    SELECT p.*,
      (SELECT COUNT(*) FROM purchase_orders po WHERE po.party_id = p.id) AS po_count,
      (SELECT COALESCE(SUM(total_amount), 0) FROM purchase_orders po WHERE po.party_id = p.id AND po.status != 'cancelled') AS lifetime_volume
    FROM parties p
    ORDER BY p.name ASC
  `)
  res.json(rows.map((r) => ({ ...r, po_count: Number(r.po_count || 0), lifetime_volume: Number(r.lifetime_volume || 0) })))
})

app.post('/api/parties', async (req, res) => {
  const { name, type, gstin, contact_person, phone, email, city, state, address, credit_limit, payment_terms } = req.body || {}
  if (!name || !city || !state) {
    return res.status(400).json({ error: 'Party name, city, and state are required.' })
  }
  const info = await db.run(
    `INSERT INTO parties (name, type, gstin, contact_person, phone, email, city, state, address, credit_limit, outstanding_balance, payment_terms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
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
  res.status(201).json(await db.get('SELECT * FROM parties WHERE id = ?', info.lastInsertRowid))
})

// ---------------------------------------------------------------------------
// Insights / Analytics
// ---------------------------------------------------------------------------
app.get('/api/insights', async (_req, res) => {
  const [byStatus, byCategory, topParties, receivables, auctionStats, totals] = await Promise.all([
    db.all('SELECT status, COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS value FROM purchase_orders GROUP BY status'),
    db.all('SELECT category, SUM(qty) AS total_qty, SUM(line_total) AS value FROM purchase_order_items GROUP BY category ORDER BY value DESC'),
    db.all(`
      SELECT p.name, p.city, COUNT(po.id) AS orders, SUM(po.total_amount) AS value
      FROM purchase_orders po
      JOIN parties p ON p.id = po.party_id
      WHERE po.status != 'cancelled'
      GROUP BY p.id, p.name, p.city
      ORDER BY value DESC
      LIMIT 6
    `),
    db.get('SELECT COALESCE(SUM(total_amount - paid_amount), 0) AS pending, COALESCE(SUM(paid_amount), 0) AS collected FROM invoices'),
    db.get("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status = 'live' THEN 1 ELSE 0 END), 0) AS live FROM auctions"),
    db.get("SELECT COUNT(*) AS po_count, COALESCE(SUM(total_amount), 0) AS gmv, COALESCE(SUM(total_qty), 0) AS total_mt FROM purchase_orders WHERE status != 'cancelled'"),
  ])
  res.json({
    byStatus: byStatus.map((r) => ({ ...r, count: Number(r.count), value: Number(r.value) })),
    byCategory: byCategory.map((r) => ({ ...r, total_qty: Number(r.total_qty || 0), value: Number(r.value || 0) })),
    topParties: topParties.map((r) => ({ ...r, orders: Number(r.orders), value: Number(r.value) })),
    receivables: { pending: Number(receivables?.pending || 0), collected: Number(receivables?.collected || 0) },
    auctionStats: { total: Number(auctionStats?.total || 0), live: Number(auctionStats?.live || 0) },
    totals: { po_count: Number(totals?.po_count || 0), gmv: Number(totals?.gmv || 0), total_mt: Number(totals?.total_mt || 0) },
  })
})

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------
app.get('/api/conversations', async (_req, res) => {
  const rows = await db.all(`
    SELECT c.*, po.po_number
    FROM conversations c
    LEFT JOIN purchase_orders po ON po.id = c.po_id
    ORDER BY c.id ASC
  `)
  res.json(rows)
})

app.post('/api/conversations', async (req, res) => {
  const { po_id, party_name, message } = req.body || {}
  if (!String(message || '').trim()) return res.status(400).json({ error: 'Message cannot be empty.' })
  const po = po_id ? await db.get('SELECT id, party_id FROM purchase_orders WHERE id = ?', Number(po_id)) : null
  const party = po ? await db.get('SELECT name FROM parties WHERE id = ?', po.party_id) : null
  const resolvedParty = String(party_name || party?.name || 'General Trade Desk').trim()
  const info = await db.run(
    'INSERT INTO conversations (po_id, party_name, sender_name, sender_role, message) VALUES (?, ?, ?, ?, ?)',
    po?.id || null, resolvedParty, req.user.name, 'internal', String(message).trim(),
  )
  const row = await db.get(
    'SELECT c.*, po.po_number FROM conversations c LEFT JOIN purchase_orders po ON po.id = c.po_id WHERE c.id = ?',
    info.lastInsertRowid,
  )
  res.status(201).json(row)
})

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
app.get('/api/settings', async (_req, res) => {
  res.json(await getAllSettings())
})

app.put('/api/settings', async (req, res) => {
  const allowedKeys = [
    'company_name',
    'company_gstin',
    'company_pan',
    'company_address',
    'company_bank_name',
    'company_bank_account',
    'company_bank_ifsc',
    'po_prefix',
    'invoice_prefix',
    'bill_prefix',
    'pr_prefix',
    'payment_prefix',
    'challan_prefix',
    'rfq_prefix',
    'default_payment_terms',
    'default_delivery_type',
    'default_gst_rate',
    'default_tds_rate',
    'default_credit_limit',
    'auto_approve_threshold',
    'require_approval_above_threshold',
    'allow_partial_dispatch',
    'enable_einvoice',
    'enable_ewaybill',
    'enable_auto_zoho_queue',
    'zoho_org_id',
    'zoho_region',
    'payment_terms_list',
    'delivery_types_list',
    'doc_link_jira',
    'doc_link_confluence',
    'doc_link_coda',
    'doc_link_figma',
    'doc_link_retool',
    'doc_link_frappe',
    'doc_link_doppler',
    'currency',
  ]
  for (const key of allowedKeys) {
    if (req.body && key in req.body) {
      await db.run(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        key,
        String(req.body[key]),
      )
    }
  }
  res.json(await getAllSettings())
})

// Mount extended modules (documents, onboarding, bank accounts, vendor payouts, CSV import, Zoho, Slack)
app.use('/api', extensionsRouter)

// ---------------------------------------------------------------------------
// Purchase Bills (Purchases -> Purchase Bills)
// ---------------------------------------------------------------------------
app.get('/api/purchase-bills', async (_req, res) => {
  const rows = await db.all(`
    SELECT b.*, p.name AS vendor_name, p.gstin AS vendor_gstin, p.state AS vendor_state,
           d.filename AS document_filename, d.mime_type AS document_mime
    FROM purchase_bills b
    JOIN parties p ON p.id = b.party_id
    LEFT JOIN documents d ON d.id = b.document_id
    ORDER BY b.bill_date DESC, b.id DESC
  `)
  const totalBilled = rows.reduce((s, r) => s + Number(r.total_amount), 0)
  const totalPaid = rows.reduce((s, r) => s + Number(r.paid_amount), 0)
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

app.post('/api/purchase-bills', async (req, res) => {
  const {
    bill_number, vendor_invoice_no, po_number, bill_date, party_id,
    taxable_amount, gst_rate, gst_amount, tds_rate, tds_amount,
    total_amount, due_in_days, remarks, document_id,
  } = req.body || {}
  const party = await db.get('SELECT id FROM parties WHERE id = ?', Number(party_id))
  if (!party || !(Number(total_amount) > 0)) {
    return res.status(400).json({ error: 'Vendor and valid total amount are required.' })
  }
  const billPrefix = await getSetting('bill_prefix', 'PB/26-27/')
  const billNo = String(bill_number || '').trim() || (await nextSequentialNumber('purchase_bills', 'bill_number', billPrefix))
  try {
    const info = await db.run(
      `INSERT INTO purchase_bills (
        bill_number, vendor_invoice_no, po_number, bill_date, due_in_days, party_id, status,
        taxable_amount, gst_rate, gst_amount, tds_rate, tds_amount, total_amount, paid_amount,
        remarks, document_id, added_by
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      billNo,
      String(vendor_invoice_no || '').trim() || null,
      String(po_number || '').trim() || null,
      bill_date || new Date().toISOString().slice(0, 10),
      Number(due_in_days || 7),
      party.id,
      Number(taxable_amount || total_amount),
      Number(gst_rate || 0),
      Number(gst_amount || 0),
      Number(tds_rate || 0),
      Number(tds_amount || 0),
      Number(total_amount),
      String(remarks || '').trim() || null,
      document_id ? Number(document_id) : null,
      req.user.name,
    )
    if (document_id) {
      await db.run("UPDATE documents SET entity_id = ? WHERE id = ?", info.lastInsertRowid, Number(document_id))
    }
    res.status(201).json(await db.get('SELECT * FROM purchase_bills WHERE id = ?', info.lastInsertRowid))
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ error: 'Bill number already exists.' })
    }
    throw err
  }
})

app.patch('/api/purchase-bills/:id/status', async (req, res) => {
  const id = Number(req.params.id)
  const bill = await db.get('SELECT * FROM purchase_bills WHERE id = ?', id)
  if (!bill) return res.status(404).json({ error: 'Bill not found' })
  const status = String(req.body?.status || '')
  if (!['active', 'partially_paid', 'paid', 'overdue'].includes(status)) {
    return res.status(400).json({ error: 'Invalid bill status.' })
  }
  const paid = status === 'paid' ? bill.total_amount : status === 'partially_paid' ? Number(bill.total_amount) * 0.5 : 0
  await db.run('UPDATE purchase_bills SET status = ?, paid_amount = ?, updated_by = ? WHERE id = ?', status, paid, req.user.name, id)
  res.json(await db.get('SELECT * FROM purchase_bills WHERE id = ?', id))
})

app.delete('/api/purchase-bills/:id', async (req, res) => {
  const result = await db.run('DELETE FROM purchase_bills WHERE id = ?', Number(req.params.id))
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

app.get('/api/payment-requests/export/csv', async (_req, res) => {
  const rows = await db.all(`
    SELECT r.*, p.name AS vendor_name, p.gstin AS vendor_gstin
    FROM payment_requests r
    JOIN parties p ON p.id = r.party_id
    ORDER BY r.id DESC
  `)
  const esc = (v) => {
    const s = String(v ?? '')
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
  }
  const lines = ['Request ID,Requested On,Requested By,Vendor,GSTIN,Purchase Bill,Net Amount,Applied Credits,Vendor Advance,Status,Remarks']
  for (const r of rows) {
    lines.push([
      r.request_id, r.requested_on, r.requested_by, r.vendor_name, r.vendor_gstin,
      r.purchase_bill_no || '', Number(r.net_amount).toFixed(3), Number(r.applied_credits || 0).toFixed(3),
      Number(r.vendor_advance || 0).toFixed(3), r.tab_status, r.remarks || '',
    ].map(esc).join(','))
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="payment-requests.csv"')
  res.send(lines.join('\n'))
})

app.get('/api/payment-requests', async (_req, res) => {
  const rows = await db.all(`
    SELECT r.*, p.name AS vendor_name, p.gstin AS vendor_gstin
    FROM payment_requests r
    JOIN parties p ON p.id = r.party_id
    ORDER BY r.id DESC
  `)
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

app.post('/api/payment-requests', async (req, res) => {
  const { party_id, purchase_bill_no, net_amount, applied_credits, vendor_advance, remarks, tab_status } = req.body || {}
  const party = await db.get('SELECT id, name FROM parties WHERE id = ?', Number(party_id))
  if (!party) return res.status(400).json({ error: 'Please select a valid vendor.' })
  if (!(Number(net_amount) > 0)) return res.status(400).json({ error: 'Net amount must be greater than 0.' })

  const valid = ['pending', 'sent_for_approval', 'approved', 'partially_approved', 'on_hold']
  const status = valid.includes(tab_status) ? tab_status : 'pending'
  const requestedOn = new Date().toISOString().slice(0, 16).replace('T', ' ')
  let requestId = generateRequestId()
  while (await db.get('SELECT 1 AS found FROM payment_requests WHERE request_id = ?', requestId)) {
    requestId = generateRequestId()
  }

  const info = await db.run(
    `INSERT INTO payment_requests (
      request_id, requested_on, requested_by, party_id, purchase_bill_no,
      net_amount, applied_credits, vendor_advance, remarks, tab_status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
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
  const created = await db.get(
    `SELECT r.*, p.name AS vendor_name, p.gstin AS vendor_gstin
     FROM payment_requests r JOIN parties p ON p.id = r.party_id WHERE r.id = ?`,
    info.lastInsertRowid,
  )
  res.status(201).json(created)
})

app.patch('/api/payment-requests/:id', async (req, res) => {
  const id = Number(req.params.id)
  const existing = await db.get('SELECT * FROM payment_requests WHERE id = ?', id)
  if (!existing) return res.status(404).json({ error: 'Payment request not found' })

  const valid = ['pending', 'sent_for_approval', 'approved', 'partially_approved', 'rejected', 'cancelled', 'initiated', 'processed', 'on_hold']
  const nextStatus = req.body?.tab_status !== undefined ? String(req.body.tab_status) : existing.tab_status
  if (!valid.includes(nextStatus)) return res.status(400).json({ error: 'Invalid status' })

  const netAmount = req.body?.net_amount !== undefined ? Number(req.body.net_amount) : Number(existing.net_amount)
  if (!(netAmount > 0)) return res.status(400).json({ error: 'Net amount must be greater than 0.' })
  const appliedCredits = req.body?.applied_credits !== undefined ? Math.max(0, Number(req.body.applied_credits)) : Number(existing.applied_credits)
  const vendorAdvance = req.body?.vendor_advance !== undefined ? Math.max(0, Number(req.body.vendor_advance)) : Number(existing.vendor_advance)
  const remarks = req.body?.remarks !== undefined ? String(req.body.remarks).trim() : existing.remarks
  const purchaseBillNo = req.body?.purchase_bill_no !== undefined ? (String(req.body.purchase_bill_no).trim() || null) : existing.purchase_bill_no
  const approvedBy = ['approved', 'partially_approved', 'processed', 'rejected'].includes(nextStatus) ? req.user.name : existing.approved_by

  await db.run(
    `UPDATE payment_requests
     SET tab_status = ?, net_amount = ?, applied_credits = ?, vendor_advance = ?,
         remarks = ?, purchase_bill_no = ?, approved_by = ?, updated_at = datetime('now')
     WHERE id = ?`,
    nextStatus, netAmount, appliedCredits, vendorAdvance, remarks, purchaseBillNo, approvedBy, id,
  )

  const updated = await db.get(
    `SELECT r.*, p.name AS vendor_name, p.gstin AS vendor_gstin
     FROM payment_requests r JOIN parties p ON p.id = r.party_id WHERE r.id = ?`,
    id,
  )
  res.json(updated)
})

app.delete('/api/payment-requests/:id', async (req, res) => {
  const result = await db.run('DELETE FROM payment_requests WHERE id = ?', Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Payment request not found' })
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// Bank Transactions (Accounts -> Transactions)
// ---------------------------------------------------------------------------
app.get('/api/transactions', async (_req, res) => {
  const rows = await db.all('SELECT * FROM bank_transactions ORDER BY txn_date DESC, id DESC')
  const counts = { unlinked: 0, review: 0, linked: 0, ignored: 0 }
  for (const r of rows) counts[r.link_status] = (counts[r.link_status] || 0) + 1
  res.json({ data: rows, counts })
})

app.post('/api/transactions', async (req, res) => {
  const { txn_date, txn_type, amount, reference_number, description, invoices_bills } = req.body || {}
  if (!reference_number || !(Number(amount) > 0)) {
    return res.status(400).json({ error: 'Reference number and positive amount are required.' })
  }
  try {
    const info = await db.run(
      `INSERT INTO bank_transactions (txn_date, txn_type, amount, reference_number, description, invoices_bills, link_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      txn_date || new Date().toISOString().slice(0, 10),
      txn_type === 'withdrawal' ? 'withdrawal' : 'deposit',
      Number(amount),
      String(reference_number).trim(),
      String(description || '').trim() || 'Manual bank entry',
      String(invoices_bills || '').trim(),
      invoices_bills ? 'linked' : 'unlinked',
    )
    res.status(201).json(await db.get('SELECT * FROM bank_transactions WHERE id = ?', info.lastInsertRowid))
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ error: 'A transaction with this reference number already exists.' })
    }
    throw err
  }
})

app.patch('/api/transactions/:id', async (req, res) => {
  const id = Number(req.params.id)
  const linkStatus = String(req.body?.link_status || '')
  if (!['unlinked', 'review', 'linked', 'ignored'].includes(linkStatus)) {
    return res.status(400).json({ error: 'Invalid link status.' })
  }
  const result = await db.run('UPDATE bank_transactions SET link_status = ? WHERE id = ?', linkStatus, id)
  if (result.changes === 0) return res.status(404).json({ error: 'Transaction not found' })
  res.json(await db.get('SELECT * FROM bank_transactions WHERE id = ?', id))
})

app.delete('/api/transactions/:id', async (req, res) => {
  const result = await db.run('DELETE FROM bank_transactions WHERE id = ?', Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Transaction not found' })
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// Customer Payments (Cashflow Manager -> Customer Payments)
// ---------------------------------------------------------------------------
app.get('/api/customer-payments', async (_req, res) => {
  const rows = await db.all(`
    SELECT cp.*, p.name AS customer_name, p.gstin AS customer_gstin, p.state AS customer_state
    FROM customer_payments cp
    JOIN parties p ON p.id = cp.party_id
    ORDER BY cp.payment_date DESC, cp.id DESC
  `)
  res.json(rows)
})

app.post('/api/customer-payments', async (req, res) => {
  const { party_id, payment_date, reference_number, amount, invoice_number } = req.body || {}
  const party = await db.get('SELECT id FROM parties WHERE id = ?', Number(party_id))
  if (!party || !String(reference_number || '').trim() || !(Number(amount) > 0)) {
    return res.status(400).json({ error: 'Customer, reference number, and amount (> 0) are required.' })
  }
  const prefix = await getSetting('payment_prefix', 'CP/26-27/')
  const paymentNumber = await nextSequentialNumber('customer_payments', 'payment_number', prefix)
  const invNo = String(invoice_number || '').trim() || null
  const info = await db.run(
    `INSERT INTO customer_payments (payment_date, payment_number, party_id, reference_number, amount, status, invoice_number)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    payment_date || new Date().toISOString().slice(0, 10),
    paymentNumber,
    party.id,
    String(reference_number).trim(),
    Number(amount),
    invNo ? 'reconciled' : 'not_reconciled',
    invNo,
  )
  res.status(201).json(await db.get('SELECT * FROM customer_payments WHERE id = ?', info.lastInsertRowid))
})

app.patch('/api/customer-payments/:id/reconcile', async (req, res) => {
  const id = Number(req.params.id)
  const payment = await db.get('SELECT * FROM customer_payments WHERE id = ?', id)
  if (!payment) return res.status(404).json({ error: 'Payment not found' })
  const invoiceNumber = String(req.body?.invoice_number || '').trim()
  if (!invoiceNumber) {
    return res.status(400).json({ error: 'Please select or enter an invoice number to reconcile.' })
  }
  await db.run("UPDATE customer_payments SET status = 'reconciled', invoice_number = ? WHERE id = ?", invoiceNumber, id)

  const inv = await db.get('SELECT * FROM invoices WHERE invoice_number = ?', invoiceNumber)
  if (inv) {
    const newPaid = Math.min(Number(inv.total_amount), Number(inv.paid_amount || 0) + Number(payment.amount || 0))
    const newStatus = newPaid >= Number(inv.total_amount) - 0.01 ? 'paid' : newPaid > 0 ? 'partial' : inv.status
    await db.run('UPDATE invoices SET paid_amount = ?, status = ? WHERE id = ?', newPaid, newStatus, inv.id)
  }

  res.json(await db.get('SELECT * FROM customer_payments WHERE id = ?', id))
})

app.delete('/api/customer-payments/:id', async (req, res) => {
  const result = await db.run('DELETE FROM customer_payments WHERE id = ?', Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Payment not found' })
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// Admin Data Summary & Clean Slate Reset
// ---------------------------------------------------------------------------
app.get('/api/admin/data-summary', async (_req, res) => {
  const summary = await getOperationalCounts()
  res.json({
    ...summary,
    databaseEngine: dbEngine,
    demoLoginEnabled: process.env.DISABLE_DEMO_LOGIN !== 'true',
    demoOtpEnabled: process.env.DISABLE_DEMO_OTP !== 'true',
    seedDemoData: process.env.SEED_DEMO_DATA === 'true',
  })
})

app.post('/api/admin/clean-data', async (req, res) => {
  if (req.body?.confirm !== 'CLEAN_DATA') {
    return res.status(400).json({ error: 'Confirmation phrase required.' })
  }
  const summary = await clearAllOperationalData()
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
initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Naitya Portal API listening on http://localhost:${PORT} (db=${dbEngine})`)
    })
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err)
    process.exit(1)
  })
