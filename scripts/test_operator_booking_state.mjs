import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { alertPresentation, classifyBooking, isActionableRescue, routeOpenedAlert, secondsRemaining } from '../apps/operator/src/utils/bookingState.ts'
import { isProductionTarget, liveActionsEnabled } from '../apps/operator/src/utils/environment.ts'

const now = Date.parse('2026-10-27T12:00:00Z')

test('a new booking with a future server deadline is actionable', () => {
  assert.equal(classifyBooking({ id: '1', status: 'new', decision_deadline_at: '2026-10-27T12:00:20Z' }, now), 'actionable')
})
test('a new booking with no deadline is not actionable', () => {
  assert.equal(classifyBooking({ id: '1', status: 'new', decision_deadline_at: null }, now), 'expired')
})
test('an expired deadline is not actionable and reports zero seconds', () => {
  assert.equal(classifyBooking({ id: '1', status: 'new', decision_deadline_at: '2026-10-27T11:59:00Z' }, now), 'expired')
  assert.equal(secondsRemaining('2026-10-27T11:59:00Z', now), 0)
})
test('accepted and completed trips are classified separately', () => {
  assert.equal(classifyBooking({ id: '1', status: 'accepted' }, now), 'accepted')
  assert.equal(classifyBooking({ id: '1', status: 'accepted', completed_at: '2026-10-27T11:00:00Z' }, now), 'completed')
})
test('rescue offers use the server status OFFERED', () => {
  assert.equal(isActionableRescue('OFFERED', '2026-10-27T12:00:30Z', now), true)
  assert.equal(isActionableRescue('pending', '2026-10-27T12:00:30Z', now), true)
  assert.equal(isActionableRescue('MISSED', '2026-10-27T12:00:30Z', now), false)
  assert.equal(isActionableRescue('OFFERED', '2026-10-27T11:00:00Z', now), false)
})
test('production hosts are refused', () => {
  assert.equal(isProductionTarget('https://www.taxio.be'), true)
  assert.equal(isProductionTarget('https://gdiamipqrhxbmrcsnqdk.supabase.co'), true)
  assert.equal(isProductionTarget('https://amigo.taxio.be'), true)
  assert.equal(isProductionTarget('https://staging.taxio.be'), false)
  assert.equal(liveActionsEnabled(), false)
})

test('the operator client does not embed a production connection URL', () => {
  const forbidden = ['https://taxio.be', 'https://www.taxio.be', 'https://gdiamipqrhxbmrcsnqdk.supabase.co']
  const root = fileURLToPath(new URL('../apps/operator', import.meta.url))
  const files = []
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === 'android' || name === 'ios') continue
      const path = dir + '/' + name
      if (statSync(path).isDirectory()) walk(path)
      else if (/\.(tsx?|jsx?|json)$/.test(name)) files.push(path)
    }
  }
  walk(root)
  const hits = []
  for (const path of files) {
    const text = readFileSync(path, 'utf8')
    for (const value of forbidden) {
      if (text.includes(value)) hits.push(path.slice(root.length + 1) + ' contains ' + value)
    }
  }
  assert.deepEqual(hits, [])
})

test('an opened alert refetches into the current offer and never accepts an expired one', () => {
  const future = { id: 'b1', status: 'new', decision_deadline_at: '2026-10-27T12:00:30Z' }
  const expired = { id: 'b1', status: 'new', decision_deadline_at: '2026-10-27T11:00:00Z' }
  const accepted = { id: 'b1', status: 'accepted', decision_deadline_at: '2026-10-27T11:00:00Z' }
  assert.equal(routeOpenedAlert({ eventType: 'company_booking_new', booking: future, nowMs: now }), 'open-booking')
  assert.equal(routeOpenedAlert({ eventType: 'company_booking_new', booking: expired, nowMs: now }), 'expired')
  assert.equal(routeOpenedAlert({ eventType: 'company_booking_new', booking: accepted, nowMs: now }), 'open-trip')
  assert.equal(routeOpenedAlert({ eventType: 'company_booking_new', booking: { id: 'b1', status: 'cancelled' }, nowMs: now }), 'unavailable')
  assert.equal(routeOpenedAlert({ eventType: 'company_booking_new', booking: null, nowMs: now }), 'unavailable')
  assert.equal(routeOpenedAlert({ eventType: 'rescue_opportunity_new', rescue: { status: 'OFFERED', expires_at: '2026-10-27T12:00:30Z' }, nowMs: now }), 'open-rescue')
  assert.equal(routeOpenedAlert({ eventType: 'rescue_opportunity_new', rescue: { status: 'ACCEPTED', expires_at: '2026-10-27T12:00:30Z' }, nowMs: now }), 'unavailable')
  assert.equal(routeOpenedAlert({ eventType: 'rescue_opportunity_new', rescue: null, nowMs: now }), 'unavailable')
  assert.equal(routeOpenedAlert({ eventType: 'operator_test', booking: null, nowMs: now }), 'test')
  assert.equal(routeOpenedAlert({ eventType: 'operator_test', booking: future, nowMs: now }), 'test')
  assert.equal(alertPresentation('operator_test'), 'test')
  assert.equal(alertPresentation('company_booking_new'), 'offer')
  assert.equal(alertPresentation('rescue_opportunity_new'), 'offer')
  assert.equal(alertPresentation('passenger_cancelled'), 'other')
  assert.equal(alertPresentation('something_else'), 'other')
})

test('the signature alert is one original 5 to 6 second cue', () => {
  const wav = readFileSync(new URL('../apps/operator/assets/taxio_offer.wav', import.meta.url))
  const rate = wav.readUInt32LE(24)
  const dataBytes = wav.readUInt32LE(40)
  const seconds = dataBytes / (rate * 2)
  assert.ok(seconds >= 5 && seconds <= 6, 'expected a 5–6 second signature, got ' + seconds)
})
