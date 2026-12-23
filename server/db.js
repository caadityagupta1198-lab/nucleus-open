import crypto from 'node:crypto'
import dns from 'node:dns'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

// Avoid Node 22 Happy Eyeballs (250ms per-address timeout) + IPv6 ENETUNREACH
// when connecting from Render to cross-region or cold-starting Neon/Supabase Postgres.
dns.setDefaultResultOrder('ipv4first')
if (typeof net.setDefaultAutoSelectFamily === 'function') {
  net.setDefaultAutoSelectFamily(false)
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const isPostgres = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim())
export const dbEngine = isPostgres ? 'postgres' : 'sqlite'

let pgPool = null
let sqliteDb = null

function sanitizePgConnectionString(raw) {
  try {
    const u = new URL(raw)
    u.searchParams.delete('sslmode')
    u.searchParams.delete('channel_binding')
    return { url: u.toString(), host: u.hostname, port: u.port || '5432' }
  } catch {
    return { url: raw, host: 'unknown', port: '5432' }
  }
}

if (isPostgres) {
  const rawConn = process.env.DATABASE_URL.trim()
  const isLocal = /localhost|127\.0\.0\.1/.test(rawConn) || process.env.PGSSLMODE === 'disable'
  const { url, host, port } = sanitizePgConnectionString(rawConn)
  console.log(`[DB] Configured PostgreSQL target: ${host}:${port} (ssl=${!isLocal})`)
  pgPool = new pg.Pool({
    connectionString: url,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: Number(process.env.PG_POOL_MAX || 10),
    connectionTimeoutMillis: 30000,
    idleTimeoutMillis: 30000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  })
} else {
  const { DatabaseSync } = await import('node:sqlite')
  const dbPath = process.env.DATABASE_PATH
    ? path.resolve(process.env.DATABASE_PATH)
    : path.resolve(__dirname, '../data/nucleus.db')
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  sqliteDb = new DatabaseSync(dbPath)
  sqliteDb.exec('PRAGMA journal_mode = WAL;')
  sqliteDb.exec('PRAGMA foreign_keys = ON;')
}

/**
 * Translate SQLite-flavored SQL into PostgreSQL-compatible SQL.
 * Replaces `?` placeholders outside single-quoted string literals with `$1, $2, ...`.
 */
export function translateSqlForPg(sql) {
  let out = sql
    .replaceAll("datetime('now')", "to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')")
    .replace(/GROUP_CONCAT\(([^,]+),\s*'([^']*)'\)/gi, "STRING_AGG($1, '$2')")

  let result = ''
  let paramIndex = 1
  let inSingleQuote = false
  for (let i = 0; i < out.length; i += 1) {
    const ch = out[i]
    if (ch === "'") {
      if (inSingleQuote && out[i + 1] === "'") {
        result += "''"
        i += 1
        continue
      }
      inSingleQuote = !inSingleQuote
      result += ch
      continue
    }
    if (ch === '?' && !inSingleQuote) {
      result += `$${paramIndex}`
      paramIndex += 1
      continue
    }
    result += ch
  }
  return result
}

function shouldReturnId(sql) {
  const m = sql.trim().match(/^INSERT\s+INTO\s+(\w+)/i)
  if (!m) return false
  const table = m[1].toLowerCase()
  if (table === 'settings' || table === 'sessions') return false
  if (/\bRETURNING\b/i.test(sql) || /\bON\s+CONFLICT\b/i.test(sql)) return false
  return true
}

export function isUniqueViolation(err) {
  if (!err) return false
  if (err.code === '23505') return true
  return String(err.message || '').includes('UNIQUE')
}

