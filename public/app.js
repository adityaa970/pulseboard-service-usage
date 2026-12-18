import { calendar, serviceSummary, summarize, timeline } from './metrics.js'
import { colors, compact, dateText, drawPlot, money, number, percent, spark } from './charts.js'

const $ = (s) => document.querySelector(s)
const all = (s) => [...document.querySelectorAll(s)]
const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  layers: 'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  shield: 'M12 2c3 2 6 3 9 3v6q0 7-9 11-9-4-9-11V5q5 0 9-3z M8 12l3 3 5-6',
  download: 'M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2z M7 3v4m10-4v4M3 10h18',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0z M16 16l5 5',
  filter:
    'M3 7h4m4 0h10M3 17h10m4 0h4 M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5',
  sparkles: 'M10 4q1 9 9 9-8 1-9 9-1-8-9-9 8-1 9-9zM19 1v6m-3-3h6M4 3v3M2.5 4.5h3',
  requests: 'M2 12h5l3-9 4 18 3-9h5',
  rate: 'M10.3 4q1.7-3 3.4 0l8 14q1.4 3-1.7 3H4q-3 0-1.7-3zM12 9v4m0 3.5v.5',
  cost: 'M12 2v20m5-16H9.5a3.25 3.25 0 0 0 0 6h5a3.25 3.25 0 0 1 0 6H6',
  close: 'M6 6l12 12M6 18 18 6',
  arrow: 'M3 12h17M14 6l6 6-6 6',
  sort: 'M8 20V4l-4 4m12-4v16l4-4',
  asc: 'M12 20V4m-6 6 6-6 6 6',
  desc: 'M12 4v16m-6-6 6 6 6-6',
  file: 'M5 3h9l5 5v13H5z M13 3v6h6M9 13h6m-6 4h4',
  image: 'M3 3h18v18H3z M3 18l6-6 4 4 3-3 5 5M15 8a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  card: 'M2 5h20v14H2zM2 10h20M6 15h3',
  world: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  bell: 'M4 17q2-2 2-8a6 6 0 0 1 12 0q0 6 2 8zM10 20q2 3 4 0',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2',
  book: 'M5 19V5q0-2 2-2h12v18H7q-4-2 0-4h12M9 7h6',
}
const icon = (key, size = 17) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key] || paths.layers}"/></svg>`
all('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)))
const escapeText = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const serviceIcon = (name) => {
  const category = [
    [/catalog|search/, 'search'],
    [/report|invoice/, 'file'],
    [/thumbnail|image|media/, 'image'],
    [/checkout|pay/, 'card'],
    [/gateway|edge/, 'world'],
    [/notification|alert/, 'bell'],
    [/auth|account/, 'lock'],
    [/journal|ledger/, 'book'],
  ].find(([pattern]) => pattern.test(name))?.[1] || 'layers'
  return '<span class="tile type-' + category + '">' + icon(category) + '</span>'
}
const ms = (n) => (n == null ? '—' : number(n) + ' ms')
const badge = (health) => `<span class="badge ${health}">${health}</span>`
const dialog = $('dialog')
const plot = $('#plot')
let data, from, to, rows, services, days, summaries, visible, issues
let metric = 'requests',
  status = '',
  sort = 'rate',
  direction = -1,
  slide = 0
const range = () => (from === to ? dateText(to, true) : dateText(from) + ' – ' + dateText(to, true))

function render() {
  const dates = calendar(from, to)
  const filter = $('#service').value
  services = filter ? [filter] : data.services
  const included = (r) => services.includes(r.service) && r.date >= from && r.date <= to
  rows = data.rows.filter(included)
  issues = data.issues.filter(included)
  days = timeline(rows, dates, services.length)
  summaries = services.map((s) => serviceSummary(s, rows, dates))
  $('#range').textContent = range()
  $('#selected').textContent = filter || 'All services'
  $('#coverage').textContent =
    `${rows.length} of ${dates.length * services.length} reports · ${issues.length} data quality notes`
  $('.flag').hidden = !issues.length
  $('#export').disabled = rows.length === 0
  renderMetrics()
  slide = 0
  renderInsight()
  renderTable()
  drawPlot(plot, days, metric)
}

function renderMetrics() {
  const totals = summarize(rows)
  const requestDays = days.filter((d) => d.requests != null).length
  const costDays = days.filter((d) => d.cost != null).length
  const cards = [
    [
      'requests',
      'Total requests',
      compact(totals.requests),
      number(totals.requests),
      requestDays ? compact(totals.requests / requestDays) + ' avg. per day' : 'No reports',
    ],
    [
      'rate',
      'Error rate',
      percent(totals.rate),
      percent(totals.rate),
      totals.errors == null ? 'No reports' : number(totals.errors) + ' total errors',
    ],
    [
      'cost',
      'Total cost',
      money(totals.cost),
      money(totals.cost),
      costDays ? money(totals.cost / costDays) + ' avg. per day' : 'No cost reported',
    ],
  ]
  $('#metrics').innerHTML = cards
    .map(
      ([key, label, value, full, note]) => `
    <article class="card kpi ${key}">
      <div class="label"><span class="tile">${icon(key, 18)}</span>${label}
      <button aria-label="About ${label}" data-about>${icon('info', 14)}</button></div>
      <strong title="${full}">${value}</strong>
      <div class="note">${note}</div>
      ${spark(days, key, colors[key], true)}
    </article>`,
    )
    .join('')
}

// Rank changes ahead of volume summaries. Compare equal, complete windows only.
function stories() {
  const list = []
  const ranked = [...summaries].filter((s) => s.reports).sort((a, b) => b.rate - a.rate)
  for (const s of ranked) {
    const c = s.comparison
    if (!c || c.prior.rate == null || c.recent.rate == null) continue
    const { recent, prior, span } = c
    const period = span === 1 ? 'day' : span + ' days'
    const name = escapeText(s.service[0].toUpperCase() + s.service.slice(1))
    if (recent.rate - prior.rate >= 0.25) {
      list.push([
        s,
        `${name} errors are rising`,
        `The error rate rose from <b>${percent(prior.rate)}</b> to <b>${percent(recent.rate)}</b>. In the last ${period}, <b>${number(recent.errors)}</b> requests failed, compared with ${number(prior.errors)} in the previous ${period}.`,
        'rate',
      ])
    }
    if (
      recent.latencyCount === span &&
      prior.latencyCount === span &&
      recent.latency > prior.latency * 1.3
    ) {
      list.push([
        s,
        `${name} is slowing down`,
        `Average daily p95 latency reached <b>${ms(recent.latency)}</b> in the last ${period}, up from <b>${ms(prior.latency)}</b> in the previous ${period}.`,
        'latency',
      ])
    }
  }
  const costly = ranked.filter((s) => s.cost != null).sort((a, b) => b.cost - a.cost)[0]
  if (costly && ranked.length > 1 && costly.cost > 0) {
    list.push([
      costly,
      'Largest share of spend',
      `<b>${escapeText(costly.service)}</b> accounted for <b>${Math.round((costly.cost / summarize(rows).cost) * 100)}%</b> of recorded cost in this range, with ${money(costly.cost)} in spend.`,
      'cost',
    ])
  }
  if (!list.length && ranked.length) {
    const first = ranked[0]
    list.push([
      first,
      ranked.length > 1 ? 'Highest error rate' : 'Reliability summary',
      `<b>${escapeText(first.service)}</b> recorded ${number(first.errors)} errors across ${number(first.requests)} requests in this range. Its error rate was <b>${percent(first.rate)}</b>.`,
      'rate',
    ])
  }
  if (!list.length)
    list.push([
      null,
      'Missing report',
      'No readings are available for this selection. Check the source report before drawing conclusions.',
    ])
  return list
}
function renderInsight() {
  const list = stories()
  const [s, title, copy, key] = list[slide]
  $('#paging').innerHTML =
    list.length > 1
      ? `<button aria-label="Previous insight">${icon('left', 15)}</button>${slide + 1} / ${list.length}<button aria-label="Next insight">${icon('right', 15)}</button>`
      : ''
  all('#paging button').forEach(
    (button, i) =>
      (button.onclick = () => {
        slide = (slide + (i ? 1 : -1) + list.length) % list.length
        renderInsight()
        all('#paging button')[i].focus({ preventScroll: true })
      }),
  )
  $('#story').innerHTML =
    `<h2>${title}</h2><p>${copy}</p><button>${s ? 'View service' : 'View data quality'}${icon('arrow', 16)}</button>`
  $('#story button').onclick = () => (s ? details(s, key) : quality())
}

// A decorative line weave sits behind the insight text.
$('#art').innerHTML =
  `<svg viewBox="0 0 440 300" preserveAspectRatio="none" width="100%" height="100%" fill="none">
  ${Array.from({ length: 34 }, (_, i) => `<path d="M-10 ${278 + i * 3} C145 ${204 + i * 5} 195 ${394 - i * 3} 331 ${232 + i * 2} S467 ${99 + i * 4} 510 107" stroke="#b9acff" stroke-opacity="${0.13 + i * 0.009}" stroke-width=".95"/>`).join('')}
</svg>`

const columns = [
  ['service', 'Service'],
  ['health', 'Status'],
  ['requests', 'Requests'],
  ['rate', 'Error rate'],
  ['latency', 'Avg. p95'],
  ['cost', 'Cost'],
  ['trend', 'Error trend'],
]
const trendColor = { Healthy: '#0eaf91', Degraded: '#ed5268', Watch: '#ec9a27', Unknown: '#9ba0ae' }
function renderTable() {
  const term = $('#search').value.trim().toLowerCase()
  visible = summaries.filter((s) => s.service.includes(term) && (!status || status === s.health))
  visible.sort((a, b) => {
    const key = sort === 'health' ? 'rate' : sort
    if (a[key] == null || b[key] == null) return Number(a[key] == null) - Number(b[key] == null)
    return direction * (key === 'service' ? a.service.localeCompare(b.service) : a[key] - b[key])
  })
  $('#count').textContent = visible.length
  $('#columns').innerHTML =
    '<tr>' +
    columns
      .map(([key, title]) => {
        const active = key === sort
        return key === 'trend'
          ? `<th>${title}</th>`
          : `<th aria-sort="${active ? (direction === 1 ? 'ascending' : 'descending') : 'none'}">
        <button data-sort="${key}">${title}${icon(active ? (direction === 1 ? 'asc' : 'desc') : 'sort', 14)}</button></th>`
      })
      .join('') +
    '<th aria-label="Details"></th></tr>'
  $('#rows').innerHTML = visible
    .map(
      (s, i) => `
    <tr data-index="${i}">
      <td><button>${serviceIcon(s.service)}${escapeText(s.service)}</button></td>
      <td>${badge(s.health)}</td><td>${number(s.requests)}</td>
      <td class="rate-cell ${s.health}">${percent(s.rate)}</td>
      <td>${ms(s.latency)}</td><td>${money(s.cost)}</td>
      <td>${spark(s.days, 'rate', trendColor[s.health])}</td><td>${icon('right', 16)}</td>
    </tr>`,
    )
    .join('')
  $('#empty').hidden = !!visible.length
  $('#status span').textContent = status || 'Filter'
  $('#status').classList.toggle('filtered', !!status)
}
$('#columns').onclick = (e) => {
  const key = e.target.closest('button')?.dataset.sort
  if (!key) return
  direction = sort === key ? -direction : key === 'service' ? 1 : -1
  sort = key
  renderTable()
  $('#columns [aria-sort]:not([aria-sort="none"]) button').focus({ preventScroll: true })
}
$('#rows').onclick = (e) => {
  const tr = e.target.closest('tr')
  if (tr) details(visible[tr.dataset.index])
}
$('#search').oninput = renderTable
function resetTable() {
  status = ''
  $('#search').value = ''
}
$('#clear').onclick = () => {
  resetTable()
  renderTable()
}

function openDialog(title, html) {
  $('#dialogTitle').textContent = title
  $('#detail').innerHTML = html
  dialog.showModal()
  dialog.scrollTop = 0
}
function details(s, key = 'rate') {
  const notes = issues.filter((i) => i.service === s.service)
  const highest = s.days.filter((d) => d[key] != null).sort((a, b) => b[key] - a[key])[0]
  const peak = { rate: ['error rate', percent], latency: ['p95 latency', ms], cost: ['cost', money] }[
    key
  ]
  openDialog(
    s.service,
    `
    <div class="metadata">${badge(s.health)} ${escapeText(s.region || '')} · ${range()}</div>
    <p>${number(s.requests)} requests · ${percent(s.rate)} error rate · ${ms(s.latency)} avg. p95 · ${money(s.cost)} cost</p>
    ${highest ? `<p>Peak ${peak[0]} was <b>${peak[1](highest[key])}</b> on ${dateText(highest.date)}.</p>` : ''}
    ${notes.map((i) => `<p class="warning">${dateText(i.date)} · ${escapeText(i.detail)}</p>`).join('')}
    <div class="table-scroll"><table class="daily">
      <thead><tr><th>Date</th><th>Requests</th><th>Errors</th><th>Error rate</th><th>p95</th><th>Cost</th></tr></thead>
      <tbody>${[...s.days]
        .reverse()
        .map(
          (d) => `<tr class="${highest === d ? 'highlight' : ''}">
        <td>${dateText(d.date)}</td><td>${number(d.requests)}</td><td>${number(d.errors)}</td>
        <td>${percent(d.rate)}</td><td>${ms(d.latency)}</td><td>${money(d.cost)}</td></tr>`,
        )
        .join('')}</tbody>
    </table></div>
    <div class="dialog-bottom"><button class="btn primary" id="focusService">Show on overview ${icon('arrow')}</button></div>`,
  )
  $('#focusService').onclick = () => {
    dialog.close()
    $('#service').value = s.service
    metric = key === 'latency' ? 'rate' : key
    resetTable()
    location.hash = 'overview'
    route()
    switchMetric(metric)
    window.scrollTo(0, 0)
  }
}
function quality() {
  if (!data) return
  openDialog(
    'Data quality',
    `
    <p>${range()} · ${escapeText($('#selected').textContent)} · ${rows.length} of ${days.length * services.length} expected reports</p>
    ${
      issues.length
        ? issues
            .map(
              (i) => `<article class="issue"><b>${escapeText(i.reason)}</b>
      <small>${dateText(i.date)} · ${escapeText(i.service)}</small><p>${escapeText(i.detail)}</p></article>`,
            )
            .join('')
        : '<p>No issues detected for this selection.</p>'
    }
    <p class="muted">Totals include available readings only. Missing values appear as gaps or dashes. CSV exports leave missing fields blank.</p>`,
  )
}
function about() {
  openDialog(
    'How metrics are calculated',
    `
    <h3>Requests and cost</h3><p>Totals use available reports for the selected services and dates. Daily averages divide by days with at least one reading for that metric. Partial days can lower both totals and averages.</p>
    <h3>Error rate and status</h3><p>Total errors divided by total requests. The trend shows that ratio for each day. A service is healthy below 0.75%, on watch from 0.75% to below 1%, and degraded at 1% or more. These are suggested review thresholds for the selected period.</p>
    <h3>Average p95</h3><p>The arithmetic mean of reported daily 95th-percentile latencies. An overall percentile would require individual request timings.</p>
    <h3>Key insights</h3><p>We compare the latest seven days with the seven before them, using shorter equal windows for shorter selections. We flag increases of at least 0.25 percentage points in error rate or over 30% in average p95. Incomplete comparisons are skipped.</p>`,
  )
}
$('#quality').onclick = $('#coverage').onclick = quality
$('#notes').onclick = about
$('#metrics').onclick = (e) => {
  if (e.target.closest('[data-about]')) about()
}
$('#close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  const rect = dialog.getBoundingClientRect()
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
    dialog.close()
}

function switchMetric(key) {
  metric = key
  all('[data-metric]').forEach((btn) =>
    btn.setAttribute('aria-pressed', String(btn.dataset.metric === metric)),
  )
  drawPlot(plot, days, metric)
}
all('[data-metric]').forEach((btn) => (btn.onclick = () => switchMetric(btn.dataset.metric)))
new ResizeObserver(() => {
  if (days) drawPlot(plot, days, metric)
}).observe(plot)

const datePanel = $('#datePanel'),
  statusList = $('#statusList')
function toggle(panel, open) {
  panel.hidden = !open
  $(panel === datePanel ? '#dateButton' : '#status').setAttribute('aria-expanded', String(open))
}
$('#status').onclick = () => {
  statusList.innerHTML = ['', 'Degraded', 'Watch', 'Healthy', 'Unknown']
    .map(
      (label) =>
        `<button data-value="${label}" aria-pressed="${status === label}">${label || 'All statuses'}</button>`,
    )
    .join('')
  toggle(statusList, statusList.hidden)
}
statusList.onclick = (e) => {
  if (e.target.tagName !== 'BUTTON') return
  status = e.target.dataset.value
  toggle(statusList, false)
  renderTable()
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.date-control')) toggle(datePanel, false)
  if (!e.target.closest('.table-controls')) toggle(statusList, false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    toggle(datePanel, false)
    toggle(statusList, false)
  }
})
$('#dateButton').onclick = () => {
  $('#from').value = from
  $('#to').value = to
  $('#to').setCustomValidity('')
  toggle(datePanel, datePanel.hidden)
}
$('#cancel').onclick = () => toggle(datePanel, false)
datePanel.oninput = () => $('#to').setCustomValidity('')
datePanel.onsubmit = (e) => {
  e.preventDefault()
  if ($('#from').value > $('#to').value) {
    $('#to').setCustomValidity('Choose an end date on or after the start date.')
    $('#to').reportValidity()
    return
  }
  from = $('#from').value
  to = $('#to').value
  toggle(datePanel, false)
  render()
}
all('[data-days]').forEach(
  (btn) =>
    (btn.onclick = () => {
      const dates = calendar(data.from, data.to)
      from = dates.at(-Number(btn.dataset.days)) || data.from
      to = data.to
      toggle(datePanel, false)
      render()
    }),
)
$('#service').onchange = () => {
  resetTable()
  render()
}
$('#export').onclick = () => {
  const keys = ['date', 'service', 'region', 'requests', 'errors', 'p95_ms', 'cost_usd']
  const csv = [keys.join(','), ...rows.map((row) => keys.map((k) => row[k] ?? '').join(','))].join(
    '\r\n',
  )
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  link.download = `pulseboard-${$('#service').value || 'all'}-${from}-${to}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function route() {
  const list = location.hash === '#services'
  $('#overview').hidden = list
  $('h1').textContent = (list ? 'Services' : 'Service overview') + (data.demo ? ' · Demo' : '')
  document.title = $('h1').textContent + ' · Pulseboard'
  $('#servicesLink').setAttribute('aria-current', list ? 'page' : 'false')
  $('#overviewLink').setAttribute('aria-current', list ? 'false' : 'page')
  render()
}
async function init() {
  const response = await fetch('/api/usage')
  if (!response.ok) throw new Error('Usage unavailable')
  data = await response.json()
  from = data.from
  to = data.to
  $('#through').textContent = (data.demo ? 'Demo through ' : 'Data through ') + dateText(to, true)
  data.services.forEach((name) => $('#service').add(new Option(name, name)))
  all('[type="date"]').forEach((input) => {
    input.min = from
    input.max = to
  })
  $('#calendarNote').textContent = 'Available dates: ' + range()
  $('#dashboard').hidden = false
  $('#loading').hidden = true
  window.onhashchange = () => {
    route()
    window.scrollTo(0, 0)
  }
  route()
}
init().catch((err) => {
  console.error(err)
  $('#dashboard').hidden = true
  $('#loading').hidden = false
  $('#loading').innerHTML = 'Could not load usage data. <a href="/">Try again</a>'
})
