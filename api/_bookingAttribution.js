import { waitUntil } from '@vercel/functions'

export const ATTRIBUTION_SOURCES = Object.freeze(['google_ads', 'qr', 'share'])

/** Classify campaign tags, not referrer identity or Google billing. */
export function bookingAttributionLabel(search) {
  const values = new URLSearchParams(search)
  const src = String(values.get('src') || values.get('taxio_source') || '').toLowerCase()
  if (src === 'qr') return 'qr'
  if (src === 'share') return 'share'
  const utmSource = String(values.get('utm_source') || '').toLowerCase()
  const utmMedium = String(values.get('utm_medium') || '').toLowerCase()
  if (values.get('gclid')?.trim() || (utmSource === 'google' && ['cpc', 'ppc', 'paidsearch', 'paid_search'].includes(utmMedium))) {
    return 'google_ads'
  }
  return null
}

function isProductionTaxio(host) {
  return host === 'taxio.be' || (host.endsWith('.taxio.be') && !/(^|\.)staging\.taxio\.be$/.test(host))
}

/** Use existing booking-page URL tags only when the browser supplied them. */
export function labelFromBookingRequest(req) {
  try {
    const raw = req?.headers?.referer
    if (typeof raw !== 'string' || raw.length > 4096) return null
    const ref = new URL(raw)
    const requestHost = String(req.headers.host || req.headers['x-forwarded-host'] || '').toLowerCase()
    if (!isProductionTaxio(requestHost) || !isProductionTaxio(ref.hostname) ||
        ref.protocol !== 'https:' || ref.port || ref.username || ref.password) return null
    const bookingPath = /^\/book\/[a-z0-9-]+\/?$/.test(ref.pathname)
    const tenantRoot = ref.pathname === '/' && ref.hostname !== 'taxio.be' && ref.hostname !== 'www.taxio.be'
    if (!bookingPath && !tenantRoot) return null
    return bookingAttributionLabel(ref.search)
  } catch {
    return null
  }
}

/** Best effort after commit. This does not await or alter a booking response. */
export function queueBookingAttribution({supabase, req, bookingId, status}, enqueue = waitUntil) {
  try {
    if (status !== 'new' || !bookingId || process.env.TAXIO_BOOKING_ATTRIBUTION_DISABLED === '1') return false
    const source = labelFromBookingRequest(req)
    if (!source) return false
    const write = Promise.resolve().then(async () => {
      const {error} = await supabase.from('admin_booking_attribution')
        .upsert({booking_id:bookingId, source}, {onConflict:'booking_id', ignoreDuplicates:true})
        .abortSignal(AbortSignal.timeout(1200))
      if (error) console.warn('[booking-attribution] optional record unavailable', error.code || 'write_failed')
    }).catch(() => console.warn('[booking-attribution] optional record unavailable'))
    enqueue(write)
    return true
  } catch {
    return false
  }
}
