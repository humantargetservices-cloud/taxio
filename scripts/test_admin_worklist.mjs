import test from 'node:test'
import assert from 'node:assert/strict'
import {aggregateRideWorklist, readAdminRideWorklist} from '../api/_adminRideWorklist.js'
import { currentDayLocal, renderCompanyQuickPanel, renderWorklistRows, saveWorklistFollowup, readWorklistFollowups, worklistReason } from '../src/lib/adminWorklist.js'

const company=(id,name=id)=>({id,name,slug:id,status:'approved'})
const A=company('a','Company A'),B=company('b','Company B'),X={...company('x','Store fixture'),dev_fixture:true}
const booking=(id,company_id,status='new',completed_at=null)=>({id,company_id,status,completed_at,created_at:'2026-12-10T12:00:00Z'})

test('verified completion only, fixture excluded, cross-company Rescue counted once',()=>{
 const bookings=[booking('1','a','accepted','2026-12-10'),booking('2','a','accepted','2026-12-10'),booking('3','b','accepted','2026-12-10'),booking('4','a','draft'),booking('5','x','accepted','2026-12-10'),booking('2','a','accepted','2026-12-10'),booking('6','a','rejected')]
 const rescues=[{booking_request_id:'2',original_company_id:'a',status:'ACCEPTED',passenger_confirm_status:'CONFIRMED',accepted_by_company_id:'b'},
 {booking_request_id:'3',original_company_id:'b',status:'ACCEPTED',passenger_confirm_status:'WAITING_PASSENGER_CONFIRMATION',accepted_by_company_id:'a'}]
 const r=aggregateRideWorklist({companies:[A,B,X],bookings,rescues,attribution:[{booking_id:'2',source:'qr'},{booking_id:'3',source:'google_ads'},{booking_id:'4',source:'share'}]})
 assert.deepEqual(r.totals,{requested:4,completed:3,viaRescue:1,unassignedCompletion:1})
 assert.equal(r.companies.length,2)
 const [a,b]=r.companies
 assert.equal(a.requested,3); assert.equal(a.fulfilled,1); assert.equal(a.notAccepted,1); assert.equal(a.unknownSource,2)
 assert.deepEqual(r.sources.requested,{google_ads:1,qr:1,share:0,unknown:2})
 assert.deepEqual(r.sources.completed,{google_ads:1,qr:1,share:0,unknown:1})
 assert.equal(b.requested,1); assert.equal(b.fulfilled,1); assert.equal(b.rescueFulfilled,1)
 assert.equal(b.recent.find(x=>x.id==='2').original_company_id,'a')
 assert.equal(b.recent.find(x=>x.id==='2').fulfilled_company_id,'b')
})
test('keyset reads continue beyond API cap and keep recent detail bounded',async ()=>{
 const data={companies:[A],booking_requests:Array.from({length:1102},(_,i)=>booking(String(i+1).padStart(6,'0'),'a')),rescue_requests:[],admin_booking_attribution:[]}
 const db={from(table) {
   let rows=data[table]
   const q={select(){return q},order(){return q},limit(){return q},
    gt(k,v){rows=rows.filter(r=>r[k]>v);return q},gte(){return q},lte(){return q},
    in(k,v){rows=rows.filter(r=>v.includes(r[k]));return q},
    then(resolve){resolve({data:rows.slice(0,83)})}}
   return q
 }}
 const r=await readAdminRideWorklist(db)
 assert.equal(r.totals.requested,1102)
 assert.equal(r.companies[0].recent.length,10)
})
test('threshold, due, and no-data reasons; suspended do not enter queues',()=>{
 const today='2026-12-12'
 assert.equal(worklistReason(A,{fulfilled:2,requested:2},null,today)[0],'monitor')
 assert.equal(worklistReason(A,{fulfilled:3,requested:3},null,today)[0],'subscription')
 assert.equal(worklistReason(A,null,null,today)[0],'unavailable')
 assert.equal(worklistReason(A,null,{due:today},today)[0],'due')
 const s=renderWorklistRows([{...A,status:'suspended'},B],new Map([['a',{fulfilled:4}],['b',{fulfilled:3,requested:4}]]),new Map(),{today,filter:'subscription'})
 assert.equal(s.selected,'b')
 assert.doesNotMatch(s.html,/Company A/)
})
test('browser-only dates are account scoped, validated and escaped',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}
 assert.ok(saveWorklistFollowup(storage,'staff','a',{due:'2026-12-15',last:'2026-02-31'}))
 assert.deepEqual(readWorklistFollowups(storage,'staff').get('a'),{due:'2026-12-15',last:''})
 assert.equal(readWorklistFollowups(storage,'other-staff').size,0)
 assert.equal(saveWorklistFollowup(null,'staff','a',{}),false)
 assert.doesNotMatch(renderCompanyQuickPanel({...A,name:'<img src=x>'},null,null,currentDayLocal()),/<img src=x>/)
})
