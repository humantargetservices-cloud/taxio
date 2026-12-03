const rescuePrefix = 'rescue:'
export const rescueTripId = id => rescuePrefix+id
export const rescueRequestId = id => typeof id==='string' && id.startsWith(rescuePrefix)
  ? id.slice(rescuePrefix.length) || null : null

// Old Rescue previews store an already-calculated display label. Repair encoding
// only; never recalculate the fare or change its amount.
export function cleanRescueFare(value) {
  if (value==null) return null
  return String(value).trim()
    .replace(/\u00c3\u00a2\u00e2\u201a\u00ac\u00c2\u00ac/g,'€')
    .replace(/\u00e2[\u201a\u0082\u20ac]\u00ac/g,'€')
    .replace(/(€\s*\d+)\.(?!\d)/g,'$1') || null
}

export function previewTrip(id, preview) {
  return {
    id:rescueTripId(id),
    pickup_address:preview.preview_pickup_label || null,
    dropoff_address:preview.preview_dropoff_label || null,
    ride_datetime:preview.preview_ride_datetime || null,
    preview_fare:cleanRescueFare(preview.preview_estimated_price),
    waiting:true,
    confirm_deadline:preview.passenger_confirm_deadline_at || null,
  }
}

export function waitingState(data, now=Date.now()) {
  const status=data?.passenger_confirm_status
  const deadline=Date.parse(data?.passenger_confirm_deadline_at || '')
  if (status==='CANCELLED_BY_PASSENGER') return 'cancelled'
  if (status==='EXPIRED' || (status==='WAITING_PASSENGER_CONFIRMATION' && deadline<=now)) return 'expired'
  if (status==='WAITING_PASSENGER_CONFIRMATION') return 'waiting'
  return 'missing'
}

export function rescueOpportunity(opportunity, companyId, now=Date.now()) {
  const r=opportunity?.rescue
  if (opportunity?.status!=='ACCEPTED' || r?.status!=='ACCEPTED' || r.accepted_by_company_id!==companyId ||
      (opportunity.company_id && opportunity.company_id!==companyId)) return null
  const id=opportunity.rescue_request_id
  if (!id) return null
  if (r.passenger_confirm_status==='CONFIRMED') return {id,phase:'confirmed'}
  return waitingState(r,now)==='waiting' ? {id,phase:'waiting',trip:previewTrip(id,r)} : null
}

// Return only fields this native trip screen actually uses. The server governs
// which signed-in company can retrieve details and when they are unlocked.
export function confirmedRescueTrip(id, data, companyId) {
  const b=data?.booking
  if (!data?.ok || data.rescue_status!=='ACCEPTED' || data.accepted_by_company_id!==companyId ||
      data.passenger_confirm_status!=='CONFIRMED' || !b?.id || b.completed_at) return null
  return {
    id:rescueTripId(id),
    pickup_address:b.pickup_address,
    dropoff_address:b.dropoff_address,
    ride_datetime:b.ride_datetime,
    estimated_price_eur:b.estimated_price_eur,
    price_currency:b.price_currency,
    preview_fare:cleanRescueFare(data.preview_estimated_price),
    driver_pickup_status:b.driver_pickup_status,
  }
}

export async function fetchRescueDetails(apiOrigin, token, rescueId, fetcher=fetch) {
  const response=await fetcher(apiOrigin+'/api/rescue',{
    method:'POST',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({action:'winner_details',rescueRequestId:rescueId}),
  })
  const data=await response.json().catch(()=>null)
  if (response.ok && data?.ok===true) return data
  if (response.status===403 && data?.code==='PII_LOCKED_UNTIL_PASSENGER_CONFIRM') return data
  if ((response.status===403 && data?.code==='FORBIDDEN') || response.status===404) return null
  throw Error('Could not load Rescue details')
}

export function rescueDetail(id, data, companyId, now=Date.now()) {
  if (!data) return {state:'missing',row:null}
  const confirmed=confirmedRescueTrip(id,data,companyId)
  if (confirmed) return {state:'ready',row:confirmed}
  if (data.code==='PII_LOCKED_UNTIL_PASSENGER_CONFIRM' || (data.ok && data.accepted_by_company_id===companyId)) {
    const state=waitingState(data,now)
    return state==='waiting' ? {state:'ready',row:previewTrip(id,data)} : {state,row:null}
  }
  return {state:'missing',row:null}
}
