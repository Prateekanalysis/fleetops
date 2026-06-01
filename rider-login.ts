// pages/api/auth/rider-login.ts
import type { NextApiRequest, NextApiResponse } from 'next'
import { signRiderToken } from '../../../lib/auth'
import { getRiders } from '../../../lib/sheets'
import { serialize } from 'cookie'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end()

  const { nb, contact } = req.body // contact = email OR phone

  if (!nb || !contact) {
    return res.status(400).json({ error: 'NB number and email/phone required' })
  }

  const riders = await getRiders()
  const rider = riders.find(
    (r) => r.nb.toUpperCase() === nb.toUpperCase().trim()
  )

  if (!rider) {
    return res.status(401).json({ error: 'Rider not found' })
  }

  if (!rider.active) {
    return res.status(403).json({ error: 'Account is inactive. Contact your admin.' })
  }

  // Check email OR phone match
  const contactClean = contact.trim().toLowerCase()
  const emailMatch = rider.email.toLowerCase() === contactClean
  const phoneMatch = rider.phone.replace(/\s/g, '') === contact.replace(/\s/g, '')

  if (!emailMatch && !phoneMatch) {
    return res.status(401).json({ error: 'Email or phone does not match our records' })
  }

  const token = signRiderToken(rider.nb)

  res.setHeader('Set-Cookie', serialize('fleetops_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 60 * 60 * 12, // 12 hours
    path: '/',
  }))

  return res.status(200).json({
    ok: true,
    rider: { nb: rider.nb, name: rider.name, email: rider.email, phone: rider.phone }
  })
}
