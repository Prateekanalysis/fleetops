// lib/auth.ts
import jwt from 'jsonwebtoken'
import { NextApiRequest, NextApiResponse } from 'next'

const SECRET = process.env.JWT_SECRET || 'fallback-dev-secret'

export function signAdminToken() {
  return jwt.sign({ role: 'admin' }, SECRET, { expiresIn: '24h' })
}

export function signRiderToken(nb: string) {
  return jwt.sign({ role: 'rider', nb }, SECRET, { expiresIn: '12h' })
}

export function verifyToken(token: string): { role: string; nb?: string } | null {
  try {
    return jwt.verify(token, SECRET) as { role: string; nb?: string }
  } catch {
    return null
  }
}

export function requireAdmin(
  req: NextApiRequest,
  res: NextApiResponse
): boolean {
  const token = req.cookies['fleetops_token']
  if (!token) { res.status(401).json({ error: 'Unauthorized' }); return false }
  const payload = verifyToken(token)
  if (!payload || payload.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden - admin only' }); return false
  }
  return true
}

export function requireRider(
  req: NextApiRequest,
  res: NextApiResponse
): { nb: string } | null {
  const token = req.cookies['fleetops_token']
  if (!token) { res.status(401).json({ error: 'Unauthorized' }); return null }
  const payload = verifyToken(token)
  if (!payload || payload.role !== 'rider' || !payload.nb) {
    res.status(403).json({ error: 'Forbidden' }); return null
  }
  return { nb: payload.nb }
}
