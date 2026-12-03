import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { getEventEndInstant, isEventPast } from './eventTime.js'

// Fixed reference instant used throughout — tests never depend on the
// actual current clock.
const REF = new Date('2026-09-08T12:00:00.000Z') // = Sept 8, 8:00 PM Asia/Manila

describe('getEventEndInstant — explicit endDatetime (the real schema shape)', () => {
  test('uses endDatetime directly when present', () => {
    const event = { endDatetime: '2026-09-08T10:00:00.000Z' }
    const end = getEventEndInstant(event)
    assert.equal(end.toISOString(), '2026-09-08T10:00:00.000Z')
  })

  test('ignores date/duration fallbacks when endDatetime is present', () => {
    const event = { endDatetime: '2026-09-08T10:00:00.000Z', date: '2026-01-01', startDatetime: '2026-01-01T00:00:00.000Z', durationMinutes: 60 }
    const end = getEventEndInstant(event)
    assert.equal(end.toISOString(), '2026-09-08T10:00:00.000Z')
  })
})

describe('getEventEndInstant — fallback hierarchy (defensive; not exercised by current schema)', () => {
  test('date + endTime combine in Asia/Manila', () => {
    const event = { date: '2026-09-08', endTime: '17:00' }
    const end = getEventEndInstant(event)
    // 5:00 PM Asia/Manila = 09:00 UTC
    assert.equal(end.toISOString(), '2026-09-08T09:00:00.000Z')
  })

  test('startDatetime + durationMinutes', () => {
    const event = { startDatetime: '2026-09-08T08:00:00.000Z', durationMinutes: 90 }
    const end = getEventEndInstant(event)
    assert.equal(end.toISOString(), '2026-09-08T09:30:00.000Z')
  })

  test('date-only falls back to end of the Philippine calendar day (11:59:59.999 PM Asia/Manila)', () => {
    const event = { date: '2026-09-08' }
    const end = getEventEndInstant(event)
    // Sept 8, 23:59:59.999 Asia/Manila = Sept 8, 15:59:59.999 UTC
    assert.equal(end.toISOString(), '2026-09-08T15:59:59.999Z')
  })

  test('startDatetime-only (no end info) also falls back to end of its Philippine calendar day', () => {
    const event = { startDatetime: '2026-09-08T00:00:00.000Z' } // = Sept 8, 8:00 AM Manila
    const end = getEventEndInstant(event)
    assert.equal(end.toISOString(), '2026-09-08T15:59:59.999Z')
  })

  test('nothing usable returns null', () => {
    assert.equal(getEventEndInstant({}), null)
    assert.equal(getEventEndInstant(null), null)
  })
})

describe('isEventPast — boundary correctness around the exact Manila-midnight instant', () => {
  test('one millisecond before Philippine midnight is still the same (not-yet-past) day', () => {
    const event = { endDatetime: '2026-09-08T15:59:59.999Z' } // Sept 8, 11:59:59.999 PM Manila
    const now = new Date('2026-09-08T15:59:59.998Z')
    assert.equal(isEventPast(event, now), false)
  })

  test('the exact Philippine-midnight instant is past', () => {
    const event = { endDatetime: '2026-09-08T15:59:59.999Z' }
    const now = new Date('2026-09-08T16:00:00.000Z') // Sept 9, 12:00:00 AM Manila
    assert.equal(isEventPast(event, now), true)
  })

  test('event ending before "now" is past', () => {
    const event = { endDatetime: '2026-09-08T10:00:00.000Z' }
    assert.equal(isEventPast(event, REF), true)
  })

  test('event ending after "now" is not past', () => {
    const event = { endDatetime: '2026-09-08T14:00:00.000Z' }
    assert.equal(isEventPast(event, REF), false)
  })

  test('event ending exactly at "now" is past (inclusive boundary)', () => {
    const event = { endDatetime: REF.toISOString() }
    assert.equal(isEventPast(event, REF), true)
  })

  test('a date-only event does NOT become past merely because UTC has crossed midnight, only Manila midnight', () => {
    // Sept 8 in UTC starts at 2026-09-08T00:00:00Z, but in Manila that
    // instant is still Sept 8, 8:00 AM — nowhere near end of day.
    const event = { date: '2026-09-08' }
    const utcMidnightOfSept8 = new Date('2026-09-08T00:00:00.000Z')
    assert.equal(isEventPast(event, utcMidnightOfSept8), false)
  })

  test('a date-only event becomes past at the start of the next Philippine calendar day', () => {
    const event = { date: '2026-09-08' }
    const startOfSept9Manila = new Date('2026-09-08T16:00:00.000Z')
    assert.equal(isEventPast(event, startOfSept9Manila), true)
  })

  test('invalid/missing dates are handled safely — never crashes, never silently "past"', () => {
    assert.equal(isEventPast({}, REF), false)
    assert.equal(isEventPast({ endDatetime: 'not-a-date' }, REF), false)
    assert.equal(isEventPast(null, REF), false)
    assert.equal(isEventPast(undefined, REF), false)
  })

  test('registration-safety scenario: event exactly at its end instant is rejected as past', () => {
    const event = { endDatetime: '2026-09-08T15:59:59.999Z', registrationOpen: true }
    const now = new Date('2026-09-08T15:59:59.999Z')
    assert.equal(isEventPast(event, now), true)
  })

  test('registration remains allowed one millisecond before the effective end', () => {
    const event = { endDatetime: '2026-09-08T15:59:59.999Z', registrationOpen: true }
    const now = new Date('2026-09-08T15:59:59.998Z')
    assert.equal(isEventPast(event, now), false)
  })
})
