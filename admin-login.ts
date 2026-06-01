// pages/api/auth/admin-login.ts
import type { NextApiRequest, NextApiResponse } from 'next'
import { signAdminToken } from '../../../lib/auth'
import { serialize } from 'cookie'

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end()

  const { email, password } = req.body

  const validEmail = process.env.ADMIN_EMAIL
  const validPassword = process.env.ADMIN_PASSWORD

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' })
  }

  if (email !== validEmail || password !== validPassword) {
    return res.status(401).json({ error: 'Invalid credentials' })
  }

  const token = signAdminToken()

  res.setHeader('Set-Cookie', serialize('fleetops_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 60 * 60 * 24, // 24 hours
    path: '/',
  }))

  return res.status(200).json({ ok: true })
}
