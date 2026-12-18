import { calendar } from './public/metrics.js'

export function isDate(value) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  )
}

const validNumber = (value) => Number.isFinite(value) && value >= 0
const canonical = (name) => name.trim().toLowerCase()

// Input contract: a service reports one daily total for each region.
export function cleanUsage(source) {
  const issues = []
  const groups = new Map()
  const spellings = new Map()
  for (const row of source) {
    const { date, service, region, requests, errors } = row
    if (
      !isDate(date) ||
      !service?.trim() ||
      !region?.trim() ||
      !Number.isSafeInteger(requests) ||
      !Number.isSafeInteger(errors) ||
      errors < 0 ||
      requests < errors
    ) {
      issues.push({
        date,
        service,
        reason: 'Invalid record',
        detail: 'Excluded a row with invalid identifiers, date or counts.',
      })
      continue
    }
    const key = JSON.stringify([date, canonical(service), region])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
    spellings.set(service, 1 + (spellings.get(service) || 0))
  }

  const rows = []
  for (const candidates of groups.values()) {
    // A one-off casing variant can collide with a regular report.
    // Prefer the most frequent source spelling, then the first row on ties.
    candidates.sort((a, b) => spellings.get(b.service) - spellings.get(a.service))
    const [first, ...rest] = candidates
    const { date, region, requests, errors, p95_ms, cost_usd } = first
    const service = canonical(first.service)
    const flag = (reason, detail) => issues.push({ date, service, reason, detail })
    for (const other of rest) {
      if (['requests', 'errors', 'cost_usd', 'p95_ms'].every((key) => first[key] === other[key])) {
        flag('Duplicate row', 'Counted the identical daily report once.')
      } else {
        flag(
          'Conflicting report',
          `Excluded “${other.service}” (${other.requests.toLocaleString('en-US')} requests). Kept “${first.service}” based on spelling frequency, then source order. Verify the original label.`,
        )
      }
    }
    if (!validNumber(p95_ms))
      flag('Missing latency', 'Omitted this p95 reading from the average. Kept the other metrics.')
    if (!validNumber(cost_usd))
      flag(
        'Invalid cost',
        'Excluded a missing or negative cost from spend. Check for a possible credit.',
      )
    rows.push({
      date,
      service,
      region,
      requests,
      errors,
      p95_ms: validNumber(p95_ms) ? p95_ms : null,
      cost_usd: validNumber(cost_usd) ? Math.round(cost_usd * 100) / 100 : null,
    })
  }
  if (!rows.length) throw new Error('No usable service records')
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service))
  const services = [...new Set(rows.map((r) => r.service))].sort()
  const from = rows[0].date,
    to = rows.at(-1).date
  const observed = new Set(rows.map((r) => r.date + r.service))
  for (const date of calendar(from, to)) {
    for (const service of services) {
      if (!observed.has(date + service)) {
        issues.push({
          date,
          service,
          reason: 'Missing report',
          detail: 'Left a gap. No traffic, latency or cost was inferred for this day.',
        })
      }
    }
  }
  issues.sort((a, b) => String(a.date).localeCompare(String(b.date)))
  return { from, to, services, rows, issues }
}
