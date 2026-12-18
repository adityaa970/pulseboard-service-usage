export const colors = { requests: '#6855ee', rate: '#ef526c', cost: '#0eaf91', latency: '#3984ed' }
export const number = (n) => (n == null ? '—' : Math.round(n).toLocaleString('en-US'))
export const money = (n) =>
  n == null ? '—' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
export const percent = (n) => (n == null ? '—' : n.toFixed(2) + '%')
export const dateText = (day, year = false) =>
  new Date(day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  })
export function compact(n, digits = 2) {
  if (n == null) return '—'
  if (n < 1000) return number(n)
  const scale = n >= 1000000 ? 1000000 : 1000
  return +(n / scale).toFixed(digits) + (scale === 1000 ? 'K' : 'M')
}

// Horizontal tangents at extrema keep the curve within the range of the readings.
function curve(points) {
  const slopes = points.map(([, y], i) => {
    const before = y - (points[i - 1]?.[1] ?? y)
    const after = (points[i + 1]?.[1] ?? y) - y
    return before * after > 0 ? (2 * before * after) / (before + after) : 0
  })
  let d = 'M' + points[0]
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      [px, py] = points[i - 1]
    const gap = (x - px) * 0.37
    d += ` C${px + gap},${py + slopes[i - 1] * 0.37} ${x - gap},${y - slopes[i] * 0.37} ${x},${y}`
  }
  return d
}

function trace(points, color, base, id, thickness) {
  const groups = []
  points.forEach((point, i) => {
    if (!point) return
    if (!points[i - 1]) groups.push([])
    groups.at(-1).push(point)
  })
  const gradient = id
    ? `<defs><linearGradient id="${id}" x2="0" y2="1">
    <stop stop-color="${color}" stop-opacity=".23"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/>
    </linearGradient></defs>`
    : ''
  return (
    gradient +
    groups
      .map((group) => {
        const line = curve(group)
        const area = id
          ? `<path fill="url(#${id})" d="${line} L${group.at(-1)[0]},${base} H${group[0][0]} Z"/>`
          : ''
        if (group.length === 1) return dot(group[0], color, thickness + 1)
        return (
          area +
          `<path fill="none" stroke="${color}" stroke-width="${thickness}" stroke-linecap="round" vector-effect="non-scaling-stroke" d="${line}"/>`
        )
      })
      .join('')
  )
}
function dot([x, y], color, radius) {
  return `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}" stroke="white" stroke-width="1.6"/>`
}
export function spark(days, key, color, fill = false) {
  const values = days.map((d) => d[key]).filter((n) => n != null)
  if (!values.length) return ''
  const low = Math.min(...values),
    high = Math.max(...values)
  const h = fill ? 56 : 30
  const points = days.map((d, i) =>
    d[key] == null
      ? null
      : [
          days.length === 1 ? 65 : (i * 130) / (days.length - 1),
          high === low ? h / 2 : 4 + ((h - 11) * (high - d[key])) / (high - low),
        ],
  )
  return `<svg aria-hidden="true" class="spark" viewBox="0 0 130 ${h}" preserveAspectRatio="none">
    ${trace(points, color, h, fill ? 'mini-' + key : null, fill ? 2 : 1.7)}</svg>`
}

function scale(values) {
  const max = Math.max(...values),
    min = Math.min(...values)
  const range = Math.max(max - min, max * 0.15, 0.01)
  const unit = 10 ** Math.floor(Math.log10(range / 4))
  for (const factor of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15]) {
    const step = factor * unit
    const low = Math.max(0, Math.floor((min - range * 0.08) / step) * step)
    if (low + 4 * step >= max) return { low, step }
  }
}

