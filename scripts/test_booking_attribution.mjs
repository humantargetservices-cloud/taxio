import test from 'node:test'
import assert from 'node:assert/strict'
import { bookingAttributionLabel, labelFromBookingRequest, queueBookingAttribution } from '../api/_bookingAttribution.js'
const request = (referer, host='leuven.taxio.be') => ({headers:{referer,host}})

test('reads tagged QR, sharing and paid Google without storing campaign tokens',()=>{
 assert.equal(bookingAttributionLabel('?src=qr'), 'qr')
 assert.equal(bookingAttributionLabel('?taxio_source=share'), 'share')
 assert.equal(bookingAttributionLabel('?gclid=synthetic'), 'google_ads')
 assert.equal(bookingAttributionLabel('?utm_source=google&utm_medium=cpc'), 'google_ads')
 assert.equal(bookingAttributionLabel('?utm_source=google&utm_medium=organic'), null)
 assert.equal(bookingAttributionLabel('?src=share&gclid=synthetic'), 'share')
 assert.equal(labelFromBookingRequest(request('https://leuven.taxio.be/?src=qr')), 'qr')
 assert.equal(labelFromBookingRequest(request('https://www.taxio.be/book/leuven?gclid=synthetic','www.taxio.be')), 'google_ads')
 assert.equal(labelFromBookingRequest(request('https://leuven.taxio.be/')), null)
 assert.equal(labelFromBookingRequest(request('https://www.taxio.be/?gclid=synthetic','www.taxio.be')), null)
 assert.equal(labelFromBookingRequest(request('https://leuven.staging.taxio.be/?src=qr','leuven.staging.taxio.be')), null)
 assert.equal(labelFromBookingRequest(request('https://other.invalid/?src=qr')), null)
 assert.equal(labelFromBookingRequest(request('https://www.taxio.be/lessons?src=qr')), null)
 assert.equal(labelFromBookingRequest(request(undefined)), null)
})

test('only committed submissions schedule one bounded, non-blocking label write',async()=>{
 const writes=[], pending=[]
 const supabase={from(table){
   assert.equal(table,'admin_booking_attribution')
   return {upsert(row,opt){writes.push([row,opt]);return {abortSignal:async(signal)=>{assert.ok(signal instanceof AbortSignal);return {error:null}}}}}
 }}
 const req=request('https://leuven.taxio.be/?src=qr&gclid=synthetic')
 const args={supabase,req,bookingId:'sample-id'}
 assert.equal(queueBookingAttribution({...args,status:'draft'},x=>pending.push(x)),false)
 assert.equal(queueBookingAttribution({...args,status:'new'},x=>pending.push(x)),true)
 assert.deepEqual(writes,[])
 await Promise.all(pending)
 assert.deepEqual(writes,[[{booking_id:'sample-id',source:'qr'},{onConflict:'booking_id',ignoreDuplicates:true}]])
})

test('storage failure and runtime waitUntil failure do not disrupt bookings',async()=>{
 const pending=[]
 const args={req:request('https://leuven.taxio.be/?src=qr'),bookingId:'stub-id',status:'new',supabase:{from(){throw new Error('test unavailable')}}}
 assert.equal(queueBookingAttribution(args,x=>pending.push(x)),true)
 await assert.doesNotReject(Promise.all(pending))
 assert.doesNotThrow(()=>queueBookingAttribution(args,()=>{throw new Error('context unavailable')}))
})
