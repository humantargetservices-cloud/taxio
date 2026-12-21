/** Belgium trip-local time helpers (Europe/Brussels). */

export const BELGIUM_TZ = 'Europe/Brussels'

/** Same five-minute grace period as the booking API. */
export const PAST_RIDE_SKEW_MS = 5 * 60_000

const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: BELGIUM_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/**
 * Format an instant as `YYYY-MM-DDTHH:mm` in Europe/Brussels (for datetime-local min/value).
 */
export function toBelgiumDatetimeLocalValue(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return ''
  const parts = {}
  for (const p of fmt.formatToParts(d)) {
    if (p.type !== 'literal') parts[p.type] = p.value
  }
  if (!parts.year || !parts.month || !parts.day || !parts.hour || !parts.minute) return ''
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

export function defaultFutureBelgiumDatetimeLocal(minutesAhead = 15) {
  return toBelgiumDatetimeLocalValue(new Date(Date.now() + Math.max(1, minutesAhead) * 60_000))
}

/** True when ISO / Date is already in the past (with skew). */
export function isRideInstantInPast(isoOrDate, skewMs = PAST_RIDE_SKEW_MS) {
  const t = isoOrDate instanceof Date ? isoOrDate.getTime() : new Date(isoOrDate).getTime()
  if (!Number.isFinite(t)) return true
  return t < Date.now() - Math.max(0, skewMs)
}

// A datetime-local field has no offset. Round-trip against Brussels to reject
// nonexistent spring times and prefer the first still available occurrence of a repeated hour.
export function belgiumPickupIso(value, now = Date.now()) {
  const raw = String(value || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return null
  const wall = Date.parse(raw + ':00Z')
  if (!Number.isFinite(wall)) return null
  let match = null
  for (const hours of [2, 1]) {
    const candidate = new Date(wall - hours * 3600000)
    if (toBelgiumDatetimeLocalValue(candidate) !== raw) continue
    match = candidate.toISOString()
    if (candidate.getTime() >= now - PAST_RIDE_SKEW_MS) break
  }
  return match
}

export function isDatetimeLocalInPast(localValue, skewMs = PAST_RIDE_SKEW_MS) {
  const iso = belgiumPickupIso(localValue)
  return !iso || isRideInstantInPast(iso, skewMs)
}