export function drawPlot(el, days, key, animate = true) {
  const width = el.clientWidth,
    height = el.clientHeight
  if (!width) return
  const values = days.map((d) => d[key]).filter((n) => n != null)
  if (!values.length) {
    el.innerHTML = '<p class="unavailable">No readings for this selection</p>'
    el.onpointermove = el.onkeydown = el.onfocus = el.onclick = el.onblur = el.onpointerleave = null
    return
  }
  const color = colors[key],
    { low, step } = scale(values)
  const left = key === 'latency' ? 62 : 51,
    right = width - 18,
    top = 13,
    bottom = height - 31
  const x = (i) =>
    days.length === 1 ? (left + right) / 2 : left + (i * (right - left)) / (days.length - 1)
  const y = (n) => bottom - ((n - low) / (step * 4)) * (bottom - top)
  const points = days.map((d, i) => (d[key] == null ? null : [x(i), y(d[key])]))
  const axis = (v) =>
    key === 'rate'
      ? +v.toFixed(3) + '%'
      : key === 'cost'
        ? '$' + +v.toFixed(2)
        : key === 'latency'
          ? number(v) + ' ms'
          : compact(v, 3)
  const grid = Array.from({ length: 5 }, (_, i) => {
    const value = low + step * i
    return `<text text-anchor="end" x="${left - 11}" y="${y(value) + 4}">${axis(value)}</text>
      <path stroke="#e6e7ef" stroke-dasharray="4 4" d="M${left} ${y(value)} H${right}"/>`
  }).join('')
  const ticks = Math.min(days.length, Math.max(3, Math.min(7, Math.floor((width - left) / 67) + 1)))
  const labels = Array.from({ length: ticks }, (_, i) => {
    const index = Math.round((i * (days.length - 1)) / Math.max(1, ticks - 1))
    return `<text x="${x(index)}" y="${height - 4}" text-anchor="middle">${dateText(days[index].date)}</text>`
  }).join('')
  const end = points.at(-1)
  const gradient = el.id + '-fill'
  el.innerHTML = `<svg width="100%" height="100%" aria-hidden="true">${grid}${labels}
    <g class="${animate ? 'draw' : ''}">${trace(points, color, bottom, gradient, 2.65)}
    ${end ? `<circle cx="${end[0]}" cy="${end[1]}" r="9" fill="${color}" opacity=".12"/>` + dot(end, color, 4.8) : ''}
    </g><g class="cursor"></g></svg><div class="tip" role="status" hidden></div>`
  const format = {
    requests: number,
    rate: percent,
    cost: money,
    latency: (v) => (v == null ? '—' : number(v) + ' ms'),
  }
  const names = { requests: 'Requests', rate: 'Error rate', cost: 'Cost', latency: 'Avg. p95' }
  const tip = el.querySelector('.tip'),
    cursor = el.querySelector('.cursor')
  let index = days.length - 1,
    pinned = false
  function inspect(i) {
    index = Math.min(Math.max(i, 0), days.length - 1)
    const day = days[index],
      point = points[index]
    const partial = day.partial || day.costCount < day.reports || day.latencyCount < day.reports
    cursor.innerHTML = `<path stroke="${color}" stroke-dasharray="3 3" d="M${x(index)} ${top} V${bottom}"/>${point ? dot(point, color, 5) : ''}`
    const lines = [key, ...Object.keys(names).filter((k) => k !== key)]
    tip.innerHTML =
      `<div>${dateText(day.date, true)}${pinned ? ' · Pinned' : ''}</div>` +
      (day.reports
        ? lines
            .map((k) => `<div><span>${names[k]}</span><strong>${format[k](day[k])}</strong></div>`)
            .join('') + (partial ? '<small>Partial data</small>' : '')
        : '<div>No report</div>')
    tip.hidden = false
    const offset = x(index) + (x(index) > width / 2 ? -tip.offsetWidth - 13 : 13)
    tip.style.left = Math.max(0, Math.min(width - tip.offsetWidth, offset)) + 'px'
    tip.style.top =
      Math.max(0, Math.min(height - tip.offsetHeight, (point?.[1] || top) - tip.offsetHeight / 2)) + 'px'
  }
  const locate = (e) =>
    Math.max(
      0,
      Math.min(
        days.length - 1,
        Math.round(
          ((e.clientX - el.getBoundingClientRect().left - left) / (right - left)) * (days.length - 1),
        ),
      ),
    )
  function hide() {
    pinned = false
    tip.hidden = true
    cursor.innerHTML = ''
  }
  el.onpointermove = (e) => {
    const i = locate(e)
    if (!pinned && (tip.hidden || i !== index)) inspect(i)
  }
  el.onclick = (e) => {
    const i = locate(e)
    if (pinned && index === i) return hide()
    pinned = true
    inspect(i)
  }
  el.onfocus = () => {
    if (el.matches(':focus-visible')) inspect(index)
  }
  el.onblur = hide
  el.onpointerleave = () => {
    if (!pinned && !el.matches(':focus-visible')) hide()
  }
  el.onkeydown = (e) => {
    if (e.key === 'Escape' && !tip.hidden) {
      e.preventDefault()
      hide()
      return
    }
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: days.length - 1 }
    if (e.key in moves) {
      e.preventDefault()
      inspect(moves[e.key])
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      pinned = !pinned
      inspect(index)
    }
  }
}
