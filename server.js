import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { cleanUsage, isDate } from './usage.js'

import { demoReports } from './data/demo.js'

const localFile = new URL('./data/service-usage.json', import.meta.url)
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
}
const assets = new Map(
  [
    'index.html',
    'app.js',
    'metrics.js',
    'filters.js',
    'charts.js',
    'styles.css',
    'mark.svg',
    'inter-latin-wght-normal.woff2',
  ].map((name) => ['/' + name, new URL('./public/' + name, import.meta.url)]),
)

function api(usage, params, send) {
  const service = params.get('service')?.trim().toLowerCase()
  const from = params.get('from') ?? usage.from
  const to = params.get('to') ?? usage.to
  if (!isDate(from) || !isDate(to) || from > to || from < usage.from || to > usage.to) {
    return send(400, { error: `Choose an inclusive range between ${usage.from} and ${usage.to}.` })
  }
  if (service && !usage.services.includes(service)) return send(400, { error: 'Unknown service' })
  const matches = (item) =>
    (!service || service === item.service) && item.date >= from && item.date <= to
  send(200, {
    demo: usage.demo,
    from,
    to,
    services: service ? [service] : usage.services,
    rows: usage.rows.filter(matches),
    issues: usage.issues.filter(matches),
  })
}

function createHandler({ demo }) {
  const source = demo ? demoReports() : JSON.parse(readFileSync(localFile, 'utf8'))
  const usage = { ...cleanUsage(source), demo }
  return (req, res) => {
    function send(status, body, type = 'application/json; charset=utf-8') {
      res.writeHead(status, {
        'Content-Type': type,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        'Cache-Control': 'no-cache',
      })
      res.end(Buffer.isBuffer(body) ? body : JSON.stringify(body))
    }
    if (!['GET', 'HEAD'].includes(req.method)) return send(405, { error: 'Read-only API' })
    let url
    try {
      url = new URL(req.url, 'http://localhost')
    } catch {
      return send(400, { error: 'Invalid URL' })
    }
    if (url.pathname === '/api/usage') return api(usage, url.searchParams, send)
    const path = url.pathname === '/' ? '/index.html' : url.pathname
    if (!assets.has(path)) return send(404, { error: 'Not found' })
    try {
      send(200, readFileSync(assets.get(path)), mime[extname(path)])
    } catch {
      send(500, { error: 'Unable to read asset' })
    }
  }
}

// The hosted entry point must never load a developer's local usage snapshot.
export default createHandler({ demo: true })

export function dashboardServer({ demo = !existsSync(localFile) } = {}) {
  return createServer(createHandler({ demo }))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3000)
  dashboardServer().listen(port, '127.0.0.1', () =>
    console.log(`Pulseboard at http://127.0.0.1:${port}`),
  )
}
