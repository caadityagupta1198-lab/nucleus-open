import crypto from 'node:crypto'
import express from 'express'
import { db, dbEngine, isUniqueViolation } from './db.js'

export const extensionsRouter = express.Router()

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'text/csv',
])
const MAX_FILE_BYTES = 5 * 1024 * 1024 // 5 MB

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/

async function logIntegration(provider, action, status, summary, actor) {
  await db.run(
    'INSERT INTO integration_logs (provider, action, status, summary, created_by) VALUES (?, ?, ?, ?, ?)',
    provider,
    action,
    status,
    summary,
    actor || 'System',
  )
}

function csvEscape(v) {
  const s = String(v ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

async function nextSeq(table, column, prefix) {
  const rows = await db.all(`SELECT ${column} AS val FROM ${table} WHERE ${column} LIKE ?`, `${prefix}%`)
  let maxNum = 0
  for (const r of rows) {
    const m = String(r.val).match(/(\d+)$/)
    if (m && Number(m[1]) > maxNum) maxNum = Number(m[1])
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`
}

// ---------------------------------------------------------------------------
// 1. Persistent Document Storage (Purchase Bills PDFs, KYC Certificates)
// ---------------------------------------------------------------------------
extensionsRouter.get('/documents', async (req, res) => {
  const entityType = req.query.entity_type ? String(req.query.entity_type) : null
  const entityId = req.query.entity_id ? Number(req.query.entity_id) : null
  let rows
  if (entityType && entityId) {
    rows = await db.all(
      `SELECT id, entity_type, entity_id, doc_kind, filename, mime_type, size_bytes, uploaded_by, created_at
       FROM documents WHERE entity_type = ? AND entity_id = ? ORDER BY id DESC`,
      entityType,
      entityId,
    )
  } else if (entityType) {
    rows = await db.all(
      `SELECT id, entity_type, entity_id, doc_kind, filename, mime_type, size_bytes, uploaded_by, created_at
       FROM documents WHERE entity_type = ? ORDER BY id DESC`,
      entityType,
    )
  } else {
    rows = await db.all(
      `SELECT id, entity_type, entity_id, doc_kind, filename, mime_type, size_bytes, uploaded_by, created_at
       FROM documents ORDER BY id DESC LIMIT 100`,
    )
  }
  res.json(rows)
})

extensionsRouter.post('/documents', async (req, res) => {
  const { entity_type, entity_id, doc_kind, filename, mime_type, content_base64 } = req.body || {}
  if (!entity_type || !filename || !content_base64) {
    return res.status(400).json({ error: 'entity_type, filename, and file content are required.' })
  }
  const cleanMime = String(mime_type || 'application/octet-stream').toLowerCase()
  if (!ALLOWED_MIMES.has(cleanMime)) {
    return res.status(400).json({ error: 'Allowed file types: PDF, PNG, JPG, WEBP, or CSV.' })
  }
  const rawBase64 = String(content_base64).includes(',')
    ? String(content_base64).split(',').pop()
    : String(content_base64)
  const buf = Buffer.from(rawBase64, 'base64')
  if (buf.length === 0 || buf.length > MAX_FILE_BYTES) {
    return res.status(400).json({ error: 'File must be between 1 byte and 5 MB.' })
  }
  const safeName = pathSafe(filename)
  const info = await db.run(
    `INSERT INTO documents (entity_type, entity_id, doc_kind, filename, mime_type, size_bytes, content_base64, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    String(entity_type).trim(),
    entity_id ? Number(entity_id) : null,
    String(doc_kind || 'other').trim(),
    safeName,
    cleanMime,
    buf.length,
    rawBase64,
    req.user.name,
  )
  const row = await db.get(
    `SELECT id, entity_type, entity_id, doc_kind, filename, mime_type, size_bytes, uploaded_by, created_at
     FROM documents WHERE id = ?`,
    info.lastInsertRowid,
  )
  res.status(201).json(row)
})

extensionsRouter.get('/documents/:id/download', async (req, res) => {
  const doc = await db.get('SELECT * FROM documents WHERE id = ?', Number(req.params.id))
  if (!doc) return res.status(404).json({ error: 'Document not found.' })
  const buf = Buffer.from(doc.content_base64, 'base64')
  res.setHeader('Content-Type', doc.mime_type)
  res.setHeader('Content-Disposition', `inline; filename="${doc.filename.replaceAll('"', '')}"`)
  res.setHeader('Content-Length', String(buf.length))
  res.send(buf)
})

extensionsRouter.delete('/documents/:id', async (req, res) => {
  const result = await db.run('DELETE FROM documents WHERE id = ?', Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Document not found.' })
  res.json({ ok: true })
})

function pathSafe(name) {
  return String(name).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) || 'document'
}

// ---------------------------------------------------------------------------
// 2. Customer / Vendor KYC Onboarding Module
// ---------------------------------------------------------------------------
extensionsRouter.get('/onboarding', async (req, res) => {
  const status = String(req.query.status || 'all')
  const rows = await db.all('SELECT * FROM parties ORDER BY id DESC')
  const docs = await db.all(
    `SELECT id, entity_id, doc_kind, filename, mime_type, size_bytes, created_at
     FROM documents WHERE entity_type = 'party_kyc' ORDER BY id DESC`,
  )
  const docsByParty = new Map()
  for (const d of docs) {
    if (!docsByParty.has(d.entity_id)) docsByParty.set(d.entity_id, [])
    docsByParty.get(d.entity_id).push(d)
  }

  const counts = { all: rows.length, approved: 0, pending: 0, in_review: 0, rejected: 0 }
  for (const r of rows) counts[r.approval_status] = (counts[r.approval_status] || 0) + 1

  const enriched = rows
    .filter((r) => status === 'all' || r.approval_status === status)
    .map((r) => ({ ...r, documents: docsByParty.get(r.id) || [] }))
  res.json({ data: enriched, counts })
})

extensionsRouter.post('/onboarding', async (req, res) => {
  const b = req.body || {}
  const name = String(b.name || '').trim()
  const city = String(b.city || '').trim()
  const state = String(b.state || '').trim()
  const gstin = String(b.gstin || '').trim().toUpperCase()
  const pan = String(b.pan || '').trim().toUpperCase()
  const ifsc = String(b.bank_ifsc || '').trim().toUpperCase()

  if (!name || !city || !state) {
    return res.status(400).json({ error: 'Legal business name, city, and state are required.' })
  }
  if (gstin && !GSTIN_RE.test(gstin)) {
    return res.status(400).json({ error: 'Invalid GSTIN format (expected 15 chars, e.g. 27AABCM1234F1Z5).' })
  }
  if (pan && !PAN_RE.test(pan)) {
    return res.status(400).json({ error: 'Invalid PAN format (expected 10 chars, e.g. AABCM1234F).' })
  }
  if (ifsc && !IFSC_RE.test(ifsc)) {
    return res.status(400).json({ error: 'Invalid IFSC format (expected 11 chars, e.g. HDFC0001234).' })
  }

  const info = await db.run(
    `INSERT INTO parties (
      name, trade_name, type, approval_status, gstin, pan, udyam_number, distribution_type,
      contact_person, phone, email, city, state, address, credit_limit, outstanding_balance,
      payment_terms, bank_account_name, bank_account_number, bank_ifsc, bank_name, bank_branch, kyc_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
    name,
    String(b.trade_name || '').trim() || null,
    ['buyer', 'supplier', 'both'].includes(b.type) ? b.type : 'both',
    ['pending', 'in_review', 'approved'].includes(b.approval_status) ? b.approval_status : 'pending',
    gstin || null,
    pan || null,
    String(b.udyam_number || '').trim().toUpperCase() || null,
    String(b.distribution_type || 'Wholesaler').trim(),
    String(b.contact_person || '').trim() || null,
    String(b.phone || '').trim() || null,
    String(b.email || '').trim() || null,
    city,
    state,
    String(b.address || '').trim() || null,
    Number(b.credit_limit || 2500000),
    String(b.payment_terms || 'Net 15').trim(),
    String(b.bank_account_name || '').trim() || null,
    String(b.bank_account_number || '').trim() || null,
    ifsc || null,
    String(b.bank_name || '').trim() || null,
    String(b.bank_branch || '').trim() || null,
    String(b.kyc_notes || '').trim() || null,
  )
  await logIntegration('onboarding', 'submitted', 'ok', `KYC application submitted for ${name}.`, req.user.name)
  res.status(201).json(await db.get('SELECT * FROM parties WHERE id = ?', info.lastInsertRowid))
})

extensionsRouter.patch('/onboarding/:id/status', async (req, res) => {
  const id = Number(req.params.id)
  const approvalStatus = String(req.body?.approval_status || '')
  if (!['pending', 'in_review', 'approved', 'rejected'].includes(approvalStatus)) {
    return res.status(400).json({ error: 'Invalid approval status.' })
  }
  const existing = await db.get('SELECT * FROM parties WHERE id = ?', id)
  if (!existing) return res.status(404).json({ error: 'Party not found.' })
  const kycNotes = req.body?.kyc_notes !== undefined ? String(req.body.kyc_notes).trim() : existing.kyc_notes
  await db.run('UPDATE parties SET approval_status = ?, kyc_notes = ? WHERE id = ?', approvalStatus, kycNotes, id)
  await logIntegration('onboarding', `status_${approvalStatus}`, 'ok', `${existing.name} moved to ${approvalStatus}.`, req.user.name)
  res.json(await db.get('SELECT * FROM parties WHERE id = ?', id))
})

// ---------------------------------------------------------------------------
// 3. Company Bank Accounts Master
// ---------------------------------------------------------------------------
extensionsRouter.get('/bank-accounts', async (_req, res) => {
  res.json(await db.all('SELECT * FROM bank_accounts ORDER BY is_default DESC, id DESC'))
})

extensionsRouter.post('/bank-accounts', async (req, res) => {
  const { account_name, bank_name, account_number, ifsc, branch, account_type, is_default, zoho_account_id } = req.body || {}
  const cleanIfsc = String(ifsc || '').trim().toUpperCase()
  if (!account_name || !bank_name || !account_number || !cleanIfsc) {
    return res.status(400).json({ error: 'Account name, bank name, account number, and IFSC are required.' })
  }
  if (!IFSC_RE.test(cleanIfsc)) {
    return res.status(400).json({ error: 'Invalid IFSC code format (e.g. HDFC0001234).' })
  }
  try {
    if (is_default) await db.run('UPDATE bank_accounts SET is_default = 0')
    const info = await db.run(
      `INSERT INTO bank_accounts (account_name, bank_name, account_number, ifsc, branch, account_type, is_default, zoho_account_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      String(account_name).trim(),
      String(bank_name).trim(),
      String(account_number).trim(),
      cleanIfsc,
      String(branch || '').trim() || null,
      String(account_type || 'Current').trim(),
      is_default ? 1 : 0,
      String(zoho_account_id || '').trim() || null,
    )
    res.status(201).json(await db.get('SELECT * FROM bank_accounts WHERE id = ?', info.lastInsertRowid))
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ error: 'Account number already registered.' })
    throw err
  }
})

