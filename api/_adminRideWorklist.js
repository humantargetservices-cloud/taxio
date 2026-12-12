const BOOKING_PAGE = 200
const READ_LIMIT = 20000
const submitted = new Set(['new', 'reviewed', 'accepted', 'rejected'])
const requestedFields = 'id,company_id,status,created_at,completed_at'
const channels = new Set(['google_ads','qr','share'])
const blankSources = () => ({google_ads:0, qr:0, share:0, unknown:0})
const rescueFields = 'booking_request_id,original_company_id,status,accepted_by_company_id,passenger_confirm_status'

export function isInternalCompany(row, exclusions = []) {
  const values = [row.id, row.slug, row.name].map((s) => String(s || '').trim().toLowerCase())
  return row.dev_fixture === true || values.some((s) => exclusions.includes(s)) ||
    values.slice(1).some((s) => /^(?:test|demo(?=\W|$)|reviewer|playreview|taxio[\s_-]*review)/i.test(s))
}

export function aggregateRideWorklist({companies, bookings, rescues, attribution = [], exclusions = []}) {
  const allowed = new Set(companies.filter((c) => !isInternalCompany(c, exclusions)).map((c) => c.id))
  const sourceByBooking = new Map(attribution.filter((r)=>channels.has(r.source)).map((r)=>[r.booking_id,r.source]))
  const requestedSources = blankSources(), completedBySource = blankSources()
  const rescueByBooking = new Map(rescues.map((r) => [r.booking_request_id, r]))
  const byCompany = new Map([...allowed].map((id) => [id, {
    company_id: id, requested: 0, fulfilled: 0, rescueFulfilled: 0, notAccepted: 0, unknownSource: 0, sources:blankSources(), recent: [],
  }]))
  const seen = new Set()
  let requested = 0, completed = 0, viaRescue = 0, unassignedCompletion = 0
  for (const b of bookings) {
    if (!submitted.has(b.status) || seen.has(b.id)) continue
    seen.add(b.id)
    const rescue = rescueByBooking.get(b.id)
    const original = rescue?.original_company_id || b.company_id
    if (!allowed.has(original)) continue
    requested++
    const origin = byCompany.get(original)
    origin.requested++
    const source = sourceByBooking.get(b.id) || 'unknown'
    if (source === 'unknown') origin.unknownSource++
    origin.sources[source]++
    requestedSources[source]++
    if (b.completed_at) completedBySource[source]++
    if (b.status === 'rejected' && !b.completed_at) origin.notAccepted++
    const rescued = rescue?.status === 'ACCEPTED' && rescue.passenger_confirm_status === 'CONFIRMED' &&
      Boolean(rescue.accepted_by_company_id)
    // An ambiguous Rescue winner cannot be silently credited to the original company.
    const fulfilledBy = b.completed_at
      ? (rescued ? rescue.accepted_by_company_id : rescue?.status === 'ACCEPTED' ? null : b.company_id === original ? original : null)
      : null
    if (b.completed_at) {
      completed++
      if (rescued) viaRescue++
      if (allowed.has(fulfilledBy)) {
        const winner = byCompany.get(fulfilledBy)
        winner.fulfilled++
        if (rescued) winner.rescueFulfilled++
      } else {
        unassignedCompletion++
      }
    }
    const ride = {
      id: b.id, created_at: b.created_at, completed_at: b.completed_at,
      state: b.completed_at ? 'completed' : b.status,
      source, rescue: Boolean(rescue), original_company_id: original,
      fulfilled_company_id: allowed.has(fulfilledBy) ? fulfilledBy : null,
    }
    origin.recent.push(ride)
    if (fulfilledBy !== original && allowed.has(fulfilledBy)) byCompany.get(fulfilledBy).recent.push(ride)
  }
  for (const row of byCompany.values()) {
    row.recent.sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')) || String(b.id).localeCompare(String(a.id)))
    row.recent = row.recent.slice(0, 10)
  }
  return {totals: {requested, completed, viaRescue, unassignedCompletion}, companies: [...byCompany.values()], sources:{requested:requestedSources, completed:completedBySource}}
}

export async function readAdminRideWorklist(supabase, since = null, exclusions = []) {
  const companies = []
  let companyCursor = null
  let fields = 'id,name,slug,dev_fixture'
  while (true) {
    let q = supabase.from('companies').select(fields).order('id').limit(BOOKING_PAGE)
    if (companyCursor) q = q.gt('id', companyCursor)
    const { data, error } = await q
    if (error) {
      if (fields.includes('dev_fixture') && ['42703', 'PGRST204'].includes(error.code)) {
        fields = 'id,name,slug'
        continue
      }
      throw error
    }
    if (!data?.length) break
    companies.push(...data)
    if (companies.length > READ_LIMIT) throw new Error('Worklist exceeds supported size.')
    companyCursor = data.at(-1).id
  }

  const bookings = [], rescues = [], attribution = []
  let attributionAvailable = true
  const until = new Date().toISOString()
  let cursor = null
  while (true) {
    let q = supabase.from('booking_requests').select(requestedFields)
      .in('status', [...submitted]).lte('created_at', until).order('id').limit(BOOKING_PAGE)
    if (since) q = q.gte('created_at', since)
    if (cursor) q = q.gt('id', cursor)
    const { data, error } = await q
    if (error) throw error
    if (!data?.length) break
    bookings.push(...data)
    if (bookings.length > READ_LIMIT) throw new Error('Worklist exceeds supported size.')
    // Bounded queries and an ordered cursor also work with a lower API row cap.
    const bookingIds = data.map((b) => b.id)
    let rescueCursor = null
    while (true) {
      let rq = supabase.from('rescue_requests').select(rescueFields)
        .in('booking_request_id', bookingIds).order('booking_request_id').limit(BOOKING_PAGE)
      if (rescueCursor) rq = rq.gt('booking_request_id', rescueCursor)
      const {data: rr, error: re} = await rq
      if (re) throw re
      if (!rr?.length) break
      rescues.push(...rr)
      rescueCursor = rr.at(-1).booking_request_id
    }
    if (attributionAvailable) {
      let sourceCursor = null
      while (true) {
        let aq = supabase.from('admin_booking_attribution').select('booking_id,source')
          .in('booking_id', bookingIds).order('booking_id').limit(BOOKING_PAGE)
        if (sourceCursor) aq = aq.gt('booking_id', sourceCursor)
        const {data: ar, error: ae} = await aq
        if (ae) { attributionAvailable = false; break }
        if (!ar?.length) break
        attribution.push(...ar)
        sourceCursor = ar.at(-1).booking_id
      }
    }
    cursor = data.at(-1).id
  }
  return {...aggregateRideWorklist({companies, bookings, rescues, attribution:attributionAvailable?attribution:[], exclusions}), attributionAvailable}
}
