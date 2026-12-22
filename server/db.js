import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.resolve(__dirname, '../data/nucleus.db')

fs.mkdirSync(path.dirname(dbPath), { recursive: true })

export const db = new DatabaseSync(dbPath)
db.exec('PRAGMA journal_mode = WAL;')
db.exec('PRAGMA foreign_keys = ON;')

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

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      password_hash TEXT,
      role TEXT NOT NULL DEFAULT 'Accounts',
      company TEXT NOT NULL DEFAULT 'Nucleus Agro Foods Pvt. Ltd.',
      avatar_initials TEXT NOT NULL DEFAULT 'AG',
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
      warehouse TEXT NOT NULL DEFAULT 'Indore Central Silo',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_number TEXT UNIQUE NOT NULL,
      customer_po_number TEXT,
      party_id INTEGER NOT NULL,
      owner_name TEXT NOT NULL DEFAULT 'Anurag Upadhyay',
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
      tab_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (tab_status IN ('pending', 'sent_for_approval', 'approved', 'partially_approved', 'rejected', 'cancelled', 'initiated', 'processed', 'on_hold')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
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
  `)

  seedIfEmpty()
}

function seedIfEmpty() {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count
  if (userCount > 0) return

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, phone, password_hash, role, company, avatar_initials)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  const demoUser = insertUser.run(
    'Aarav Sharma',
    'demo@nucleus-open.local',
    '9876543210',
    hashPassword('nucleus123'),
    'Accounts',
    'Nucleus Agro Foods Pvt. Ltd.',
    'AS',
  )
  const demoUserId = Number(demoUser.lastInsertRowid)

  const defaultSettings = {
    company_name: 'Nucleus Agro Foods Pvt. Ltd.',
    company_gstin: '07AABCN4821F1Z5',
    company_address: 'Plot 14, Sector 44, Gurugram, Haryana 122003',
    po_prefix: 'PO-2026-',
    invoice_prefix: 'INV-2026-',
    default_payment_terms: 'Net 15',
    default_gst_rate: '5',
    auto_approve_threshold: '500000',
    require_approval_above_threshold: 'true',
    allow_partial_dispatch: 'true',
    currency: 'INR',
  }
  const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v)
  }

  const partiesData = [
    ['Suruchi Dairy Foods LLP', 'buyer', 'approved', '27AADCS1924K1Z2', 'Rajesh Patil', '9820112233', 'procurement@suruchidairy.example', 'Pune', 'Maharashtra', 'MIDC Chakan Phase II, Pune 410501', 4500000, 1280000, 'Net 15'],
    ['Grandeur Agrotech Pvt. Ltd.', 'both', 'approved', '06AAECG8841M1Z8', 'Ritu Bansal', '9811445566', 'orders@grandeuragro.example', 'Karnal', 'Haryana', 'GT Road Industrial Area, Karnal 132001', 6000000, 1945000, 'Net 30'],
    ['Shreyash Commotrade LLP', 'supplier', 'approved', '19ABKFS4420R1Z4', 'Shreyash Bhalotia', '9830778899', 'trade@shreyashcommo.example', 'Kolkata', 'West Bengal', 'Burrabazar Grain Market, Kolkata 700007', 5000000, 720000, 'Advance 25%'],
    ['Guru Ji Agro Mills', 'both', 'approved', '09AAFCG3190Q1Z1', 'Jitendra Ahuja', '9897223344', 'desk@gurujiagro.example', 'Agra', 'Uttar Pradesh', 'Nunhai Industrial Estate, Agra 282006', 3500000, 410000, 'Net 15'],
    ['Kaveri Flour & Grain Co.', 'buyer', 'approved', '29AABCK7741P1Z9', 'Suresh Rao', '9845667788', 'buy@kaverigrain.example', 'Bengaluru', 'Karnataka', 'APMC Yard Yeshwanthpur, Bengaluru 560022', 5500000, 1620000, 'Net 21'],
    ['Narmada Oilseeds Refinery', 'supplier', 'approved', '23AADCN5102L1Z7', 'Deepak Jain', '9826334455', 'sales@narmadaoil.example', 'Indore', 'Madhya Pradesh', 'Sanwer Road Sector E, Indore 452015', 7500000, 890000, 'LC 30 Days'],
    ['Deccan Pulses & Spices', 'supplier', 'in_review', '36AAEFD9081B1Z3', 'Ananya Reddy', '9849556677', 'supply@deccanpulses.example', 'Hyderabad', 'Telangana', 'Begum Bazar Commodity Hub, Hyderabad 500012', 4000000, 315000, 'Net 7'],
    ['Bharat Cold Chain Foods', 'buyer', 'pending', '24AAACB6123E1Z6', 'Manish Mehta', '9825119900', 'sourcing@bharatfoods.example', 'Ahmedabad', 'Gujarat', 'Naroda GIDC Phase IV, Ahmedabad 382330', 4200000, 980000, 'Net 15'],
    ['Sael Agri Commodities Ltd.', 'buyer', 'approved', '09ABHCS0922Q1ZT', 'Jasbir Singh', '9005092108', 'paddy@saelagri.example', 'Ghaziabad', 'Uttar Pradesh', 'NH-24 Logistics Hub, Ghaziabad 201009', 8000000, 1450000, 'Net 15'],
    ['Kisan Traders', 'supplier', 'approved', '10BQXPJ1676H1ZM', 'Dibya Jaiswal', '8299132474', 'desk@kisantraders.example', 'Patna', 'Bihar', 'Gulzarbagh Mandi, Patna 800007', 2800000, 290000, 'Net 7'],
  ]
  const insertParty = db.prepare(`
    INSERT INTO parties (name, type, approval_status, gstin, contact_person, phone, email, city, state, address, credit_limit, outstanding_balance, payment_terms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const partyIds = partiesData.map((row) => Number(insertParty.run(...row).lastInsertRowid))

  const skusData = [
    ['SKU-RICE-1121', '1121 Steam Basmati Rice', 'Grains & Rice', '10063020', 'Sortex 8.3mm · <12% moisture', 'MT', 84500, 5, 185, 40, 'Karnal Silo A'],
    ['SKU-WHEAT-MP', 'MP Sharbati Wheat', 'Grains & Rice', '10019910', 'FAQ Grade · Protein 12.5%', 'MT', 31200, 0, 420, 100, 'Indore Central Silo'],
    ['SKU-CHANA-DAL', 'Chana Dal Split (Bold)', 'Pulses & Dal', '07132000', 'Unpolished · 99% purity', 'MT', 72800, 5, 96, 25, 'Indore Central Silo'],
    ['SKU-TUR-DAL', 'Tur / Arhar Dal (Fatka)', 'Pulses & Dal', '07136000', 'Sortex · Low dust', 'MT', 118500, 5, 48, 20, 'Hyderabad Hub'],
    ['SKU-SOY-OIL', 'Refined Soybean Oil (Bulk)', 'Edible Oils', '15079010', 'Food Grade · Flexi/Tanker', 'MT', 106400, 5, 112, 30, 'Indore Refinery'],
    ['SKU-SUGAR-M30', 'Sugar M-30 Crystal', 'Sweeteners', '17019990', 'ICUMSA <100 · 50kg PP bags', 'MT', 39600, 5, 340, 80, 'Pune Depot'],
    ['SKU-MAIZE-YEL', 'Yellow Feed Maize', 'Grains & Rice', '10059000', 'Moisture <14% · Clean', 'MT', 23800, 0, 510, 120, 'Agra Godown B'],
    ['SKU-MUSTARD', 'Mustard Seed (42% Oil)', 'Oilseeds', '12075090', 'Lab verified oil content', 'MT', 58900, 5, 140, 35, 'Karnal Silo A'],
    ['SKU-ATTA-WH', 'Chakki Whole Wheat Atta', 'Flours', '11010000', '25kg commercial sacks', 'MT', 35400, 5, 220, 50, 'Agra Godown B'],
    ['SKU-BESAN-PR', 'Premium Gram Flour (Besan)', 'Flours', '11061000', 'Fine mesh · 50kg bags', 'MT', 81500, 5, 64, 15, 'Bengaluru Warehouse'],
  ]
  const insertSku = db.prepare(`
    INSERT INTO skus (code, name, category, hsn_code, grade, unit, unit_rate, gst_rate, stock_qty, reorder_level, warehouse)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const skuRows = skusData.map((row) => {
    const id = Number(insertSku.run(...row).lastInsertRowid)
    return { id, code: row[0], name: row[1], category: row[2], hsn_code: row[3], grade: row[4], unit: row[5], unit_rate: row[6], gst_rate: row[7] }
  })

  const posSeed = [
    {
      po_number: 'PO-2026-0148',
      customer_po_number: 'PO065287-1226PWL',
      party_idx: 0,
      owner_name: 'Anurag Upadhyay',
      order_date: '2026-12-19',
      expiry_date: '2026-12-30',
      delivery_date: '2026-12-28',
      status: 'approved',
      deal_type: 'Direct',
      delivery_type: 'FOR',
      payment_terms: 'Net 15',
      delivery_location: 'MIDC Chakan Phase II, Pune',
      dispatched_qty: 0,
      files_count: 7,
      notes: 'Moisture report required prior to gate entry. Deliver in 25kg stitched bags.',
      items: [
        { sku_idx: 5, qty: 40, unit_rate: 39200.5 },
        { sku_idx: 4, qty: 12, unit_rate: 105800.25 },
      ],
    },
    {
      po_number: 'PO-2026-0147',
      customer_po_number: '',
      party_idx: 1,
      owner_name: 'Rachit K Dogra',
      order_date: '2026-12-18',
      expiry_date: '2026-12-28',
      delivery_date: '2026-12-26',
      status: 'in_transit',
      deal_type: 'Reverse Auction',
      delivery_type: 'FOR',
      payment_terms: 'Net 30',
      delivery_location: 'GT Road Plant 2, Karnal',
      dispatched_qty: 28,
      files_count: 6,
      notes: 'Awarded via RFQ-2026-0041. E-way bill generated and attached with LR.',
      items: [
        { sku_idx: 0, qty: 28, unit_rate: 83900 },
        { sku_idx: 7, qty: 14, unit_rate: 58200 },
      ],
    },
    {
      po_number: 'PO-2026-0146',
      customer_po_number: '14698438',
      party_idx: 4,
      owner_name: 'Anurag Upadhyay',
      order_date: '2026-12-16',
      expiry_date: '2027-01-18',
      delivery_date: '2026-12-24',
      status: 'pending_approval',
      deal_type: 'Contract',
      delivery_type: 'FOR',
      payment_terms: 'Net 21',
      delivery_location: 'APMC Yard Yeshwanthpur, Bengaluru',
      dispatched_qty: 0,
      files_count: 3,
      notes: 'Q4 contract tranche #3. Awaiting finance credit clearance.',
      items: [
        { sku_idx: 1, qty: 65, unit_rate: 31000 },
        { sku_idx: 8, qty: 22, unit_rate: 35200 },
      ],
    },
    {
      po_number: 'PO-2026-0145',
      customer_po_number: '14714909',
      party_idx: 7,
      owner_name: 'Rachit K Dogra',
      order_date: '2026-12-14',
      expiry_date: '2027-01-15',
      delivery_date: '2026-12-21',
      status: 'delivered',
      deal_type: 'Direct',
      delivery_type: 'FOR',
      payment_terms: 'Net 15',
      delivery_location: 'Naroda GIDC Phase IV, Ahmedabad',
      dispatched_qty: 30,
      files_count: 6,
      notes: 'GRN confirmed by warehouse QC with zero shortage.',
      items: [
        { sku_idx: 2, qty: 18, unit_rate: 72400 },
        { sku_idx: 9, qty: 12, unit_rate: 81000 },
      ],
    },
    {
      po_number: 'PO-2026-0144',
      customer_po_number: '',
      party_idx: 3,
      owner_name: 'Tarun Singla',
      order_date: '2026-12-12',
      expiry_date: '',
      delivery_date: '2026-12-30',
      status: 'draft',
      deal_type: 'Direct',
      delivery_type: 'Ex-Factory',
      payment_terms: 'Net 15',
      delivery_location: 'Nunhai Industrial Estate, Agra',
      dispatched_qty: 0,
      files_count: 1,
      notes: 'Draft rate confirmation pending final lab assay.',
      items: [{ sku_idx: 6, qty: 80, unit_rate: 23500 }],
    },
    {
      po_number: 'PO-2026-0143',
      customer_po_number: '',
      party_idx: 5,
      owner_name: 'Rahul Gupta',
      order_date: '2026-12-10',
      expiry_date: '2026-12-28',
      delivery_date: '2026-12-19',
      status: 'in_transit',
      deal_type: 'Reverse Auction',
      delivery_type: 'FOR',
      payment_terms: 'LC 30 Days',
      delivery_location: 'Sanwer Road Depot, Indore',
      dispatched_qty: 16,
      files_count: 4,
      notes: 'Tanker 1 dispatched; Tanker 2 scheduled tomorrow morning.',
      items: [{ sku_idx: 4, qty: 24, unit_rate: 105200 }],
    },
    {
      po_number: 'PO-2026-0142',
      customer_po_number: '',
      party_idx: 6,
      owner_name: 'Anurag Upadhyay',
      order_date: '2026-12-08',
      expiry_date: '2026-12-20',
      delivery_date: '2026-12-15',
      status: 'delivered',
      deal_type: 'Direct',
      delivery_type: 'FOR',
      payment_terms: 'Net 7',
      delivery_location: 'Begum Bazar Hub, Hyderabad',
      dispatched_qty: 15,
      files_count: 5,
      notes: 'Completed on schedule. Invoice settled via RTGS.',
      items: [{ sku_idx: 3, qty: 15, unit_rate: 117900 }],
    },
    {
      po_number: 'PO-2026-0141',
      customer_po_number: 'SHC/26-27/814',
      party_idx: 2,
      owner_name: 'Rachit K Dogra',
      order_date: '2026-12-05',
      expiry_date: '2026-12-28',
      delivery_date: '2026-12-18',
      status: 'approved',
      deal_type: 'Contract',
      delivery_type: 'FOR',
      payment_terms: 'Advance 25%',
      delivery_location: 'Howrah Logistics Park, Kolkata',
      dispatched_qty: 0,
      files_count: 16,
      notes: '25% advance received. Packing list requested.',
      items: [
        { sku_idx: 0, qty: 20, unit_rate: 84200 },
        { sku_idx: 2, qty: 10, unit_rate: 72600 },
      ],
    },
    {
      po_number: 'PO-2026-0140',
      customer_po_number: '',
      party_idx: 0,
      owner_name: 'Anurag Upadhyay',
      order_date: '2026-11-28',
      expiry_date: '2026-12-15',
      delivery_date: '2026-12-09',
      status: 'delivered',
      deal_type: 'Direct',
      delivery_type: 'FOR',
      payment_terms: 'Net 15',
      delivery_location: 'MIDC Chakan Phase II, Pune',
      dispatched_qty: 55,
      files_count: 8,
      notes: 'Delivered in two full truck loads (FTL).',
      items: [{ sku_idx: 5, qty: 55, unit_rate: 39400 }],
    },
    {
      po_number: 'PO-2026-0139',
      customer_po_number: '',
      party_idx: 8,
      owner_name: 'Tarun Singla',
      order_date: '2026-11-22',
      expiry_date: '2026-12-02',
      delivery_date: '2026-12-02',
      status: 'cancelled',
      deal_type: 'Direct',
      delivery_type: 'FOR',
      payment_terms: 'Net 15',
      delivery_location: 'NH-24 Logistics Hub, Ghaziabad',
      dispatched_qty: 0,
      files_count: 2,
      notes: 'Cancelled by buyer due to revised spec requirements.',
      items: [{ sku_idx: 1, qty: 40, unit_rate: 31500 }],
    },
    {
      po_number: 'PO-2026-0138',
      customer_po_number: '',
      party_idx: 1,
      owner_name: 'Rachit K Dogra',
      order_date: '2026-11-18',
      expiry_date: '2026-11-30',
      delivery_date: '2026-11-27',
      status: 'approved',
      deal_type: 'Reverse Auction',
      delivery_type: 'FOR',
      payment_terms: 'Net 30',
      delivery_location: 'GT Road Plant 2, Karnal',
      dispatched_qty: 42,
      files_count: 9,
      notes: 'Spot reverse auction award. Quality bonus cleared.',
      items: [{ sku_idx: 7, qty: 42, unit_rate: 57900 }],
    },
    {
      po_number: 'PO-2026-0137',
      customer_po_number: 'BCF/PO/2026/09',
      party_idx: 7,
      owner_name: 'Anurag Upadhyay',
      order_date: '2026-12-20',
      expiry_date: '2027-01-10',
      delivery_date: '2027-01-03',
      status: 'pending_approval',
      deal_type: 'Direct',
      delivery_type: 'FOR',
      payment_terms: 'Net 15',
      delivery_location: 'Naroda GIDC Phase IV, Ahmedabad',
      dispatched_qty: 0,
      files_count: 2,
      notes: 'Requested early dispatch slot if vehicle is available.',
      items: [
        { sku_idx: 9, qty: 18, unit_rate: 81200 },
        { sku_idx: 3, qty: 8, unit_rate: 118200 },
      ],
    },
  ]

  const insertPo = db.prepare(`
    INSERT INTO purchase_orders (
      po_number, customer_po_number, party_id, owner_name, order_date, expiry_date, delivery_date,
      status, deal_type, delivery_type, payment_terms, bill_to, ship_to, delivery_location,
      subtotal, tax_amount, total_amount, total_qty, dispatched_qty, files_count, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertPoItem = db.prepare(`
    INSERT INTO purchase_order_items (
      po_id, sku_id, sku_name, category, hsn_code, spec, qty, unit,
      unit_rate, gst_rate, taxable_amount, tax_amount, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertActivity = db.prepare(`
    INSERT INTO po_activities (po_id, actor, action, detail, created_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  const poMap = new Map()
  for (const po of posSeed) {
    let subtotal = 0
    let taxAmount = 0
    let totalQty = 0
    const computedItems = po.items.map((it) => {
      const sku = skuRows[it.sku_idx]
      const taxable = it.qty * it.unit_rate
      const tax = taxable * (sku.gst_rate / 100)
      subtotal += taxable
      taxAmount += tax
      totalQty += it.qty
      return { sku, qty: it.qty, unit_rate: it.unit_rate, taxable, tax, total: taxable + tax }
    })
    const grandTotal = subtotal + taxAmount
    const addr = partiesData[po.party_idx][9]
    const res = insertPo.run(
      po.po_number,
      po.customer_po_number || null,
      partyIds[po.party_idx],
      po.owner_name,
      po.order_date,
      po.expiry_date || null,
      po.delivery_date,
      po.status,
      po.deal_type,
      po.delivery_type,
      po.payment_terms,
      addr,
      po.delivery_location,
      po.delivery_location,
      subtotal,
      taxAmount,
      grandTotal,
      totalQty,
      po.dispatched_qty,
      po.files_count,
      po.notes,
      demoUserId,
    )
    const poId = Number(res.lastInsertRowid)
    poMap.set(po.po_number, { id: poId, party_id: partyIds[po.party_idx], subtotal, taxAmount, grandTotal })

    for (const c of computedItems) {
      insertPoItem.run(poId, c.sku.id, c.sku.name, c.sku.category, c.sku.hsn_code, c.sku.grade, c.qty, c.sku.unit, c.unit_rate, c.sku.gst_rate, c.taxable, c.tax, c.total)
    }
    insertActivity.run(poId, po.owner_name, 'created', `Created ${po.po_number} (${po.delivery_type}) totaling ₹${grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}.`, `${po.order_date} 10:15:00`)
    if (po.status !== 'draft') {
      insertActivity.run(poId, 'System Workflow', 'status_changed', `Status transitioned to ${po.status.replace('_', ' ')}.`, `${po.order_date} 14:40:00`)
    }
  }

  // Invoices
  const insertInvoice = db.prepare(`
    INSERT INTO invoices (invoice_number, po_id, party_id, issue_date, due_date, subtotal, tax_amount, total_amount, paid_amount, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const invTargets = [
    ['INV-2026-0891', 'PO-2026-0145', '2026-12-16', '2026-12-31', 0.5, 'partial'],
    ['INV-2026-0890', 'PO-2026-0142', '2026-12-10', '2026-12-17', 1, 'paid'],
    ['INV-2026-0889', 'PO-2026-0140', '2026-12-01', '2026-12-16', 1, 'paid'],
    ['INV-2026-0888', 'PO-2026-0138', '2026-11-22', '2026-12-22', 0, 'overdue'],
    ['INV-2026-0887', 'PO-2026-0147', '2026-12-19', '2027-01-18', 0, 'unpaid'],
  ]
  for (const [invNo, poNo, issue, due, paidRatio, status] of invTargets) {
    const p = poMap.get(poNo)
    insertInvoice.run(invNo, p.id, p.party_id, issue, due, p.subtotal, p.taxAmount, p.grandTotal, Math.round(p.grandTotal * paidRatio), status)
  }

  // Shipments
  const insertShipment = db.prepare(`
    INSERT INTO shipments (challan_number, po_id, vehicle_number, transporter, driver_name, driver_phone, qty_dispatched, unit, dispatch_date, eta_date, origin, destination, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertShipment.run('CHN-2026-3041', poMap.get('PO-2026-0147').id, 'HR-45-C-8821', 'Kisan Express Logistics', 'Harpreet Singh', '9812033445', 28, 'MT', '2026-12-20', '2026-12-26', 'Karnal Silo A', 'GT Road Plant 2, Karnal', 'in_transit')
  insertShipment.run('CHN-2026-3040', poMap.get('PO-2026-0143').id, 'MP-09-HG-4410', 'Malwa Bulk Carriers', 'Vinod Verma', '9826077889', 16, 'MT', '2026-12-19', '2026-12-23', 'Indore Refinery', 'Sanwer Road Depot, Indore', 'in_transit')
  insertShipment.run('CHN-2026-3039', poMap.get('PO-2026-0145').id, 'GJ-01-BT-9914', 'VRL Freight Line', 'Ketan Patel', '9825044112', 30, 'MT', '2026-12-15', '2026-12-20', 'Indore Central Silo', 'Naroda GIDC Phase IV, Ahmedabad', 'delivered')
  insertShipment.run('CHN-2026-3038', poMap.get('PO-2026-0142').id, 'TS-09-UF-2108', 'Deccan Cargo Movers', 'Ramesh Naidu', '9849011223', 15, 'MT', '2026-12-09', '2026-12-14', 'Hyderabad Hub', 'Begum Bazar Hub, Hyderabad', 'delivered')

  // Reverse Auctions
  const insertAuction = db.prepare(`
    INSERT INTO auctions (rfq_number, sku_id, commodity_name, category, qty, unit, ceiling_rate, delivery_location, closes_at, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertBid = db.prepare(`
    INSERT INTO auction_bids (auction_id, party_id, bid_rate, lead_days, note, is_awarded)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  const auc1 = Number(insertAuction.run('RFQ-2026-0041', skuRows[0].id, '1121 Steam Basmati Rice', 'Grains & Rice', 35, 'MT', 86000, 'MIDC Chakan Phase II, Pune', '2026-12-24 18:00:00', 'live').lastInsertRowid)
  insertBid.run(auc1, partyIds[2], 84400, 5, 'Ex-Karnal ready stock, moisture 11.6%', 0)
  insertBid.run(auc1, partyIds[3], 83850, 4, 'Includes 25kg stitched PP bags', 0)
  insertBid.run(auc1, partyIds[1], 83200, 6, 'Lowest landed quote incl. loading', 0)

  const auc2 = Number(insertAuction.run('RFQ-2026-0040', skuRows[4].id, 'Refined Soybean Oil (Bulk)', 'Edible Oils', 20, 'MT', 108500, 'Naroda GIDC Phase IV, Ahmedabad', '2026-12-25 16:00:00', 'live').lastInsertRowid)
  insertBid.run(auc2, partyIds[5], 105100, 3, 'SS tanker ready for morning dispatch', 0)
  insertBid.run(auc2, partyIds[6], 106200, 5, 'Flexi-tank packed option available', 0)

  const auc3 = Number(insertAuction.run('RFQ-2026-0039', skuRows[2].id, 'Chana Dal Split (Bold)', 'Pulses & Dal', 25, 'MT', 74500, 'APMC Yard Yeshwanthpur, Bengaluru', '2026-12-26 17:00:00', 'live').lastInsertRowid)
  insertBid.run(auc3, partyIds[6], 72100, 5, 'Fresh crop, sortex clean', 0)
  insertBid.run(auc3, partyIds[2], 72950, 4, 'Immediate dispatch available', 0)

  // Purchase Bills (matching real Purchases -> Purchase Bills screen)
  const insertBill = db.prepare(`
    INSERT INTO purchase_bills (bill_number, bill_date, due_in_days, party_id, status, total_amount, paid_amount, added_by, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertBill.run('BR/26-27/3055', '2026-12-22', 6, partyIds[2], 'partially_paid', 388356.664, 150000, 'Tarun Singla', null)
  insertBill.run('KSC/2607/DS/1414', '2026-12-22', 6, partyIds[5], 'active', 18172086.258, 0, 'Rahul Gupta', 'Rahul Gupta')
  insertBill.run('SU51302627106871', '2026-12-21', 5, partyIds[3], 'active', 139831.70, 0, 'Rahul Gupta', null)
  insertBill.run('SU51302627106872', '2026-12-21', 5, partyIds[1], 'active', 982493.40, 0, 'Rahul Gupta', null)
  insertBill.run('ST/26-27/3020', '2026-12-21', 5, partyIds[9], 'partially_paid', 28952.94, 12000, 'Tarun Singla', null)
  insertBill.run('DP/26-27/1109', '2026-12-19', 2, partyIds[6], 'paid', 642810.00, 642810.00, 'Aarav Sharma', 'Aarav Sharma')

  // Payment Requests (matching Accounts -> Payment Requests screen)
  const insertPr = db.prepare(`
    INSERT INTO payment_requests (request_id, requested_on, requested_by, party_id, purchase_bill_no, net_amount, applied_credits, tab_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertPr.run('PR-20261222-0HD5', '2026-12-22 14:59', 'Tushar Gupta', partyIds[2], 'BR/26-27/3055', 1072329.902, 0, 'partially_approved')
  insertPr.run('PR-20261222-OAP1', '2026-12-22 14:58', 'Naman Pasricha', partyIds[5], 'KSC/2607/DS/1414', 1070541.367, 0, 'pending')
  insertPr.run('PR-20261222-RBRU', '2026-12-22 14:43', 'Rahul Gupta', partyIds[1], 'SU51302627106872', 9145837.997, 0, 'approved')
  insertPr.run('PR-20261222-IFKI', '2026-12-22 13:53', 'Tarun Singla', partyIds[9], 'ST/26-27/3020', 975146.60, 0, 'pending')
  insertPr.run('PR-20261222-ADAA', '2026-12-22 13:40', 'Tarun Singla', partyIds[6], 'DP/26-27/1109', 1523452.719, 0, 'processed')
  insertPr.run('PR-20261222-L8S1', '2026-12-22 13:40', 'Tarun Singla', partyIds[3], 'SU51302627106871', 76397.482, 0, 'rejected')

  // Bank Transactions (matching Accounts -> Transactions screen)
  const insertTxn = db.prepare(`
    INSERT INTO bank_transactions (txn_date, txn_type, amount, reference_number, description, invoices_bills, link_status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  insertTxn.run('2026-12-22', 'deposit', 1000000.00, 'SBINR52026122255243997', 'RTGS-SBINR52026122255243997-SURUCHI DAIRY FOODS', 'INV-2026-0891', 'linked')
  insertTxn.run('2026-12-22', 'deposit', 10656956.22, 'CMS6043760183', 'CMS/6043760183/GRANDEUR AGROTECH LTD', 'INV-2026-0889', 'linked')
  insertTxn.run('2026-12-18', 'withdrawal', 83246.00, 'AXISCN1571765801', 'AXISCN1571765801/Narmada Oilseeds Refinery', 'BR/26-27/3055', 'linked')
  insertTxn.run('2026-12-18', 'withdrawal', 84521.00, 'AXISCN1571766235', 'AXISCN1571766235/Guru Ji Agro Mills', 'SU51302627106871', 'review')
  insertTxn.run('2026-12-17', 'deposit', 450000.00, 'HDFCH01488791172', 'NEFT-Kaveri Flour & Grain Co. Advance', '', 'unlinked')

  // Customer Payments (matching Cashflow -> Customer Payments screen)
  const insertCp = db.prepare(`
    INSERT INTO customer_payments (payment_date, payment_number, party_id, reference_number, amount, status, invoice_number)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  insertCp.run('2026-12-22', 'CP/26-27/4512', partyIds[0], 'SBINR52026122255243997', 1000000, 'not_reconciled', null)
  insertCp.run('2026-12-22', 'CP/26-27/4511', partyIds[1], 'CMS6043760183', 10656956, 'not_reconciled', null)
  insertCp.run('2026-12-22', 'CP/26-27/4506', partyIds[4], 'HDFCH01488791172', 450000, 'reconciled', 'INV-2026-0890')
  insertCp.run('2026-12-21', 'CP/26-27/4502', partyIds[8], 'SBINR12026122155127301', 625000, 'not_reconciled', null)

  // Conversations
  const insertConv = db.prepare(`
    INSERT INTO conversations (po_id, party_name, sender_name, sender_role, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  insertConv.run(poMap.get('PO-2026-0148').id, 'Suruchi Dairy Foods LLP', 'Rajesh Patil', 'party', 'Please confirm whether the Sugar M-30 bags are batch-stamped with ICUMSA certification.', '2026-12-20 09:42:00')
  insertConv.run(poMap.get('PO-2026-0148').id, 'Suruchi Dairy Foods LLP', 'Aarav Sharma', 'internal', 'Confirmed — lab certificate attached to PO-2026-0148. Dispatch slot reserved for Dec 23.', '2026-12-20 10:05:00')
  insertConv.run(poMap.get('PO-2026-0147').id, 'Grandeur Agrotech Pvt. Ltd.', 'Ritu Bansal', 'party', 'Truck HR-45-C-8821 crossed Panipat toll. Sharing live ETA shortly.', '2026-12-21 15:18:00')
  insertConv.run(poMap.get('PO-2026-0146').id, 'Kaveri Flour & Grain Co.', 'Suresh Rao', 'party', 'Can we split the 65 MT Sharbati Wheat delivery across two weeks?', '2026-12-21 17:30:00')
}