extensionsRouter.delete('/bank-accounts/:id', async (req, res) => {
  const result = await db.run('DELETE FROM bank_accounts WHERE id = ?', Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Bank account not found.' })
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// 4. Vendor Payments Execution & Bulk Bank Payout CSV Batch
// ---------------------------------------------------------------------------
extensionsRouter.get('/vendor-payments', async (_req, res) => {
  const rows = await db.all(`
    SELECT vp.*, p.name AS vendor_name, p.bank_account_number AS vendor_acct, p.bank_ifsc AS vendor_ifsc,
           p.bank_name AS vendor_bank, ba.bank_name AS source_bank, ba.account_number AS source_acct
    FROM vendor_payments vp
    JOIN parties p ON p.id = vp.party_id
    LEFT JOIN bank_accounts ba ON ba.id = vp.bank_account_id
    ORDER BY vp.payment_date DESC, vp.id DESC
  `)
  res.json(rows)
})

extensionsRouter.post('/vendor-payments', async (req, res) => {
  const b = req.body || {}
  const party = await db.get('SELECT * FROM parties WHERE id = ?', Number(b.party_id))
  if (!party) return res.status(400).json({ error: 'Please select a valid vendor.' })
  const gross = Number(b.gross_amount || b.net_paid || 0)
  const tds = Math.max(0, Number(b.tds_amount || 0))
  const netPaid = b.net_paid !== undefined ? Number(b.net_paid) : Math.max(0, gross - tds)
  if (!(netPaid > 0)) return res.status(400).json({ error: 'Net paid amount must be greater than 0.' })

  const payoutNo = await nextSeq('vendor_payments', 'payout_number', 'VP-2026-')
  const payDate = b.payment_date || new Date().toISOString().slice(0, 10)
  const mode = ['NEFT', 'RTGS', 'IMPS', 'UPI', 'Cheque'].includes(b.payment_mode) ? b.payment_mode : 'NEFT'
  const status = ['initiated', 'processed', 'failed'].includes(b.status) ? b.status : 'processed'

  const info = await db.run(
    `INSERT INTO vendor_payments (
      payout_number, payment_request_id, party_id, purchase_bill_no, payment_date,
      payment_mode, bank_account_id, utr_number, gross_amount, tds_amount, net_paid,
      status, remarks, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    payoutNo,
    b.payment_request_id ? Number(b.payment_request_id) : null,
    party.id,
    String(b.purchase_bill_no || '').trim() || null,
    payDate,
    mode,
    b.bank_account_id ? Number(b.bank_account_id) : null,
    String(b.utr_number || '').trim() || null,
    gross,
    tds,
    netPaid,
    status,
    String(b.remarks || '').trim() || null,
    req.user.name,
  )

  // Auto-mark linked Payment Request processed & save UTR
  if (b.payment_request_id) {
    await db.run(
      `UPDATE payment_requests
       SET tab_status = ?, payout_mode = ?, bank_account_id = ?, utr_number = ?, approved_by = ?, updated_at = datetime('now')
       WHERE id = ?`,
      status === 'processed' ? 'processed' : 'initiated',
      mode,
      b.bank_account_id ? Number(b.bank_account_id) : null,
      String(b.utr_number || '').trim() || null,
      req.user.name,
      Number(b.payment_request_id),
    )
  }

  // Auto-apply payout to linked Purchase Bill
  if (b.purchase_bill_no && status === 'processed') {
    const bill = await db.get('SELECT * FROM purchase_bills WHERE bill_number = ?', String(b.purchase_bill_no).trim())
    if (bill) {
      const nextPaid = Math.min(Number(bill.total_amount), Number(bill.paid_amount || 0) + gross)
      const nextStatus = nextPaid >= Number(bill.total_amount) - 0.01 ? 'paid' : 'partially_paid'
      await db.run('UPDATE purchase_bills SET paid_amount = ?, status = ?, updated_by = ? WHERE id = ?', nextPaid, nextStatus, req.user.name, bill.id)
    }
  }

  // Also queue a bank withdrawal transaction if UTR provided
  if (b.utr_number && status === 'processed') {
    const ref = String(b.utr_number).trim()
    const exists = await db.get('SELECT id FROM bank_transactions WHERE reference_number = ?', ref)
    if (!exists) {
      await db.run(
        `INSERT INTO bank_transactions (txn_date, txn_type, amount, reference_number, description, invoices_bills, link_status)
         VALUES (?, 'withdrawal', ?, ?, ?, ?, 'linked')`,
        payDate,
        netPaid,
        ref,
        `${mode} payout to ${party.name} (${payoutNo})`,
        String(b.purchase_bill_no || payoutNo),
      )
    }
  }

  await logIntegration('payments', 'payout_recorded', 'ok', `${payoutNo} (${mode}) ₹${netPaid.toFixed(2)} to ${party.name}.`, req.user.name)
  res.status(201).json(await db.get('SELECT * FROM vendor_payments WHERE id = ?', info.lastInsertRowid))
})

extensionsRouter.get('/vendor-payments/export/bank-csv', async (_req, res) => {
  const rows = await db.all(`
    SELECT vp.*, p.name AS vendor_name, p.bank_account_name, p.bank_account_number, p.bank_ifsc, p.bank_name, p.email AS vendor_email
    FROM vendor_payments vp
    JOIN parties p ON p.id = vp.party_id
    ORDER BY vp.id DESC
  `)
  // Generic corporate banking NEFT/RTGS/IMPS bulk upload CSV
  const lines = ['Transaction Type,Beneficiary Name,Beneficiary Account Number,IFSC Code,Bank Name,Amount (INR),Payment Date,Customer Ref No,Bill / Remarks,Beneficiary Email']
  for (const r of rows) {
    lines.push([
      r.payment_mode,
      r.bank_account_name || r.vendor_name,
      r.bank_account_number || '',
      r.bank_ifsc || '',
      r.bank_name || '',
      Number(r.net_paid).toFixed(2),
      r.payment_date,
      r.payout_number,
      r.purchase_bill_no || r.remarks || '',
      r.vendor_email || '',
    ].map(csvEscape).join(','))
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="bank-bulk-payout-batch.csv"')
  res.send(lines.join('\n'))
})

extensionsRouter.delete('/vendor-payments/:id', async (req, res) => {
  const result = await db.run('DELETE FROM vendor_payments WHERE id = ?', Number(req.params.id))
  if (result.changes === 0) return res.status(404).json({ error: 'Payout not found.' })
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// 5. Bank Statement CSV Import & Auto-Matching
// ---------------------------------------------------------------------------
function parseCsvLine(line) {
  const out = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i += 1 }
      else inQ = !inQ
    } else if (ch === ',' && !inQ) {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

extensionsRouter.post('/bank/import-csv', async (req, res) => {
  const csvText = String(req.body?.csv || '').trim()
  if (!csvText) return res.status(400).json({ error: 'Paste or upload a bank statement CSV.' })
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return res.status(400).json({ error: 'CSV must contain a header row and at least one transaction.' })

  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase())
  const col = (names) => header.findIndex((h) => names.some((n) => h.includes(n)))
  const idxDate = col(['date'])
  const idxDesc = col(['desc', 'narration', 'particular', 'remark'])
  const idxRef = col(['ref', 'utr', 'chq', 'cheque', 'id'])
  const idxDebit = col(['debit', 'withdraw', 'dr'])
  const idxCredit = col(['credit', 'deposit', 'cr'])
  const idxAmount = col(['amount'])

  const openInvoices = await db.all('SELECT invoice_number, total_amount, paid_amount FROM invoices')
  const openBills = await db.all('SELECT bill_number, total_amount, paid_amount FROM purchase_bills')

  let imported = 0
  let skipped = 0
  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i])
    if (cells.length < 2) continue
    const rawDate = idxDate >= 0 ? cells[idxDate] : new Date().toISOString().slice(0, 10)
    const desc = idxDesc >= 0 ? cells[idxDesc] : cells.join(' ').slice(0, 120)
    const ref = (idxRef >= 0 && cells[idxRef]) ? cells[idxRef] : `IMP-${crypto.createHash('sha1').update(`${rawDate}|${desc}|${i}`).digest('hex').slice(0, 10).toUpperCase()}`

    const debit = idxDebit >= 0 ? Number(String(cells[idxDebit] || '').replace(/[^0-9.-]/g, '')) || 0 : 0
    const credit = idxCredit >= 0 ? Number(String(cells[idxCredit] || '').replace(/[^0-9.-]/g, '')) || 0 : 0
    const singleAmt = idxAmount >= 0 ? Number(String(cells[idxAmount] || '').replace(/[^0-9.-]/g, '')) || 0 : 0

    let txnType = 'deposit'
    let amount = 0
    if (credit > 0) { txnType = 'deposit'; amount = credit }
    else if (debit > 0) { txnType = 'withdrawal'; amount = debit }
    else if (singleAmt !== 0) { txnType = singleAmt >= 0 ? 'deposit' : 'withdrawal'; amount = Math.abs(singleAmt) }
    if (!(amount > 0)) continue

    // Try auto-matching invoice or bill reference mentioned in narration
    let matchedDoc = ''
    for (const inv of openInvoices) {
      if (desc.toUpperCase().includes(inv.invoice_number.toUpperCase())) {
        matchedDoc = inv.invoice_number
        break
      }
    }
    if (!matchedDoc) {
      for (const bill of openBills) {
        if (desc.toUpperCase().includes(bill.bill_number.toUpperCase())) {
          matchedDoc = bill.bill_number
          break
        }
      }
    }

    try {
      await db.run(
        `INSERT INTO bank_transactions (txn_date, txn_type, amount, reference_number, description, invoices_bills, link_status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        rawDate.slice(0, 10),
        txnType,
        amount,
        ref,
        desc,
        matchedDoc,
        matchedDoc ? 'review' : 'unlinked',
      )
      imported += 1
    } catch (err) {
      if (isUniqueViolation(err)) skipped += 1
      else throw err
    }
  }

  await logIntegration('bank_feed', 'csv_import', 'ok', `Imported ${imported} bank txns (${skipped} duplicates skipped).`, req.user.name)
  res.json({ ok: true, imported, skipped })
})

// ---------------------------------------------------------------------------
// 6. Zoho Books Mapping, Export CSV & Live API Hook
// ---------------------------------------------------------------------------
extensionsRouter.get('/zoho/mappings', async (_req, res) => {
  res.json(await db.all('SELECT * FROM zoho_mappings ORDER BY id DESC'))
})

extensionsRouter.post('/zoho/mappings', async (req, res) => {
  const { entity_type, local_id, local_label, zoho_id, zoho_name } = req.body || {}
  if (!entity_type || !local_label || !zoho_id) {
    return res.status(400).json({ error: 'Entity type, Naitya Portal label, and Zoho Books ID are required.' })
  }
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
  const info = await db.run(
    `INSERT INTO zoho_mappings (entity_type, local_id, local_label, zoho_id, zoho_name, sync_status, last_synced_at)
     VALUES (?, ?, ?, ?, ?, 'mapped', ?)`,
    String(entity_type).trim(),
    local_id ? String(local_id) : null,
    String(local_label).trim(),
    String(zoho_id).trim(),
    String(zoho_name || '').trim() || null,
    now,
  )

  // Mirror mapped Zoho ID directly onto the corresponding operational record if known
  if (local_id && entity_type === 'contact') {
    await db.run('UPDATE parties SET zoho_contact_id = ? WHERE id = ?', String(zoho_id).trim(), Number(local_id))
  } else if (local_id && entity_type === 'item') {
    await db.run('UPDATE skus SET zoho_item_id = ? WHERE id = ?', String(zoho_id).trim(), Number(local_id))
  } else if (local_id && entity_type === 'bill') {
    await db.run('UPDATE purchase_bills SET zoho_bill_id = ? WHERE id = ?', String(zoho_id).trim(), Number(local_id))
  } else if (local_id && entity_type === 'invoice') {
    await db.run('UPDATE invoices SET zoho_invoice_id = ? WHERE id = ?', String(zoho_id).trim(), Number(local_id))
  }

  await logIntegration('zoho_books', 'mapping_saved', 'ok', `Mapped ${entity_type} "${local_label}" → Zoho ID ${zoho_id}.`, req.user.name)
  res.status(201).json(await db.get('SELECT * FROM zoho_mappings WHERE id = ?', info.lastInsertRowid))
})

extensionsRouter.delete('/zoho/mappings/:id', async (req, res) => {
  await db.run('DELETE FROM zoho_mappings WHERE id = ?', Number(req.params.id))
  res.json({ ok: true })
})

extensionsRouter.get('/zoho/export/:entity', async (req, res) => {
  const entity = String(req.params.entity)
  let lines = []
  let filename = `zoho-${entity}.csv`

  if (entity === 'contacts') {
    const rows = await db.all('SELECT * FROM parties ORDER BY id ASC')
    lines = ['Display Name,Company Name,Contact Type,GST Identification Number (GSTIN),PAN Number,EmailID,Phone,Billing Address,Billing City,Billing State,Payment Terms,Zoho Contact ID']
    for (const r of rows) {
      lines.push([r.name, r.name, r.type === 'supplier' ? 'vendor' : 'customer', r.gstin || '', r.pan || '', r.email || '', r.phone || '', r.address || '', r.city, r.state, r.payment_terms, r.zoho_contact_id || ''].map(csvEscape).join(','))
    }
  } else if (entity === 'items') {
    const rows = await db.all('SELECT * FROM skus ORDER BY id ASC')
    lines = ['Item Name,SKU,HSN/SAC,Rate,Unit,Tax Name,Description,Zoho Item ID']
    for (const r of rows) {
      lines.push([r.name, r.code, r.hsn_code, r.unit_rate, r.unit, `GST${r.gst_rate}`, r.grade || '', r.zoho_item_id || ''].map(csvEscape).join(','))
    }
  } else if (entity === 'bills') {
    const rows = await db.all('SELECT b.*, p.name AS vendor_name, p.gstin FROM purchase_bills b JOIN parties p ON p.id = b.party_id ORDER BY b.id DESC')
    lines = ['Bill Number,Bill Date,Vendor Name,GSTIN,Purchase Order,SubTotal,Tax Amount,TDS Amount,Total,Balance Due,Status,Zoho Bill ID']
    for (const r of rows) {
      lines.push([r.vendor_invoice_no || r.bill_number, r.bill_date, r.vendor_name, r.gstin || '', r.po_number || '', r.taxable_amount || r.total_amount, r.gst_amount || 0, r.tds_amount || 0, r.total_amount, Math.max(0, Number(r.total_amount) - Number(r.paid_amount)), r.status, r.zoho_bill_id || ''].map(csvEscape).join(','))
    }
  } else if (entity === 'invoices') {
    const rows = await db.all('SELECT i.*, p.name AS customer_name, p.gstin, po.po_number FROM invoices i JOIN parties p ON p.id = i.party_id LEFT JOIN purchase_orders po ON po.id = i.po_id ORDER BY i.id DESC')
    lines = ['Invoice Number,Invoice Date,Due Date,Customer Name,GSTIN,PO Reference,SubTotal,Tax Total,Total,Balance,Status,Zoho Invoice ID']
    for (const r of rows) {
      lines.push([r.invoice_number, r.issue_date, r.due_date, r.customer_name, r.gstin || '', r.po_number || '', r.subtotal, r.tax_amount, r.total_amount, Math.max(0, Number(r.total_amount) - Number(r.paid_amount)), r.status, r.zoho_invoice_id || ''].map(csvEscape).join(','))
    }
  } else if (entity === 'payments') {
    const rows = await db.all('SELECT vp.*, p.name AS vendor_name FROM vendor_payments vp JOIN parties p ON p.id = vp.party_id ORDER BY vp.id DESC')
    lines = ['Payment Number,Date,Vendor Name,Bill Number,Payment Mode,Reference Number,Gross Amount,TDS Amount,Amount Paid,Status,Zoho Payment ID']
    for (const r of rows) {
      lines.push([r.payout_number, r.payment_date, r.vendor_name, r.purchase_bill_no || '', r.payment_mode, r.utr_number || '', r.gross_amount, r.tds_amount, r.net_paid, r.status, r.zoho_payment_id || ''].map(csvEscape).join(','))
    }
  } else {
    return res.status(400).json({ error: 'Unknown Zoho export entity.' })
  }

  await logIntegration('zoho_books', `export_${entity}`, 'ok', `Exported ${Math.max(0, lines.length - 1)} ${entity} rows in Zoho Books CSV format.`, req.user.name)
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.send(lines.join('\n'))
})

extensionsRouter.post('/zoho/test-connection', async (req, res) => {
  const token = process.env.ZOHO_ACCESS_TOKEN
  const orgId = process.env.ZOHO_ORG_ID
  const apiBase = process.env.ZOHO_API_BASE || 'https://www.zohoapis.in/books/v3'
  if (!token || !orgId) {
    await logIntegration('zoho_books', 'test_connection', 'warn', 'Credentials not set in env (using CSV export/mapping mode).', req.user.name)
    return res.json({
      connected: false,
      mode: 'csv_mapping',
      message: 'Set ZOHO_ACCESS_TOKEN and ZOHO_ORG_ID in Render Environment to enable live API sync. CSV Import/Export and ID mapping work right now.',
    })
  }
  try {
    const r = await fetch(`${apiBase}/organizations/${encodeURIComponent(orgId)}`, {
      headers: { Authorization: `Zoho-oauthtoken ${token}` },
    })
    const ok = r.ok
    await logIntegration('zoho_books', 'test_connection', ok ? 'ok' : 'error', `Zoho API responded HTTP ${r.status}.`, req.user.name)
    res.json({ connected: ok, mode: 'live_api', status: r.status, message: ok ? 'Connected to Zoho Books API!' : `Zoho API returned HTTP ${r.status}` })
  } catch (err) {
    await logIntegration('zoho_books', 'test_connection', 'error', err.message, req.user.name)
    res.status(502).json({ connected: false, mode: 'live_api', message: err.message })
  }
})

// ---------------------------------------------------------------------------
// 7. Integrations & Free/Secure Vendor Stack Directory + Slack Webhook Test
// ---------------------------------------------------------------------------
extensionsRouter.get('/integrations/overview', async (_req, res) => {
  const logs = await db.all('SELECT * FROM integration_logs ORDER BY id DESC LIMIT 40')
  const bankAccounts = await db.all('SELECT COUNT(*) AS count FROM bank_accounts')
  const mappings = await db.all('SELECT COUNT(*) AS count FROM zoho_mappings')
  const docs = await db.all('SELECT COUNT(*) AS count FROM documents')

  const slackConfigured = Boolean(process.env.SLACK_WEBHOOK_URL)
  const twilioConfigured = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER)
  const zohoConfigured = Boolean(process.env.ZOHO_ACCESS_TOKEN && process.env.ZOHO_ORG_ID)
  const s3Configured = Boolean(process.env.S3_BUCKET && process.env.S3_ENDPOINT)
  const gcpConfigured = Boolean(process.env.GOOGLE_CLOUD_PROJECT)
  const mongoConfigured = Boolean(process.env.MONGODB_URI)
  const whatsappConfigured = Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_TOKEN)

  const categories = [
    {
      header: 'Cloud Hosting & Infrastructure',
      items: [
        { vendor: 'Render', requestedFor: 'Live Web App Hosting (Active)', alternative: 'Free tier active (this app)', status: 'active', envVars: 'PORT, NODE_ENV' },
        { vendor: 'AWS (S3 / Compute)', requestedFor: 'Cloud hosting and storage for Naitya Portal', alternative: 'Cloudflare R2 (10 GB free S3-compatible) + Postgres BLOB active', status: s3Configured ? 'connected' : 'ready', envVars: 'S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID' },
        { vendor: 'Google Cloud', requestedFor: 'Cloud infrastructure, hosting and analytics', alternative: 'Cloud Run free tier / GA4', status: gcpConfigured ? 'connected' : 'optional', envVars: 'GOOGLE_CLOUD_PROJECT' },
        { vendor: 'OVH Tech', requestedFor: 'Cloud hosting', alternative: 'Self-host via included Dockerfile', status: 'ready', envVars: 'Dockerfile included' },
      ],
    },
    {
      header: 'Databases & Secrets Management',
      items: [
        { vendor: 'PostgreSQL (Neon)', requestedFor: 'Primary persistent cloud database (Active)', alternative: 'Neon Free Tier (live right now)', status: dbEngine === 'postgres' ? 'active' : 'ready', envVars: 'DATABASE_URL' },
        { vendor: 'MongoDB', requestedFor: 'Database hosting and management', alternative: 'MongoDB Atlas M0 free tier (optional)', status: mongoConfigured ? 'connected' : 'optional', envVars: 'MONGODB_URI' },
        { vendor: 'Doppler', requestedFor: 'Application secrets management', alternative: 'Render Environment Groups / Infisical (open-source)', status: 'active', envVars: 'SESSION_SECRET, DATABASE_URL' },
      ],
    },
    {
      header: 'Accounting, ERP & Internal Tools',
      items: [
        { vendor: 'Zoho Books', requestedFor: 'Accounting, GST bills, invoices & payment mapping', alternative: 'Built-in Zoho Mapping + CSV Export + Live API', status: zohoConfigured ? 'connected' : 'ready', envVars: 'ZOHO_ACCESS_TOKEN, ZOHO_ORG_ID', href: '/integrations/zoho' },
        { vendor: 'Frappe Technologies', requestedFor: 'Frappe / ERPNext open-source ERP services', alternative: 'ERPNext REST connector via API key', status: 'optional', envVars: 'FRAPPE_URL, FRAPPE_API_KEY' },
        { vendor: 'Retool', requestedFor: 'Internal tools development', alternative: 'Appsmith / Budibase (open-source self-hosted)', status: 'optional', envVars: 'Connect via REST API + Bearer token' },
      ],
    },
    {
      header: 'Communication, OTP & Messaging',
      items: [
        { vendor: 'Twilio', requestedFor: 'Messaging and OTP services', alternative: 'Set Twilio env vars or MSG91 (India DLT)', status: twilioConfigured ? 'connected' : 'ready', envVars: 'TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER' },
        { vendor: 'Clare.Ai (WhatsApp)', requestedFor: 'WhatsApp Business API', alternative: 'Meta WhatsApp Cloud API (free service tier)', status: whatsappConfigured ? 'connected' : 'optional', envVars: 'WHATSAPP_API_URL, WHATSAPP_API_TOKEN' },
        { vendor: 'Slack', requestedFor: 'Team communication & PO/PR alerts', alternative: 'Free Slack Incoming Webhook (live tester below)', status: slackConfigured ? 'connected' : 'ready', envVars: 'SLACK_WEBHOOK_URL' },
      ],
    },
    {
      header: 'Docs, Design & Project Management',
      items: [
        { vendor: 'Atlassian (Jira, Confluence)', requestedFor: 'Project management & wiki', alternative: 'Plane / Linear free tier + workspace links in Deal Settings', status: 'optional', envVars: 'Configure link in Deal Settings' },
        { vendor: 'Coda', requestedFor: 'Documentation and collaboration', alternative: 'Notion / Outline (open-source)', status: 'optional', envVars: 'Configure link in Deal Settings' },
        { vendor: 'Figma', requestedFor: 'UI/UX design', alternative: 'Penpot (open-source) / Figma free tier', status: 'optional', envVars: 'Configure link in Deal Settings' },
      ],
    },
  ]

  res.json({
    dbEngine,
    stats: {
      bankAccounts: Number(bankAccounts[0]?.count || 0),
      zohoMappings: Number(mappings[0]?.count || 0),
      documents: Number(docs[0]?.count || 0),
    },
    categories,
    logs,
    slackConfigured,
    twilioConfigured,
    zohoConfigured,
  })
})

extensionsRouter.post('/integrations/slack/test', async (req, res) => {
  const url = process.env.SLACK_WEBHOOK_URL
  const text = String(req.body?.message || `Naitya Portal alert test by ${req.user.name}`).trim()
  if (!url) {
    await logIntegration('slack', 'test_alert', 'warn', 'SLACK_WEBHOOK_URL not configured in env.', req.user.name)
    return res.json({ sent: false, message: 'Add SLACK_WEBHOOK_URL in Render Environment to send live Slack alerts.' })
  }
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    await logIntegration('slack', 'test_alert', r.ok ? 'ok' : 'error', `Slack webhook HTTP ${r.status}.`, req.user.name)
    res.json({ sent: r.ok, status: r.status, message: r.ok ? 'Slack test alert sent!' : `Slack returned HTTP ${r.status}` })
  } catch (err) {
    res.status(502).json({ sent: false, message: err.message })
  }
})
