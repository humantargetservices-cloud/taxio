import test from 'node:test'
import assert from 'node:assert/strict'
import { beginAdminDashboardMount, boundedAdminRead, makeAdminCoreLoader } from '../src/lib/adminDashboardLoading.js'

test('independent admin requests start before any response arrives', async () => {
  const started = [], release = []
  const read = (name, value) => () => new Promise(resolve => {started.push(name);release.push(()=>resolve(value))})
  const core = makeAdminCoreLoader({
    listAllCompaniesForAdmin:read('companies',[]), fetchPlatformRescueFlag:read('rescue',{known:true}),
    countAllCarsAdmin:read('fleet',7), countCarsByCompanyIdsAdmin:read('companyFleet',{}),
    listBookingRequestsForAdmin:read('bookings',[]), listAbuseRateEventsForAdmin:read('abuse',[]),
  })
  const pending = core('staff',false)
  await Promise.resolve()
  assert.equal(started.length,6)
  release.forEach(fn=>fn())
  assert.equal((await pending).totalCars,7)
  await core('staff',true)
  assert.equal(started.length,6)
  const refreshed = core('staff',false)
  await Promise.resolve()
  assert.equal(started.length,12)
  release.forEach(fn=>fn())
  await refreshed
})

test('security reads are deferred on regular worklist tabs, then loaded when requested', async () => {
  let n = 0
  const core=makeAdminCoreLoader({
    listAllCompaniesForAdmin:async()=>[], fetchPlatformRescueFlag:async()=>({known:true}), countAllCarsAdmin:async()=>0,
    countCarsByCompanyIdsAdmin:async()=>({}), listBookingRequestsForAdmin:async()=>{n++;return []},
    listAbuseRateEventsForAdmin:async()=>{n++;return []},
  })
  await core('staff',false,false)
  assert.equal(n,0)
  await core('staff',true,true)
  assert.equal(n,2)
  await core('staff2',true,true)
  assert.equal(n,4)
})

test('reads cannot hang forever and old response cannot redraw abandoned tabs', async () => {
  assert.equal(await boundedAdminRead(()=>new Promise(()=>{}),'fallback',10),'fallback')
  const root={isConnected:true}
  let path=true
  const before=beginAdminDashboardMount(root,()=>path)
  const after=beginAdminDashboardMount(root,()=>path)
  assert.equal(before(),false)
  assert.equal(after(),true)
  path=false
  assert.equal(after(),false)
})
