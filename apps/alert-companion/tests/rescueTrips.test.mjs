import test from 'node:test'
import assert from 'node:assert/strict'
import {cleanRescueFare, confirmedRescueTrip, fetchRescueDetails, rescueDetail, rescueOpportunity, rescueRequestId} from '../src/rescueTrips.mjs'

const company='company-winner'
const id='rescue-1'
const now=Date.parse('2026-12-03T10:00:00Z')
const preview={
  preview_pickup_label:'Pickup district',
  preview_dropoff_label:'Destination district',
  preview_ride_datetime:'2026-12-03T10:25:00Z',
  preview_estimated_price:'\u00e2\u201a\u00ac83.39',
  passenger_confirm_status:'WAITING_PASSENGER_CONFIRMATION',
  passenger_confirm_deadline_at:'2026-12-03T10:30:00Z',
}
const waiting={...preview,ok:false,code:'PII_LOCKED_UNTIL_PASSENGER_CONFIRM'}
const confirmed={...preview,ok:true,rescue_status:'ACCEPTED',passenger_confirm_status:'CONFIRMED',accepted_by_company_id:company,
  booking:{id:'booking-1', pickup_address:'Exact pickup',dropoff_address:'Exact destination',driver_pickup_status:'ARRIVED',customer_phone:'not-needed'}}

test('repair the corrupted euro symbol without changing the amount',()=>{
  for (const prefix of ['€','\u00e2\u201a\u00ac','\u00e2\u0082\u00ac']) assert.equal(cleanRescueFare(prefix+'83.39'),'€83.39')
  assert.equal(cleanRescueFare('€1 083,39'),'€1 083,39')
  assert.equal(cleanRescueFare('83.39 EUR'),'83.39 EUR')
  assert.equal(cleanRescueFare(null),null)
})

test('retain only the accepted winner’s waiting and confirmed opportunities',()=>{
  const base={status:'ACCEPTED',company_id:company,rescue_request_id:id,rescue:{...preview,status:'ACCEPTED',accepted_by_company_id:company}}
  const result=rescueOpportunity(base,company,now)
  assert.equal(result.phase,'waiting')
  assert.equal(result.trip.preview_fare,'€83.39')
  assert.equal(rescueRequestId(result.trip.id),id)
  assert.equal(rescueRequestId('booking-1'),null)
  assert.equal(rescueOpportunity(base,'different-company',now),null)
  assert.equal(rescueOpportunity({...base,status:'OFFERED'},company,now),null)
  assert.equal(rescueOpportunity(base,company,Date.parse(preview.passenger_confirm_deadline_at)),null)
  assert.equal(rescueOpportunity({...base,rescue:{...base.rescue,passenger_confirm_status:'CONFIRMED'}},company,now).phase,'confirmed')
})

test('keep details locked while waiting, then restore navigation data only for a valid current trip',()=>{
  const pending=rescueDetail(id,{...waiting,booking:confirmed.booking},company,now)
  assert.equal(pending.row.waiting,true)
  assert.equal(pending.row.pickup_address,'Pickup district')
  assert.equal(pending.row.driver_pickup_status,undefined)
  const next=rescueDetail(id,confirmed,company,now)
  assert.equal(next.row.pickup_address,'Exact pickup')
  assert.equal(next.row.driver_pickup_status,'ARRIVED')
  assert.equal(next.row.customer_phone,undefined)
  assert.equal(confirmedRescueTrip(id,{...confirmed,booking:{...confirmed.booking,completed_at:'now'}},company),null)
  assert.equal(confirmedRescueTrip(id,confirmed,'not-the-company'),null)
  assert.equal(rescueDetail(id,{...waiting,passenger_confirm_status:'CANCELLED_BY_PASSENGER'},company,now).state,'cancelled')
  assert.equal(rescueDetail(id,waiting,company,Date.parse(preview.passenger_confirm_deadline_at)).state,'expired')
})

test('use the existing authenticated details route and distinguish locked, missing and retryable states',async()=>{
  const wrap=(status,data)=>async(url,request)=>{
    assert.equal(url,'https://taxio.example/api/rescue')
    assert.equal(request.headers.Authorization,'Bearer mock-token')
    assert.deepEqual(JSON.parse(request.body),{action:'winner_details',rescueRequestId:id})
    return {status,ok:status===200,json:async()=>data}
  }
  const opts=['https://taxio.example','mock-token',id]
  assert.deepEqual(await fetchRescueDetails(...opts,wrap(403,waiting)),waiting)
  assert.equal(await fetchRescueDetails(...opts,wrap(403,{code:'FORBIDDEN'})),null)
  await assert.rejects(fetchRescueDetails(...opts,wrap(500,{ok:false})))
})
