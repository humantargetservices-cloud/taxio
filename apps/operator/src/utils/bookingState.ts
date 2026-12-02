export type BookingLike = {
  id: string
  status: string
  decision_deadline_at?: string | null
  completed_at?: string | null
  ride_datetime?: string | null
}

export type BookingClass =
  | 'draft'
  | 'actionable'
  | 'accepted'
  | 'expired'
  | 'declined'
  | 'completed'
  | 'other'

export function offerKey(id: string, deadline: string | null | undefined): string {
  return id + ':' + (deadline || '')
}

export function deadlineMs(deadline: string | null | undefined): number | null {
  if (!deadline) return null
  const ms = Date.parse(deadline)
  return Number.isFinite(ms) ? ms : null
}

/** Seconds left until the server deadline. Null when the server sent no deadline. */
export function secondsRemaining(deadline: string | null | undefined, nowMs: number): number | null {
  const ms = deadlineMs(deadline)
  if (ms == null) return null
  return Math.max(0, Math.ceil((ms - nowMs) / 1000))
}

export function classifyBooking(booking: BookingLike, nowMs: number): BookingClass {
  if (booking.completed_at) return 'completed'
  const status = String(booking.status || '').toLowerCase()
  if (status === 'draft') return 'draft'
  if (status === 'accepted') return 'accepted'
  if (status === 'rejected' || status === 'reviewed' || status === 'cancelled') return 'declined'
  if (status === 'new') {
    const ms = deadlineMs(booking.decision_deadline_at)
    if (ms == null || ms <= nowMs) return 'expired'
    return 'actionable'
  }
  return 'other'
}

export function isActionableOffer(booking: BookingLike, nowMs: number): boolean {
  return classifyBooking(booking, nowMs) === 'actionable'
}

const OPEN_RESCUE = new Set(['offered', 'pending'])

export function isActionableRescue(status: string, expiresAt: string | null | undefined, nowMs: number): boolean {
  if (!OPEN_RESCUE.has(String(status || '').toLowerCase())) return false
  const ms = deadlineMs(expiresAt)
  return ms != null && ms > nowMs
}

export type AcceptedRescueView = {
  rescueRequestId: string
  bookingRequestId: string | null
  phase: 'waiting' | 'confirmed'
  pickup: string | null
  dropoff: string | null
  whenIso: string | null
  fareText: string
}

type RescueVisibilityRow = {
  status?: string | null
  company_id?: string | null
  rescue_request_id?: string | null
  rescue?: {
    status?: string | null
    accepted_by_company_id?: string | null
    passenger_confirm_status?: string | null
    passenger_confirm_deadline_at?: string | null
    booking_request_id?: string | null
    preview_pickup_label?: string | null
    preview_dropoff_label?: string | null
    preview_ride_datetime?: string | null
    preview_estimated_price?: string | null
  } | null
}

/** Accepted rescues that belong on the Active trip screen. Passenger contact is never copied. */
export function visibleAcceptedRescues(rows: RescueVisibilityRow[], companyId: string, nowMs: number): AcceptedRescueView[] {
  const seen = new Set<string>()
  const trips: AcceptedRescueView[] = []
  for (const row of rows) {
    if (String(row.status || '').toUpperCase() !== 'ACCEPTED') continue
    const rescue = row.rescue
    if (!rescue || String(rescue.status || '').toUpperCase() !== 'ACCEPTED') continue
    if (rescue.accepted_by_company_id !== companyId) continue
    if (row.company_id && row.company_id !== companyId) continue
    const id = String(row.rescue_request_id || '')
    if (!id || seen.has(id)) continue
    const confirm = String(rescue.passenger_confirm_status || '').toUpperCase()
    if (confirm === 'EXPIRED' || confirm === 'CANCELLED_BY_PASSENGER') continue
    if (confirm === 'WAITING_PASSENGER_CONFIRMATION' || confirm === '') {
      const deadline = deadlineMs(rescue.passenger_confirm_deadline_at)
      if (deadline != null && deadline <= nowMs) continue
      seen.add(id)
      trips.push({
        rescueRequestId: String(row.rescue_request_id || id),
        bookingRequestId: rescue.booking_request_id || null,
        phase: 'waiting',
        pickup: rescue.preview_pickup_label || null,
        dropoff: rescue.preview_dropoff_label || null,
        whenIso: rescue.preview_ride_datetime || null,
        fareText: rescueFareLabel(rescue.preview_estimated_price),
      })
      continue
    }
    if (confirm !== 'CONFIRMED') continue
    seen.add(id)
    trips.push({
      rescueRequestId: String(row.rescue_request_id || id),
      bookingRequestId: rescue.booking_request_id || null,
      phase: 'confirmed',
      pickup: rescue.preview_pickup_label || null,
      dropoff: rescue.preview_dropoff_label || null,
      whenIso: rescue.preview_ride_datetime || null,
      fareText: rescueFareLabel(rescue.preview_estimated_price),
    })
  }
  return trips
}

