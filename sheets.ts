// lib/sheets.ts
// Handles all Google Sheets read/write operations

import { google } from 'googleapis'

const SHEET_ID = process.env.GOOGLE_SHEET_ID!

function getAuth() {
  return new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  })
}

function getSheetsClient() {
  return google.sheets({ version: 'v4', auth: getAuth() })
}

// ---- RIDERS ----
// Expects sheet "Riders" with columns:
// NB Number | Name | Phone | Email | Active | Weekly Hours | Cancellations

export async function getRiders() {
  const sheets = getSheetsClient()
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: 'Riders!A2:G',
  })
  const rows = res.data.values || []
  return rows.map((r) => ({
    nb: r[0] || '',
    name: r[1] || '',
    phone: r[2] || '',
    email: r[3] || '',
    active: (r[4] || 'TRUE').toUpperCase() === 'TRUE',
    weeklyHours: parseFloat(r[5] || '0'),
    cancellations: parseInt(r[6] || '0'),
  }))
}

export async function updateRiderInSheet(nb: string, fields: {
  active?: boolean
  weeklyHours?: number
  cancellations?: number
}) {
  const sheets = getSheetsClient()
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: 'Riders!A2:G',
  })
  const rows = res.data.values || []
  const rowIndex = rows.findIndex((r) => r[0] === nb)
  if (rowIndex === -1) return

  const sheetRow = rowIndex + 2 // +2 because data starts at row 2
  const updates: { range: string; values: string[][] }[] = []

  if (fields.active !== undefined)
    updates.push({ range: `Riders!E${sheetRow}`, values: [[fields.active ? 'TRUE' : 'FALSE']] })
  if (fields.weeklyHours !== undefined)
    updates.push({ range: `Riders!F${sheetRow}`, values: [[String(fields.weeklyHours)]] })
  if (fields.cancellations !== undefined)
    updates.push({ range: `Riders!G${sheetRow}`, values: [[String(fields.cancellations)]] })

  for (const u of updates) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: u.range,
      valueInputOption: 'RAW',
      requestBody: { values: u.values },
    })
  }
}

export async function addRiderToSheet(rider: {
  nb: string; name: string; phone: string; email: string
}) {
  const sheets = getSheetsClient()
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: 'Riders!A:G',
    valueInputOption: 'RAW',
    requestBody: {
      values: [[rider.nb, rider.name, rider.phone, rider.email, 'TRUE', '0', '0']],
    },
  })
}

// ---- SHIFTS ----
// Sheet "Shifts": ShiftID | Date | Day | Start | End | Hours | Capacity | Booked | Status | Notes

export async function getShifts() {
  const sheets = getSheetsClient()
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: 'Shifts!A2:J',
  })
  const rows = res.data.values || []
  return rows.map((r) => ({
    id: r[0] || '',
    date: r[1] || '',
    day: r[2] || '',
    start: r[3] || '',
    end: r[4] || '',
    hours: parseFloat(r[5] || '0'),
    capacity: parseInt(r[6] || '5'),
    booked: parseInt(r[7] || '0'),
    status: r[8] || 'OPEN',
    notes: r[9] || '',
  }))
}

export async function addShiftToSheet(shift: {
  id: string; date: string; day: string; start: string
  end: string; hours: number; capacity: number; notes: string
}) {
  const sheets = getSheetsClient()
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: 'Shifts!A:J',
    valueInputOption: 'RAW',
    requestBody: {
      values: [[
        shift.id, shift.date, shift.day, shift.start, shift.end,
        shift.hours, shift.capacity, 0, 'OPEN', shift.notes
      ]],
    },
  })
}

export async function updateShiftInSheet(id: string, fields: {
  booked?: number; status?: string; capacity?: number
  start?: string; end?: string; notes?: string
}) {
  const sheets = getSheetsClient()
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: 'Shifts!A2:J',
  })
  const rows = res.data.values || []
  const rowIndex = rows.findIndex((r) => r[0] === id)
  if (rowIndex === -1) return
  const sheetRow = rowIndex + 2

  const updates: { range: string; values: string[][] }[] = []
  if (fields.capacity !== undefined)
    updates.push({ range: `Shifts!G${sheetRow}`, values: [[String(fields.capacity)]] })
  if (fields.booked !== undefined)
    updates.push({ range: `Shifts!H${sheetRow}`, values: [[String(fields.booked)]] })
  if (fields.status !== undefined)
    updates.push({ range: `Shifts!I${sheetRow}`, values: [[fields.status]] })
  if (fields.notes !== undefined)
    updates.push({ range: `Shifts!J${sheetRow}`, values: [[fields.notes]] })

  for (const u of updates) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: u.range,
      valueInputOption: 'RAW',
      requestBody: { values: u.values },
    })
  }
}

export async function deleteShiftFromSheet(id: string) {
  const sheets = getSheetsClient()
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: 'Shifts!A2:J',
  })
  const rows = res.data.values || []
  const rowIndex = rows.findIndex((r) => r[0] === id)
  if (rowIndex === -1) return
  // Clear the row
  await sheets.spreadsheets.values.clear({
    spreadsheetId: SHEET_ID,
    range: `Shifts!A${rowIndex + 2}:J${rowIndex + 2}`,
  })
}

// ---- BOOKINGS ----
// Sheet "Bookings": BookingID | RiderNB | ShiftID | Status | CancelReason | CreatedAt

export async function getBookings() {
  const sheets = getSheetsClient()
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: 'Bookings!A2:F',
  })
  const rows = res.data.values || []
  return rows.map((r) => ({
    id: r[0] || '',
    riderNb: r[1] || '',
    shiftId: r[2] || '',
    status: r[3] || 'Confirmed',
    cancelReason: r[4] || '',
    createdAt: r[5] || '',
  }))
}

export async function addBookingToSheet(booking: {
  id: string; riderNb: string; shiftId: string
}) {
  const sheets = getSheetsClient()
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: 'Bookings!A:F',
    valueInputOption: 'RAW',
    requestBody: {
      values: [[
        booking.id, booking.riderNb, booking.shiftId,
        'Confirmed', '', new Date().toISOString()
      ]],
    },
  })
}

export async function cancelBookingInSheet(bookingId: string, reason: string) {
  const sheets = getSheetsClient()
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: 'Bookings!A2:F',
  })
  const rows = res.data.values || []
  const rowIndex = rows.findIndex((r) => r[0] === bookingId)
  if (rowIndex === -1) return
  const sheetRow = rowIndex + 2
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: SHEET_ID,
    requestBody: {
      valueInputOption: 'RAW',
      data: [
        { range: `Bookings!D${sheetRow}`, values: [['Cancelled']] },
        { range: `Bookings!E${sheetRow}`, values: [[reason]] },
      ],
    },
  })
}
