import assert from 'node:assert/strict'
import { test } from 'node:test'
import { belgiumPickupIso, isDatetimeLocalInPast } from '../src/lib/belgiumTime.js'

test('Brussels pickup times use the correct seasonal offset on a foreign phone', (t) => {
  const originalZone = process.env.TZ
  t.after(() => {
    if (originalZone === undefined) delete process.env.TZ
    else process.env.TZ = originalZone
  })
  process.env.TZ = 'Asia/Dubai'
  t.mock.method(Date, 'now', () => Date.parse('2026-12-21T17:00:00Z'))
  assert.equal(isDatetimeLocalInPast('2026-12-21T18:15'), false)
  assert.equal(isDatetimeLocalInPast('2026-12-21T17:54'), true)
  assert.equal(belgiumPickupIso('2026-12-21T18:15'), '2026-12-21T17:15:00.000Z')
  assert.equal(belgiumPickupIso('2027-07-01T00:15'), '2027-06-30T22:15:00.000Z')
})

test('Brussels daylight saving transitions reject missing times and handle repeated times', (t) => {
  assert.equal(belgiumPickupIso('2026-03-29T02:15'), null)
  const clock = t.mock.method(Date, 'now', () => Date.parse('2026-10-24T23:00:00Z'))
  assert.equal(belgiumPickupIso('2026-10-25T02:15'), '2026-10-25T00:15:00.000Z')
  clock.mock.mockImplementation(() => Date.parse('2026-10-25T01:00:00Z'))
  assert.equal(belgiumPickupIso('2026-10-25T02:15'), '2026-10-25T01:15:00.000Z')
})

test('scheduled pickup grace includes exactly five minutes', t => {
  const time = Date.parse('2026-12-21T17:00:00Z')
  const clock = t.mock.method(Date, 'now', () => time)
  assert.equal(isDatetimeLocalInPast('2026-12-21T17:55'), false)
  clock.mock.mockImplementation(() => time + 1)
  assert.equal(isDatetimeLocalInPast('2026-12-21T17:55'), true)
})
