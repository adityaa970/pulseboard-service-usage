export function calendar(from, to) {
  const days = []
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86400000) {
    days.push(new Date(t).toISOString().slice(0, 10))
  }
  return days
}

export function summarize(rows) {
  const sum = (key) => rows.reduce((total, row) => total + (row[key] ?? 0), 0)
  const requests = rows.length ? sum('requests') : null
  const errors = rows.length ? sum('errors') : null
  const latencyCount = rows.filter((r) => r.p95_ms != null).length
  const costs = rows.filter((r) => r.cost_usd != null)
  const cents = costs.reduce((total, r) => total + Math.round(r.cost_usd * 100), 0)
  return {
    requests,
    errors,
    rate: requests ? (errors / requests) * 100 : null,
    latency: latencyCount ? sum('p95_ms') / latencyCount : null,
    cost: costs.length ? cents / 100 : null,
    reports: rows.length,
    latencyCount,
    costCount: costs.length,
  }
}

export function timeline(rows, dates, count) {
  return dates.map((date) => {
    const daily = summarize(rows.filter((r) => r.date === date))
    return { ...daily, date, partial: daily.reports < count }
  })
}

export function health(rate) {
  if (rate == null) return 'Unknown'
  if (rate >= 1) return 'Degraded'
  if (rate >= 0.75) return 'Watch'
  return 'Healthy'
}

export function serviceSummary(service, rows, dates) {
  const selected = rows.filter((r) => r.service === service)
  const summary = summarize(selected)
  const span = Math.min(7, Math.floor(dates.length / 2))
  const recent = summarize(selected.filter((r) => r.date >= dates.at(-span)))
  const prior = summarize(
    selected.filter((r) => r.date >= dates.at(-2 * span) && r.date < dates.at(-span)),
  )
  const comparison =
    span && recent.reports === span && prior.reports === span ? { recent, prior, span } : null
  return {
    service,
    ...summary,
    comparison,
    health: health(summary.rate),
    days: timeline(selected, dates, 1),
    region: selected[0]?.region,
  }
}
