// pages/api/bookings/index.ts
import type { NextApiRequest, NextApiResponse } from 'next'
import { requireAdmin, requireRider, verifyToken } from '../../../lib/auth'
import {
  getBookings, addBookingToSheet, cancelBookingInSheet,
  getShifts, updateShiftInSheet, getRiders, updateRiderInSheet
} from '../../../lib/sheets'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // GET — admin gets all, rider gets their own
  if (req.method === 'GET') {
    const token = req.cookies['fleetops_token']
    const payload = token ? verifyToken(token) : null
    if (!payload) return res.status(401).json({ error: 'Unauthorized' })

    try {
      const bookings = await getBookings()
      if (payload.role === 'rider') {
        return res.status(200).json(bookings.filter(b => b.riderNb === payload.nb))
      }
      return res.status(200).json(bookings)
    } catch (e) {
      return res.status(500).json({ error: 'Failed to fetch bookings' })
    }
  }

  // POST — rider books a shift
  if (req.method === 'POST') {
    const rider = requireRider(req, res)
    if (!rider) return

    const { shiftId } = req.body
    if (!shiftId) return res.status(400).json({ error: 'shiftId required' })

    try {
      const [shifts, bookings] = await Promise.all([getShifts(), getBookings()])
      const shift = shifts.find(s => s.id === shiftId)
      if (!shift) return res.status(404).json({ error: 'Shift not found' })
      if (shift.booked >= shift.capacity) return res.status(400).json({ error: 'Shift is full' })

      // Check rider hasn't already booked this shift
      const alreadyBooked = bookings.find(
        b => b.riderNb === rider.nb && b.shiftId === shiftId && b.status === 'Confirmed'
      )
      if (alreadyBooked) return res.status(400).json({ error: 'You already booked this shift' })

      // Generate booking ID
      const nextNum = bookings.length + 1
      const bookingId = `BK${String(nextNum).padStart(3, '0')}`

      // Add booking and update shift count
      const newBooked = shift.booked + 1
      await Promise.all([
        addBookingToSheet({ id: bookingId, riderNb: rider.nb, shiftId }),
        updateShiftInSheet(shiftId, {
          booked: newBooked,
          status: newBooked >= shift.capacity ? 'FULL' : 'OPEN'
        })
      ])

      return res.status(201).json({ ok: true, bookingId })
    } catch (e) {
      return res.status(500).json({ error: 'Failed to book shift' })
    }
  }

  // PATCH — rider cancels a booking
  if (req.method === 'PATCH') {
    const rider = requireRider(req, res)
    if (!rider) return

    const { bookingId, reason } = req.body
    if (!bookingId || !reason) return res.status(400).json({ error: 'bookingId and reason required' })

    try {
      const [bookings, riders] = await Promise.all([getBookings(), getRiders()])
      const booking = bookings.find(b => b.id === bookingId && b.riderNb === rider.nb)
      if (!booking) return res.status(404).json({ error: 'Booking not found' })
      if (booking.status === 'Cancelled') return res.status(400).json({ error: 'Already cancelled' })

      // Check weekly cancellation limit (count from this week)
      const weekStart = getWeekStart()
      const riderBookings = bookings.filter(b => b.riderNb === rider.nb && b.status === 'Cancelled')
      // Simple check: total cancellations (in production use date filter)
      const riderData = riders.find(r => r.nb === rider.nb)
      const weeklyCancels = riderData?.cancellations || 0

      if (weeklyCancels >= 5) {
        return res.status(400).json({ error: 'Weekly cancellation limit reached (5/5)' })
      }

      // Cancel booking, free up shift slot, increment rider cancels
      const shifts = await getShifts()
      const shift = shifts.find(s => s.id === booking.shiftId)
      const newBooked = Math.max(0, (shift?.booked || 1) - 1)
      const newCancels = weeklyCancels + 1

      await Promise.all([
        cancelBookingInSheet(bookingId, reason),
        shift ? updateShiftInSheet(booking.shiftId, { booked: newBooked, status: 'OPEN' }) : Promise.resolve(),
        updateRiderInSheet(rider.nb, { cancellations: newCancels })
      ])

      return res.status(200).json({ ok: true })
    } catch (e) {
      return res.status(500).json({ error: 'Failed to cancel booking' })
    }
  }

  res.status(405).end()
}

function getWeekStart() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - d.getDay())
  return d
}