export type AlertPresentation = 'test' | 'offer' | 'other'

/** A test alert never opens the acceptance screen, even if a booking id is attached. */
export function alertPresentation(eventType?: string | null): AlertPresentation {
  const kind = String(eventType || '').toLowerCase()
  if (kind === 'operator_test') return 'test'
  if (kind === 'company_booking_new' || kind.includes('rescue')) return 'offer'
  return 'other'
}

export type OpenedAlertAction = 'test' | 'open-booking' | 'open-rescue' | 'open-trip' | 'expired' | 'unavailable'

/** Decide what a tapped alert may open. It never accepts a trip. */
export function routeOpenedAlert(input: {
  eventType?: string | null
  booking?: BookingLike | null
  rescue?: { status?: string | null; expires_at?: string | null } | null
  nowMs: number
}): OpenedAlertAction {
  const kind = String(input.eventType || '').toLowerCase()
  if (kind === 'operator_test') return 'test'
  if (kind.includes('rescue')) {
    if (input.rescue && isActionableRescue(String(input.rescue.status || ''), input.rescue.expires_at, input.nowMs)) return 'open-rescue'
    return 'unavailable'
  }
  if (!input.booking) return 'unavailable'
  const state = classifyBooking(input.booking, input.nowMs)
  if (state === 'actionable') return 'open-booking'
  if (state === 'accepted' || state === 'completed') return 'open-trip'
  if (state === 'expired') return 'expired'
  return 'unavailable'
}

export type DeskBooking = BookingLike & {
  pickup_address?: string | null
  dropoff_address?: string | null
  booking_reference?: string | null
  customer_name?: string | null
  estimated_price_eur?: number | null
  price_currency?: string | null
  driver_pickup_status?: string | null
  completion_confirmation_status?: string | null
  created_at?: string | null
}

const DUE_GRACE_MS = 2 * 60 * 1000

export function isRideNow(booking: { ride_datetime?: string | null }, nowMs: number): boolean {
  if (!booking.ride_datetime) return true
  const ride = Date.parse(booking.ride_datetime)
  if (!Number.isFinite(ride)) return true
  return ride <= nowMs + DUE_GRACE_MS
}

export function pickupProgress(status?: string | null): 'accepted' | 'on_way' | 'arrived' {
  const value = String(status || '').toUpperCase()
  if (value === 'ON_THE_WAY') return 'on_way'
  if (value === 'ARRIVED') return 'arrived'
  return 'accepted'
}

export function isUnderway(booking: { driver_pickup_status?: string | null; completed_at?: string | null }): boolean {
  if (booking.completed_at) return false
  const stage = pickupProgress(booking.driver_pickup_status)
  return stage === 'on_way' || stage === 'arrived'
}

export function activeTrips<T extends DeskBooking>(bookings: T[], nowMs: number): T[] {
  return bookings.filter(booking => classifyBooking(booking, nowMs) === 'accepted')
}

function tripRank(booking: DeskBooking, nowMs: number): number {
  if (isUnderway(booking)) return 0
  if (isRideNow(booking, nowMs)) return 1
  return 2
}

