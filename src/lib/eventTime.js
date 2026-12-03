/**
 * Shared event-time utility (backend).
 *
 * Events are never moved between "upcoming" / "past" by writing to the
 * database — classification is always derived from the current instant vs
 * the event's effective end. Philippine Standard Time (Asia/Manila, a fixed
 * UTC+08:00 with no DST) is the authoritative timezone for anything that
 * involves interpreting a *local calendar date/time* (the date-only
 * fallback below). Comparing two real instants (Date objects) needs no
 * timezone conversion at all — that's what makes `endDatetime <= now` safe
 * to evaluate directly in the database query in routes/index.js.
 */

const MANILA_OFFSET = '+08:00'

function pad(n, len = 2) {
  return String(n).padStart(len, '0')
}

// Asia/Manila has a fixed +08:00 offset (no DST), so a Manila-local
// wall-clock value can be safely converted to an exact instant by
// appending the offset to an ISO string. This is NOT the ambiguous
// `new Date('YYYY-MM-DD')` (parsed as UTC midnight) — an offset-qualified
// ISO 8601 string is unambiguous in every JS engine.
function manilaWallClockToInstant(y, m, d, hh = 0, mm = 0, ss = 0, ms = 0) {
  const iso = `${y}-${pad(m)}-${pad(d)}T${pad(hh)}:${pad(mm)}:${pad(ss)}.${pad(ms, 3)}${MANILA_OFFSET}`
  const instant = new Date(iso)
  return isNaN(instant.getTime()) ? null : instant
}

function getManilaDateParts(date) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
  })
  const out = {}
  for (const p of fmt.formatToParts(date)) if (p.type !== 'literal') out[p.type] = p.value
  return { year: +out.year, month: +out.month, day: +out.day }
}

// Accepts either a "YYYY-MM-DD" string (interpreted as a Manila calendar
// date) or a Date/ISO instant (whose OWN Manila calendar date is used).
function endOfManilaDayFor(value) {
  if (value == null) return null

  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    if (m) return manilaWallClockToInstant(+m[1], +m[2], +m[3], 23, 59, 59, 999)
    // Fall through: could still be a full ISO datetime string.
  }

  const asDate = value instanceof Date ? value : new Date(value)
  if (isNaN(asDate.getTime())) return null
  const { year, month, day } = getManilaDateParts(asDate)
  return manilaWallClockToInstant(year, month, day, 23, 59, 59, 999)
}

/**
 * Effective event-end instant, in priority order:
 *   1. Explicit `endDatetime`
 *   2. `date` + explicit `endTime` ("HH:MM"), combined in Asia/Manila
 *   3. `startDatetime` + `durationMinutes`
 *   4. End of the Philippine calendar day for `date` or `startDatetime`
 *
 * The current Event schema requires `endDatetime` on every row (see
 * prisma/schema.prisma), so branch 1 is what actually applies to real data
 * today — branches 2-4 exist defensively for any other shape this might
 * ever be called with. Returns null only if nothing usable is present;
 * callers must never treat a null effective-end as "past".
 */
export function getEventEndInstant(event) {
  if (!event) return null

  if (event.endDatetime) {
    const d = new Date(event.endDatetime)
    if (!isNaN(d.getTime())) return d
  }

  if (event.date && event.endTime) {
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(event.date)
    const timeMatch = /^(\d{2}):(\d{2})/.exec(event.endTime)
    if (dateMatch && timeMatch) {
      return manilaWallClockToInstant(+dateMatch[1], +dateMatch[2], +dateMatch[3], +timeMatch[1], +timeMatch[2], 0, 0)
    }
  }

  if (event.startDatetime && typeof event.durationMinutes === 'number') {
    const start = new Date(event.startDatetime)
    if (!isNaN(start.getTime())) return new Date(start.getTime() + event.durationMinutes * 60000)
  }

  if (event.date) return endOfManilaDayFor(event.date)
  if (event.startDatetime) return endOfManilaDayFor(event.startDatetime)

  return null
}

// Unknown effective end → never silently classified as past.
export function isEventPast(event, now = new Date()) {
  const end = getEventEndInstant(event)
  if (!end) return false
  return end.getTime() <= now.getTime()
}