export const db = {
  isPostgres,
  engine: dbEngine,

  async get(sql, ...params) {
    if (isPostgres) {
      const res = await pgPool.query(translateSqlForPg(sql), params)
      return res.rows[0]
    }
    return sqliteDb.prepare(sql).get(...params)
  },

  async all(sql, ...params) {
    if (isPostgres) {
      const res = await pgPool.query(translateSqlForPg(sql), params)
      return res.rows
    }
    return sqliteDb.prepare(sql).all(...params)
  },

  async run(sql, ...params) {
    if (isPostgres) {
      let pgSql = translateSqlForPg(sql)
      const wantId = shouldReturnId(pgSql)
      if (wantId) pgSql = `${pgSql.replace(/;\s*$/, '')} RETURNING id`
      const res = await pgPool.query(pgSql, params)
      return {
        changes: res.rowCount ?? 0,
        lastInsertRowid: wantId && res.rows[0] ? Number(res.rows[0].id) : undefined,
      }
    }
    const info = sqliteDb.prepare(sql).run(...params)
    return {
      changes: Number(info.changes ?? 0),
      lastInsertRowid: info.lastInsertRowid !== undefined ? Number(info.lastInsertRowid) : undefined,
    }
  },

  async exec(sql) {
    if (isPostgres) {
      await pgPool.query(sql)
      return
    }
    sqliteDb.exec(sql)
  },
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false
  const [salt, keyHex] = storedHash.split(':')
  const derived = crypto.scryptSync(password, salt, 64)
  const keyBuf = Buffer.from(keyHex, 'hex')
  if (derived.length !== keyBuf.length) return false
  return crypto.timingSafeEqual(derived, keyBuf)
}

async function ensureColumn(table, column, sqliteDef, pgDef) {
  if (isPostgres) {
    await pgPool.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${pgDef || sqliteDef};`)
    return
  }
  const cols = sqliteDb.prepare(`PRAGMA table_info(${table})`).all()
  if (!cols.some((c) => c.name === column)) {
    sqliteDb.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${sqliteDef};`)
  }
}