export function sortActiveTrips<T extends DeskBooking>(bookings: T[], nowMs: number): T[] {
  return activeTrips(bookings, nowMs).slice().sort((a, b) => {
    const rank = tripRank(a, nowMs) - tripRank(b, nowMs)
    if (rank !== 0) return rank
    const aTime = Date.parse(a.ride_datetime || '') || Number.MAX_SAFE_INTEGER
    const bTime = Date.parse(b.ride_datetime || '') || Number.MAX_SAFE_INTEGER
    return aTime - bTime
  })
}

export function currentTrip<T extends DeskBooking>(bookings: T[], nowMs: number): T | null {
  const active = activeTrips(bookings, nowMs)
  return active.find(booking => isUnderway(booking)) || active.find(booking => isRideNow(booking, nowMs)) || null
}

export function nextScheduled<T extends DeskBooking>(bookings: T[], nowMs: number): T | null {
  return sortActiveTrips(bookings, nowMs).find(booking => !isUnderway(booking) && !isRideNow(booking, nowMs)) || null
}

export function scheduleLabel(rideDatetime: string | null | undefined, nowMs: number): string {
  if (isRideNow({ ride_datetime: rideDatetime }, nowMs)) return 'Ride Now'
  return new Date(String(rideDatetime)).toLocaleString('en-BE', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export type ProgressAction = 'mark_on_way' | 'mark_arrived' | 'complete_trip'

export function nextProgressAction(booking: DeskBooking, nowMs: number): ProgressAction | null {
  if (classifyBooking(booking, nowMs) !== 'accepted') return null
  const stage = pickupProgress(booking.driver_pickup_status)
  if (stage === 'accepted') return 'mark_on_way'
  if (stage === 'on_way') return 'mark_arrived'
  return 'complete_trip'
}

export function navigationTarget(booking: { driver_pickup_status?: string | null; completed_at?: string | null }): 'pickup' | 'dropoff' {
  if (booking.completed_at || pickupProgress(booking.driver_pickup_status) === 'arrived') return 'dropoff'
  return 'pickup'
}

export function confirmationLabel(booking: { completed_at?: string | null; completion_confirmation_status?: string | null }): string | null {
  if (!booking.completed_at) return null
  const status = String(booking.completion_confirmation_status || 'AWAITING_PASSENGER')
  if (status === 'PASSENGER_CONFIRMED') return 'Passenger confirmed'
  if (status === 'CLOSED_UNCONFIRMED') return 'Closed without passenger confirmation'
  if (status === 'LEGACY_COMPLETED') return 'Completed'
  return 'Waiting for passenger confirmation'
}

export type AvailabilityStatus = 'available' | 'busy' | 'offline'

export function availabilityFromControls(online: boolean, acceptNew: boolean): AvailabilityStatus {
  if (!online) return 'offline'
  return acceptNew ? 'available' : 'busy'
}

export function controlsFromAvailability(status?: string | null): { online: boolean; acceptNew: boolean } {
  if (status === 'offline') return { online: false, acceptNew: false }
  if (status === 'busy') return { online: true, acceptNew: false }
  return { online: true, acceptNew: true }
}

export type EarningsSummary = {
  completedTrips: number
  estimatedTotalEur: number | null
  averageEstimatedEur: number | null
  tripsMissingEstimate: number
  paidToCompanyEur: null
  earningsPerHourEur: null
  workingHoursTracked: false
}

function money(value: unknown): number | null {
  if (value == null || value === '') return null
  const amount = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(amount) ? amount : null
}

export function earningsBetween(bookings: DeskBooking[], startMs: number, endMs: number): EarningsSummary {
  const completed = bookings.filter(booking => {
    const stamp = Date.parse(booking.completed_at || '')
    return Number.isFinite(stamp) && stamp >= startMs && stamp < endMs
  })
  const priced = completed
    .map(booking => money(booking.estimated_price_eur))
    .filter((amount): amount is number => amount != null)
  const estimatedTotalEur = priced.length ? priced.reduce((sum, amount) => sum + amount, 0) : null
  return {
    completedTrips: completed.length,
    estimatedTotalEur,
    averageEstimatedEur: priced.length ? estimatedTotalEur! / priced.length : null,
    tripsMissingEstimate: completed.length - priced.length,
    paidToCompanyEur: null,
    earningsPerHourEur: null,
    workingHoursTracked: false,
  }
}

export function trailingWindow(bookings: DeskBooking[], nowMs: number, days: number) {
  const currentStart = nowMs - days * 24 * 60 * 60 * 1000
  const previousStart = currentStart - days * 24 * 60 * 60 * 1000
  return {
    current: earningsBetween(bookings, currentStart, nowMs),
    previous: earningsBetween(bookings, previousStart, currentStart),
  }
}

export function localDayBounds(nowMs: number): { start: number; end: number } {
  const date = new Date(nowMs)
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  return { start, end: start + 24 * 60 * 60 * 1000 }
}

export function localDateKey(nowMs: number): string {
  const date = new Date(nowMs)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return date.getFullYear() + '-' + month + '-' + day
}

export function parseDateKey(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const probe = new Date(year, month - 1, day)
  if (probe.getFullYear() !== year || probe.getMonth() !== month - 1 || probe.getDate() !== day) return null
  return { year, month, day }
}

export function tripsOnLocalDate<T extends DeskBooking>(bookings: T[], dateKey: string): T[] {
  const parsed = parseDateKey(dateKey)
  if (!parsed) return []
  const start = new Date(parsed.year, parsed.month - 1, parsed.day).getTime()
  const end = start + 24 * 60 * 60 * 1000
  return bookings.filter(booking => {
    if (classifyBooking(booking, end) === 'draft') return false
    const stamp = Date.parse(booking.completed_at || booking.ride_datetime || booking.created_at || '')
    return Number.isFinite(stamp) && stamp >= start && stamp < end
  }).sort((a, b) => Date.parse(a.ride_datetime || a.completed_at || a.created_at || '') - Date.parse(b.ride_datetime || b.completed_at || b.created_at || ''))
}

export function pageOf<T>(rows: T[], page: number, size = 20): { rows: T[]; hasMore: boolean } {
  const count = Math.max(1, page) * size
  return { rows: rows.slice(0, count), hasMore: rows.length > count }
}

export function euro(amount: number | null): string {
  if (amount == null || Number.isNaN(amount)) return 'Unavailable'
  return '€' + amount.toFixed(2)
}

/** € only for EUR. Another currency code is left as that code. */
export function fareLabel(amount: number | null | undefined, currency?: string | null): string {
  if (amount == null || Number.isNaN(Number(amount))) return 'Unavailable'
  const code = String(currency || 'EUR').trim().toUpperCase() || 'EUR'
  const formatted = Number(amount).toFixed(2)
  if (code === 'EUR') return '€' + formatted
  return formatted + ' ' + code
}

/**
 * Rescue stores a text snapshot. A mis-encoded euro sign is shown as €.
 * A different currency code in the snapshot is not rewritten as euro.
 */
export function rescueFareLabel(preview?: string | null): string {
  const raw = String(preview || '').trim()
  if (!raw) return 'Fare estimate unavailable'
  let text = raw.replace(/â‚¬/g, '€').replace(/\u00e2\u20ac/g, '€')
  const code = text.match(/\b([A-Z]{3})\b/)
  if (code && code[1] !== 'EUR') return text
  text = text.replace(/\bEUR\b/g, '€').replace(/\s+€/g, '€').replace(/€\s+/g, '€')
  return text
}

export function shortPlace(address?: string | null): string {
  if (!address) return 'Address missing'
  const parts = address.split(',').map(part => part.trim()).filter(Boolean)
  const last = parts[parts.length - 1] || address
  return last.replace(/^\d{4}\s*/, '') || last
}

export function pickupWhen(rideDatetime: string | null | undefined, nowMs: number): string {
  if (!rideDatetime) return 'Ride now'
  const ride = new Date(rideDatetime)
  if (Number.isNaN(ride.getTime())) return 'Ride now'
  const time = ride.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const start = new Date(nowMs)
  start.setHours(0, 0, 0, 0)
  const rideDay = new Date(ride)
  rideDay.setHours(0, 0, 0, 0)
  const diff = Math.round((rideDay.getTime() - start.getTime()) / 86400000)
  if (diff === 0) return 'Today · ' + time
  if (diff === 1) return 'Tomorrow · ' + time
  return ride.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/,/g, '') + ' · ' + time
}
