import crypto from 'node:crypto'
import { db } from './db.js'

const COOKIE_NAME = 'nucleus_session'
const SESSION_DAYS = 7

export async function createSession(userId, res) {
  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString()

  await db.run(
    'INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)',
    token,
    userId,
    expiresAt,
  )

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE === 'true',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: '/',
  })

  return token
}

export async function clearSession(req, res) {
  const token = extractToken(req)
  if (token) {
    await db.run('DELETE FROM sessions WHERE token = ?', token)
  }
  res.clearCookie(COOKIE_NAME, { path: '/' })
}

export function extractToken(req) {
  if (req.cookies?.[COOKIE_NAME]) return req.cookies[COOKIE_NAME]
  const header = req.headers.authorization
  if (header?.startsWith('Bearer ')) return header.slice(7).trim()
  return null
}

export function sanitizeUser(user) {
  if (!user) return null
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    company: user.company,
    avatar_initials: user.avatar_initials,
    created_at: user.created_at,
  }
}

export async function getSessionUser(req) {
  const token = extractToken(req)
  if (!token) return null

  const row = await db.get(
    `SELECT u.*, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`,
    token,
  )

  if (!row) return null
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.run('DELETE FROM sessions WHERE token = ?', token)
    return null
  }
  return sanitizeUser(row)
}

export async function requireAuth(req, res, next) {
  try {
    const user = await getSessionUser(req)
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' })
    }
    req.user = user
    next()
  } catch (err) {
    next(err)
  }
}

export function makeInitials(name = 'User') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'NU'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