const PG_SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT UNIQUE,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'Accounts',
    company TEXT NOT NULL DEFAULT 'Nucleus Agro Foods Pvt. Ltd.',
    avatar_initials TEXT NOT NULL DEFAULT 'NU',
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS otp_codes (
    id SERIAL PRIMARY KEY,
    phone TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS parties (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('buyer', 'supplier', 'both')),
    approval_status TEXT NOT NULL DEFAULT 'approved'
      CHECK (approval_status IN ('approved', 'pending', 'in_review', 'rejected')),
    gstin TEXT,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    address TEXT,
    credit_limit DOUBLE PRECISION NOT NULL DEFAULT 2500000,
    outstanding_balance DOUBLE PRECISION NOT NULL DEFAULT 0,
    payment_terms TEXT NOT NULL DEFAULT 'Net 15',
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS skus (
    id SERIAL PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    hsn_code TEXT NOT NULL,
    grade TEXT,
    unit TEXT NOT NULL DEFAULT 'MT',
    unit_rate DOUBLE PRECISION NOT NULL,
    gst_rate DOUBLE PRECISION NOT NULL DEFAULT 5,
    stock_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
    reorder_level DOUBLE PRECISION NOT NULL DEFAULT 20,
    warehouse TEXT NOT NULL DEFAULT 'Main Warehouse',
    updated_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS purchase_orders (
    id SERIAL PRIMARY KEY,
    po_number TEXT UNIQUE NOT NULL,
    customer_po_number TEXT,
    party_id INTEGER NOT NULL REFERENCES parties(id),
    owner_name TEXT NOT NULL DEFAULT 'Operations',
    order_date TEXT NOT NULL,
    expiry_date TEXT,
    delivery_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'approved'
      CHECK (status IN ('draft', 'pending_approval', 'approved', 'confirmed', 'in_transit', 'delivered', 'cancelled')),
    deal_type TEXT NOT NULL DEFAULT 'Direct'
      CHECK (deal_type IN ('Direct', 'Reverse Auction', 'Contract')),
    delivery_type TEXT NOT NULL DEFAULT 'FOR',
    payment_terms TEXT NOT NULL DEFAULT 'Net 15',
    bill_to TEXT,
    ship_to TEXT,
    delivery_location TEXT NOT NULL,
    subtotal DOUBLE PRECISION NOT NULL DEFAULT 0,
    tax_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
    dispatched_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
    files_count INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
    updated_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS purchase_order_items (
    id SERIAL PRIMARY KEY,
    po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    sku_id INTEGER REFERENCES skus(id),
    sku_name TEXT NOT NULL,
    category TEXT NOT NULL,
    hsn_code TEXT,
    spec TEXT,
    qty DOUBLE PRECISION NOT NULL,
    unit TEXT NOT NULL DEFAULT 'MT',
    unit_rate DOUBLE PRECISION NOT NULL,
    gst_rate DOUBLE PRECISION NOT NULL DEFAULT 5,
    taxable_amount DOUBLE PRECISION NOT NULL,
    tax_amount DOUBLE PRECISION NOT NULL,
    line_total DOUBLE PRECISION NOT NULL
  );

  CREATE TABLE IF NOT EXISTS po_activities (
    id SERIAL PRIMARY KEY,
    po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id SERIAL PRIMARY KEY,
    invoice_number TEXT UNIQUE NOT NULL,
    po_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
    party_id INTEGER NOT NULL REFERENCES parties(id),
    issue_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    subtotal DOUBLE PRECISION NOT NULL DEFAULT 0,
    tax_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    paid_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'unpaid'
      CHECK (status IN ('unpaid', 'partial', 'paid', 'overdue')),
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS shipments (
    id SERIAL PRIMARY KEY,
    challan_number TEXT UNIQUE NOT NULL,
    po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    vehicle_number TEXT NOT NULL,
    transporter TEXT,
    driver_name TEXT,
    driver_phone TEXT,
    qty_dispatched DOUBLE PRECISION NOT NULL,
    unit TEXT NOT NULL DEFAULT 'MT',
    dispatch_date TEXT NOT NULL,
    eta_date TEXT NOT NULL,
    origin TEXT,
    destination TEXT,
    status TEXT NOT NULL DEFAULT 'loading'
      CHECK (status IN ('loading', 'in_transit', 'delivered')),
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS auctions (
    id SERIAL PRIMARY KEY,
    rfq_number TEXT UNIQUE NOT NULL,
    sku_id INTEGER REFERENCES skus(id),
    commodity_name TEXT NOT NULL,
    category TEXT NOT NULL,
    qty DOUBLE PRECISION NOT NULL,
    unit TEXT NOT NULL DEFAULT 'MT',
    ceiling_rate DOUBLE PRECISION NOT NULL,
    delivery_location TEXT NOT NULL,
    closes_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'live'
      CHECK (status IN ('live', 'awarded', 'closed')),
    awarded_po_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS auction_bids (
    id SERIAL PRIMARY KEY,
    auction_id INTEGER NOT NULL REFERENCES auctions(id) ON DELETE CASCADE,
    party_id INTEGER NOT NULL REFERENCES parties(id),
    bid_rate DOUBLE PRECISION NOT NULL,
    lead_days INTEGER NOT NULL DEFAULT 5,
    note TEXT,
    is_awarded INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id SERIAL PRIMARY KEY,
    po_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
    party_name TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    sender_role TEXT NOT NULL DEFAULT 'internal',
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS purchase_bills (
    id SERIAL PRIMARY KEY,
    bill_number TEXT UNIQUE NOT NULL,
    bill_date TEXT NOT NULL,
    due_in_days INTEGER NOT NULL DEFAULT 5,
    party_id INTEGER NOT NULL REFERENCES parties(id),
    status TEXT NOT NULL DEFAULT 'active'
      CHECK (status IN ('active', 'partially_paid', 'paid', 'overdue')),
    total_amount DOUBLE PRECISION NOT NULL,
    paid_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    added_by TEXT NOT NULL,
    updated_by TEXT,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS payment_requests (
    id SERIAL PRIMARY KEY,
    request_id TEXT UNIQUE NOT NULL,
    requested_on TEXT NOT NULL,
    requested_by TEXT NOT NULL,
    party_id INTEGER NOT NULL REFERENCES parties(id),
    purchase_bill_no TEXT,
    net_amount DOUBLE PRECISION NOT NULL,
    applied_credits DOUBLE PRECISION NOT NULL DEFAULT 0,
    vendor_advance DOUBLE PRECISION NOT NULL DEFAULT 0,
    remarks TEXT,
    approved_by TEXT,
    tab_status TEXT NOT NULL DEFAULT 'pending'
      CHECK (tab_status IN ('pending', 'sent_for_approval', 'approved', 'partially_approved', 'rejected', 'cancelled', 'initiated', 'processed', 'on_hold')),
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
    updated_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS bank_transactions (
    id SERIAL PRIMARY KEY,
    txn_date TEXT NOT NULL,
    txn_type TEXT NOT NULL CHECK (txn_type IN ('deposit', 'withdrawal')),
    amount DOUBLE PRECISION NOT NULL,
    reference_number TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL,
    invoices_bills TEXT,
    link_status TEXT NOT NULL DEFAULT 'linked'
      CHECK (link_status IN ('unlinked', 'review', 'linked', 'ignored')),
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS customer_payments (
    id SERIAL PRIMARY KEY,
    payment_date TEXT NOT NULL,
    payment_number TEXT UNIQUE NOT NULL,
    party_id INTEGER NOT NULL REFERENCES parties(id),
    reference_number TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'not_reconciled'
      CHECK (status IN ('not_reconciled', 'reconciled')),
    invoice_number TEXT,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );
`

const SQLITE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT UNIQUE,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'Accounts',
    company TEXT NOT NULL DEFAULT 'Nucleus Agro Foods Pvt. Ltd.',
    avatar_initials TEXT NOT NULL DEFAULT 'NU',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS otp_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS parties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('buyer', 'supplier', 'both')),
    approval_status TEXT NOT NULL DEFAULT 'approved'
      CHECK (approval_status IN ('approved', 'pending', 'in_review', 'rejected')),
    gstin TEXT,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    address TEXT,
    credit_limit REAL NOT NULL DEFAULT 2500000,
    outstanding_balance REAL NOT NULL DEFAULT 0,
    payment_terms TEXT NOT NULL DEFAULT 'Net 15',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS skus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    hsn_code TEXT NOT NULL,
    grade TEXT,
    unit TEXT NOT NULL DEFAULT 'MT',
    unit_rate REAL NOT NULL,
    gst_rate REAL NOT NULL DEFAULT 5,
    stock_qty REAL NOT NULL DEFAULT 0,
    reorder_level REAL NOT NULL DEFAULT 20,
    warehouse TEXT NOT NULL DEFAULT 'Main Warehouse',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_number TEXT UNIQUE NOT NULL,
    customer_po_number TEXT,
    party_id INTEGER NOT NULL,
    owner_name TEXT NOT NULL DEFAULT 'Operations',
    order_date TEXT NOT NULL,
    expiry_date TEXT,
    delivery_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'approved'
      CHECK (status IN ('draft', 'pending_approval', 'approved', 'confirmed', 'in_transit', 'delivered', 'cancelled')),
    deal_type TEXT NOT NULL DEFAULT 'Direct'
      CHECK (deal_type IN ('Direct', 'Reverse Auction', 'Contract')),
    delivery_type TEXT NOT NULL DEFAULT 'FOR',
    payment_terms TEXT NOT NULL DEFAULT 'Net 15',
    bill_to TEXT,
    ship_to TEXT,
    delivery_location TEXT NOT NULL,
    subtotal REAL NOT NULL DEFAULT 0,
    tax_amount REAL NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    total_qty REAL NOT NULL DEFAULT 0,
    dispatched_qty REAL NOT NULL DEFAULT 0,
    files_count INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (party_id) REFERENCES parties(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS purchase_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_id INTEGER NOT NULL,
    sku_id INTEGER,
    sku_name TEXT NOT NULL,
    category TEXT NOT NULL,
    hsn_code TEXT,
    spec TEXT,
    qty REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'MT',
    unit_rate REAL NOT NULL,
    gst_rate REAL NOT NULL DEFAULT 5,
    taxable_amount REAL NOT NULL,
    tax_amount REAL NOT NULL,
    line_total REAL NOT NULL,
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (sku_id) REFERENCES skus(id)
  );

  CREATE TABLE IF NOT EXISTS po_activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_id INTEGER NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT UNIQUE NOT NULL,
    po_id INTEGER,
    party_id INTEGER NOT NULL,
    issue_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    subtotal REAL NOT NULL DEFAULT 0,
    tax_amount REAL NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    paid_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'unpaid'
      CHECK (status IN ('unpaid', 'partial', 'paid', 'overdue')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE SET NULL,
    FOREIGN KEY (party_id) REFERENCES parties(id)
  );

  CREATE TABLE IF NOT EXISTS shipments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challan_number TEXT UNIQUE NOT NULL,
    po_id INTEGER NOT NULL,
    vehicle_number TEXT NOT NULL,
    transporter TEXT,
    driver_name TEXT,
    driver_phone TEXT,
    qty_dispatched REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'MT',
    dispatch_date TEXT NOT NULL,
    eta_date TEXT NOT NULL,
    origin TEXT,
    destination TEXT,
    status TEXT NOT NULL DEFAULT 'loading'
      CHECK (status IN ('loading', 'in_transit', 'delivered')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS auctions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rfq_number TEXT UNIQUE NOT NULL,
    sku_id INTEGER,
    commodity_name TEXT NOT NULL,
    category TEXT NOT NULL,
    qty REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'MT',
    ceiling_rate REAL NOT NULL,
    delivery_location TEXT NOT NULL,
    closes_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'live'
      CHECK (status IN ('live', 'awarded', 'closed')),
    awarded_po_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (sku_id) REFERENCES skus(id),
    FOREIGN KEY (awarded_po_id) REFERENCES purchase_orders(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS auction_bids (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    auction_id INTEGER NOT NULL,
    party_id INTEGER NOT NULL,
    bid_rate REAL NOT NULL,
    lead_days INTEGER NOT NULL DEFAULT 5,
    note TEXT,
    is_awarded INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (auction_id) REFERENCES auctions(id) ON DELETE CASCADE,
    FOREIGN KEY (party_id) REFERENCES parties(id)
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_id INTEGER,
    party_name TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    sender_role TEXT NOT NULL DEFAULT 'internal',
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS purchase_bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_number TEXT UNIQUE NOT NULL,
    bill_date TEXT NOT NULL,
    due_in_days INTEGER NOT NULL DEFAULT 5,
    party_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active'
      CHECK (status IN ('active', 'partially_paid', 'paid', 'overdue')),
    total_amount REAL NOT NULL,
    paid_amount REAL NOT NULL DEFAULT 0,
    added_by TEXT NOT NULL,
    updated_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (party_id) REFERENCES parties(id)
  );

  CREATE TABLE IF NOT EXISTS payment_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT UNIQUE NOT NULL,
    requested_on TEXT NOT NULL,
    requested_by TEXT NOT NULL,
    party_id INTEGER NOT NULL,
    purchase_bill_no TEXT,
    net_amount REAL NOT NULL,
    applied_credits REAL NOT NULL DEFAULT 0,
    vendor_advance REAL NOT NULL DEFAULT 0,
    remarks TEXT,
    approved_by TEXT,
    tab_status TEXT NOT NULL DEFAULT 'pending'
      CHECK (tab_status IN ('pending', 'sent_for_approval', 'approved', 'partially_approved', 'rejected', 'cancelled', 'initiated', 'processed', 'on_hold')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (party_id) REFERENCES parties(id)
  );

  CREATE TABLE IF NOT EXISTS bank_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    txn_date TEXT NOT NULL,
    txn_type TEXT NOT NULL CHECK (txn_type IN ('deposit', 'withdrawal')),
    amount REAL NOT NULL,
    reference_number TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL,
    invoices_bills TEXT,
    link_status TEXT NOT NULL DEFAULT 'linked'
      CHECK (link_status IN ('unlinked', 'review', 'linked', 'ignored')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS customer_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payment_date TEXT NOT NULL,
    payment_number TEXT UNIQUE NOT NULL,
    party_id INTEGER NOT NULL,
    reference_number TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'not_reconciled'
      CHECK (status IN ('not_reconciled', 'reconciled')),
    invoice_number TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (party_id) REFERENCES parties(id)
  );
`

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const PG_EXTRA_SCHEMA = `
  CREATE TABLE IF NOT EXISTS documents (
    id SERIAL PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    doc_kind TEXT NOT NULL DEFAULT 'other',
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    content_base64 TEXT NOT NULL,
    uploaded_by TEXT,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS bank_accounts (
    id SERIAL PRIMARY KEY,
    account_name TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    account_number TEXT UNIQUE NOT NULL,
    ifsc TEXT NOT NULL,
    branch TEXT,
    account_type TEXT NOT NULL DEFAULT 'Current',
    is_default INTEGER NOT NULL DEFAULT 0,
    zoho_account_id TEXT,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS vendor_payments (
    id SERIAL PRIMARY KEY,
    payout_number TEXT UNIQUE NOT NULL,
    payment_request_id INTEGER,
    party_id INTEGER NOT NULL REFERENCES parties(id),
    purchase_bill_no TEXT,
    payment_date TEXT NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'NEFT',
    bank_account_id INTEGER,
    utr_number TEXT,
    gross_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    tds_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    net_paid DOUBLE PRECISION NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'processed',
    zoho_payment_id TEXT,
    remarks TEXT,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS zoho_mappings (
    id SERIAL PRIMARY KEY,
    entity_type TEXT NOT NULL,
    local_id TEXT,
    local_label TEXT NOT NULL,
    zoho_id TEXT NOT NULL,
    zoho_name TEXT,
    sync_status TEXT NOT NULL DEFAULT 'mapped',
    last_synced_at TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );

  CREATE TABLE IF NOT EXISTS integration_logs (
    id SERIAL PRIMARY KEY,
    provider TEXT NOT NULL,
    action TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ok',
    summary TEXT NOT NULL,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
  );
`

const SQLITE_EXTRA_SCHEMA = `
  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    doc_kind TEXT NOT NULL DEFAULT 'other',
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    content_base64 TEXT NOT NULL,
    uploaded_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bank_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_name TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    account_number TEXT UNIQUE NOT NULL,
    ifsc TEXT NOT NULL,
    branch TEXT,
    account_type TEXT NOT NULL DEFAULT 'Current',
    is_default INTEGER NOT NULL DEFAULT 0,
    zoho_account_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS vendor_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payout_number TEXT UNIQUE NOT NULL,
    payment_request_id INTEGER,
    party_id INTEGER NOT NULL,
    purchase_bill_no TEXT,
    payment_date TEXT NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'NEFT',
    bank_account_id INTEGER,
    utr_number TEXT,
    gross_amount REAL NOT NULL DEFAULT 0,
    tds_amount REAL NOT NULL DEFAULT 0,
    net_paid REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'processed',
    zoho_payment_id TEXT,
    remarks TEXT,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (party_id) REFERENCES parties(id)
  );

  CREATE TABLE IF NOT EXISTS zoho_mappings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    local_id TEXT,
    local_label TEXT NOT NULL,
    zoho_id TEXT NOT NULL,
    zoho_name TEXT,
    sync_status TEXT NOT NULL DEFAULT 'mapped',
    last_synced_at TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS integration_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT NOT NULL,
    action TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ok',
    summary TEXT NOT NULL,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`

export async function initDb() {
  if (isPostgres) {
    const maxAttempts = 5
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        console.log(`[DB] Connecting to PostgreSQL (attempt ${attempt}/${maxAttempts})...`)
        await db.exec(PG_SCHEMA)
        await db.exec(PG_EXTRA_SCHEMA)
        console.log('[DB] PostgreSQL schema ready.')
        break
      } catch (err) {
        if (attempt === maxAttempts) throw err
        const delayMs = attempt * 2500
        console.warn(`[DB] Attempt ${attempt} failed (${err.code || err.message}). Retrying in ${delayMs}ms...`)
        await sleep(delayMs)
      }
    }
  } else {
    await db.exec(SQLITE_SCHEMA)
    await db.exec(SQLITE_EXTRA_SCHEMA)
  }

  // Payment Requests forward migrations
  await ensureColumn('payment_requests', 'vendor_advance', 'REAL NOT NULL DEFAULT 0', 'DOUBLE PRECISION NOT NULL DEFAULT 0')
  await ensureColumn('payment_requests', 'remarks', 'TEXT', 'TEXT')
  await ensureColumn('payment_requests', 'approved_by', 'TEXT', 'TEXT')
  await ensureColumn('payment_requests', 'updated_at', "TEXT NOT NULL DEFAULT ''", "TEXT NOT NULL DEFAULT ''")
  await ensureColumn('payment_requests', 'payout_mode', 'TEXT', 'TEXT')
  await ensureColumn('payment_requests', 'bank_account_id', 'INTEGER', 'INTEGER')
  await ensureColumn('payment_requests', 'utr_number', 'TEXT', 'TEXT')

  // Parties Onboarding KYC, Bank & Zoho forward migrations
  await ensureColumn('parties', 'trade_name', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'pan', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'udyam_number', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'distribution_type', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'bank_account_name', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'bank_account_number', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'bank_ifsc', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'bank_name', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'bank_branch', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'kyc_notes', 'TEXT', 'TEXT')
  await ensureColumn('parties', 'zoho_contact_id', 'TEXT', 'TEXT')

  // Purchase Bills GST/TDS/Document upload/Zoho forward migrations
  await ensureColumn('purchase_bills', 'vendor_invoice_no', 'TEXT', 'TEXT')
  await ensureColumn('purchase_bills', 'po_number', 'TEXT', 'TEXT')
  await ensureColumn('purchase_bills', 'taxable_amount', 'REAL NOT NULL DEFAULT 0', 'DOUBLE PRECISION NOT NULL DEFAULT 0')
  await ensureColumn('purchase_bills', 'gst_rate', 'REAL NOT NULL DEFAULT 0', 'DOUBLE PRECISION NOT NULL DEFAULT 0')
  await ensureColumn('purchase_bills', 'gst_amount', 'REAL NOT NULL DEFAULT 0', 'DOUBLE PRECISION NOT NULL DEFAULT 0')
  await ensureColumn('purchase_bills', 'tds_rate', 'REAL NOT NULL DEFAULT 0', 'DOUBLE PRECISION NOT NULL DEFAULT 0')
  await ensureColumn('purchase_bills', 'tds_amount', 'REAL NOT NULL DEFAULT 0', 'DOUBLE PRECISION NOT NULL DEFAULT 0')
  await ensureColumn('purchase_bills', 'remarks', 'TEXT', 'TEXT')
  await ensureColumn('purchase_bills', 'document_id', 'INTEGER', 'INTEGER')
  await ensureColumn('purchase_bills', 'zoho_bill_id', 'TEXT', 'TEXT')

  // Zoho mapping IDs on Invoices & SKUs
  await ensureColumn('invoices', 'zoho_invoice_id', 'TEXT', 'TEXT')
  await ensureColumn('skus', 'zoho_item_id', 'TEXT', 'TEXT')

  await ensureBaseSetup()

  if (process.env.SEED_DEMO_DATA === 'true') {
    await seedDemoDataIfEmpty()
  }
}

export async function getOperationalCounts() {
  const tables = [
    'parties',
    'skus',
    'purchase_orders',
    'invoices',
    'shipments',
    'auctions',
    'purchase_bills',
    'payment_requests',
    'vendor_payments',
    'bank_transactions',
    'customer_payments',
    'documents',
    'conversations',
  ]
  const counts = {}
  let total = 0
  for (const t of tables) {
    const row = await db.get(`SELECT COUNT(*) AS count FROM ${t}`)
    const c = Number(row?.count || 0)
    counts[t] = c
    total += c
  }
  return { counts, total }
}

export async function clearAllOperationalData() {
  const tables = [
    'po_activities',
    'purchase_order_items',
    'shipments',
    'invoices',
    'conversations',
    'auction_bids',
    'auctions',
    'vendor_payments',
    'payment_requests',
    'purchase_bills',
    'customer_payments',
    'bank_transactions',
    'documents',
    'zoho_mappings',
    'integration_logs',
    'purchase_orders',
    'skus',
    'parties',
  ]
  if (isPostgres) {
    await pgPool.query(`TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY CASCADE;`)
  } else {
    sqliteDb.exec('PRAGMA foreign_keys = OFF;')
    for (const t of tables) {
      sqliteDb.exec(`DELETE FROM ${t};`)
      sqliteDb.exec(`DELETE FROM sqlite_sequence WHERE name = '${t}';`)
    }
    sqliteDb.exec('PRAGMA foreign_keys = ON;')
  }
  return getOperationalCounts()
}

async function ensureBaseSetup() {
  const userRow = await db.get('SELECT COUNT(*) AS count FROM users')
  if (Number(userRow?.count || 0) === 0) {
    const adminEmail = process.env.ADMIN_EMAIL || 'demo@nucleus-open.local'
    const adminPassword = process.env.ADMIN_PASSWORD || 'nucleus123'
    const adminName = process.env.ADMIN_NAME || 'Aarav Sharma'
    const adminPhone = process.env.ADMIN_PHONE || '9876543210'
    const initials = adminName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || 'NU'

    await db.run(
      `INSERT INTO users (name, email, phone, password_hash, role, company, avatar_initials)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      adminName,
      adminEmail,
      adminPhone,
      hashPassword(adminPassword),
      'Accounts',
      process.env.COMPANY_NAME || 'Nucleus Open',
      initials,
    )
  }

  const settingRow = await db.get('SELECT COUNT(*) AS count FROM settings')
  if (Number(settingRow?.count || 0) === 0) {
    const defaultSettings = {
      company_name: process.env.COMPANY_NAME || 'Your Company Pvt. Ltd.',
      company_gstin: '',
      company_address: '',
      po_prefix: 'PO-2026-',
      invoice_prefix: 'INV-2026-',
      pr_prefix: 'PR-',
      bill_prefix: 'PB/26-27/',
      payment_prefix: 'CP/26-27/',
      default_payment_terms: 'Net 15',
      default_gst_rate: '5',
      auto_approve_threshold: '500000',
      require_approval_above_threshold: 'true',
      allow_partial_dispatch: 'true',
      currency: 'INR',
    }
    for (const [k, v] of Object.entries(defaultSettings)) {
      await db.run('INSERT INTO settings (key, value) VALUES (?, ?)', k, v)
    }
  }
}

async function seedDemoDataIfEmpty() {
  const existing = await db.get('SELECT COUNT(*) AS count FROM parties')
  if (Number(existing?.count || 0) > 0) return

  const demoUser = await db.get('SELECT id FROM users ORDER BY id ASC LIMIT 1')
  const demoUserId = demoUser ? demoUser.id : null

  const partyRes = await db.run(
    `INSERT INTO parties (name, type, approval_status, gstin, contact_person, phone, email, city, state, address, credit_limit, outstanding_balance, payment_terms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    'Suruchi Dairy Foods LLP', 'buyer', 'approved', '27AADCS1924K1Z2', 'Rajesh Patil', '9820112233',
    'procurement@suruchidairy.example', 'Pune', 'Maharashtra', 'MIDC Chakan Phase II, Pune 410501', 4500000, 0, 'Net 15',
  )
  const partyId = partyRes.lastInsertRowid

  const skuRes = await db.run(
    `INSERT INTO skus (code, name, category, hsn_code, grade, unit, unit_rate, gst_rate, stock_qty, reorder_level, warehouse)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    'SKU-SUGAR-M30', 'Sugar M-30 Crystal', 'Sweeteners', '17019990', 'ICUMSA <100 · 50kg PP bags', 'MT', 39600, 5, 340, 80, 'Pune Depot',
  )
  const skuId = skuRes.lastInsertRowid

  const poRes = await db.run(
    `INSERT INTO purchase_orders (
      po_number, customer_po_number, party_id, owner_name, order_date, expiry_date, delivery_date,
      status, deal_type, delivery_type, payment_terms, bill_to, ship_to, delivery_location,
      subtotal, tax_amount, total_amount, total_qty, dispatched_qty, files_count, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    'PO-2026-0001', 'CUST-PO-1001', partyId, 'Operations', '2026-12-22', '2027-01-15', '2027-01-10',
    'approved', 'Direct', 'FOR', 'Net 15', 'MIDC Chakan Phase II, Pune 410501', 'MIDC Chakan Phase II, Pune 410501',
    'MIDC Chakan Phase II, Pune 410501', 1584000, 79200, 1663200, 40, 0, 1, 'Sample demo PO.', demoUserId,
  )
  await db.run(
    `INSERT INTO purchase_order_items (po_id, sku_id, sku_name, category, hsn_code, spec, qty, unit, unit_rate, gst_rate, taxable_amount, tax_amount, line_total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    poRes.lastInsertRowid, skuId, 'Sugar M-30 Crystal', 'Sweeteners', '17019990', 'ICUMSA <100', 40, 'MT', 39600, 5, 1584000, 79200, 1663200,
  )
  await db.run('INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)', poRes.lastInsertRowid, 'System', 'created', 'Seeded sample PO.')
}
