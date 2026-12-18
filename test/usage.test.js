import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { demoReports } from '../data/demo.js'
import { cleanUsage } from '../usage.js'
import { calendar, health, summarize, serviceSummary } from '../public/metrics.js'
import hostedHandler, { dashboardServer } from '../server.js'
import { dateRange } from '../public/filters.js'

test('calendar labels handle one day, month boundaries and a year boundary', () => {
  assert.equal(dateRange('2025-01-04', '2025-01-04'), 'Jan 4, 2025')
  assert.equal(dateRange('2025-01-04', '2025-01-10', false), 'Jan 4–10')
  assert.equal(dateRange('2025-01-30', '2025-02-01'), 'Jan 30 – Feb 1, 2025')
  assert.equal(dateRange('2024-12-31', '2025-01-01'), 'Dec 31, 2024 – Jan 1, 2025')
})

const source = demoReports()
const { rows, issues, services, from, to } = cleanUsage(source)
const dates = calendar(from, to)

test('the snapshot reconciles to 239 usable daily reports across eight services', () => {
  assert.equal(services.length, 8)
  assert.equal(dates.length, 30)
  const totals = summarize(rows)
  assert.equal(totals.reports, 239)
  assert.equal(totals.requests, 43944388)
  assert.equal(totals.errors, 200129)
  assert.equal(totals.rate, (200129 / 43944388) * 100)
  assert.equal(totals.cost, 17357.1)
  assert.equal(totals.latencyCount, 237)
  assert.equal(totals.costCount, 238)
  assert.equal(issues.length, 6)
})

test('exact duplicates count once and inconsistent casing cannot displace a frequent spelling', () => {
  assert.deepEqual(cleanUsage([...source].reverse()).rows, rows)
  const checkout = rows.filter((r) => r.service === 'checkout')
  assert.equal(checkout.length, 30)
  assert.equal(checkout[5].requests, 82861)
  assert.equal(checkout[21].requests, 113228)
  assert.equal(issues.filter((i) => i.reason === 'Duplicate row').length, 1)
  assert.equal(issues.filter((i) => i.reason === 'Conflicting report').length, 1)
})

test('invalid cost and missing p95 do not erase valid fields or turn into zeros', () => {
  const catalog = rows.find((r) => r.service === 'catalog' && r.date === '2026-09-08')
  assert.equal(summarize([catalog]).cost, null)
  assert.equal(catalog.requests, 360314)
  const media = rows.find((r) => r.service === 'thumbnails' && r.date === '2026-09-04')
  assert.equal(summarize([media]).latency, null)
  assert.equal(summarize([media, catalog]).latency, 184)
  assert.equal(summarize([media, catalog]).cost, 86.51)
})

test('gaps stay unknown and block incomplete comparisons', () => {
  const gateway = serviceSummary('edge', rows, dates)
  assert.equal(gateway.days[21].requests, null)
  assert.equal(gateway.days[21].partial, true)
  assert.equal(gateway.comparison, null)
  assert.equal(health(summarize([]).rate), 'Unknown')
  assert.equal(summarize([{ requests: 0, errors: 0, cost_usd: 0 }]).rate, null)
})

test('error rates are weighted by traffic and health boundaries use unrounded rates', () => {
  const result = summarize([
    { requests: 990, errors: 0 },
    { requests: 10, errors: 10 },
  ])
  assert.equal(result.rate, 1)
  assert.equal(health(result.rate), 'Degraded')
  assert.equal(health(0.75), 'Watch')
  assert.equal(health(0.749), 'Healthy')
})

test('catalog regression uses two adjacent complete weeks', () => {
  const { recent, prior, span } = serviceSummary('catalog', rows, dates).comparison
  assert.equal(span, 7)
  assert.equal(recent.errors, 62106)
  assert.equal(recent.rate.toFixed(2), '3.02')
  assert.equal(prior.rate.toFixed(2), '1.08')
  assert.equal(Math.round(recent.latency), 772)
})

async function listen(t, server) {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port
}

test('the production default export serves HTML and only the public demo', async (t) => {
  assert.equal(typeof hostedHandler, 'function')
  const base = await listen(t, createServer(hostedHandler))
  const home = await fetch(base + '/')
  assert.equal(home.status, 200)
  assert.match(await home.text(), /<title>Pulseboard/)
  const usage = await (await fetch(base + '/api/usage')).json()
  assert.equal(usage.demo, true)
  assert.deepEqual(usage.rows, rows)
  assert.equal((await fetch(base + '/data/service-usage.json')).status, 404)
})

test('GET usage filters inclusively and validates query parameters', async (t) => {
  const base = await listen(t, dashboardServer({ demo: true }))
  const get = (query) => fetch(base + '/api/usage?' + query)
  const result = await (await get('service=Catalog&from=2026-09-08&to=2026-09-09')).json()
  assert.deepEqual(
    result.rows.map((r) => r.date),
    ['2026-09-08', '2026-09-09'],
  )
  assert.equal(result.demo, true)
  assert.equal(result.issues.length, 1)
  for (const query of [
    'from=2026-02-31',
    'to=2026-10-01',
    'service=nothing',
    'from=2026-09-23&to=2026-09-09',
  ]) {
    assert.equal((await get(query)).status, 400)
  }
  assert.equal((await fetch(base + '/')).status, 200)
  for (const script of ['app', 'charts', 'filters', 'metrics']) {
    const asset = await fetch(base + '/' + script + '.js')
    assert.equal(asset.status, 200)
    assert.match(asset.headers.get('content-type'), /javascript/)
  }
  assert.equal((await fetch(base + '/data/service-usage.json')).status, 404)
  assert.equal((await fetch(base + '/api/usage', { method: 'POST' })).status, 405)
})
