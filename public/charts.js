export const colors = { requests: '#6855ee', rate: '#ef526c', cost: '#0eaf91' }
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
  if (!values.length) return '—'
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

export function drawPlot(el, days, key) {
  const width = el.clientWidth,
    height = el.clientHeight
  if (!width) return
  const values = days.map((d) => d[key]).filter((n) => n != null)
  if (!values.length) {
    el.innerHTML = '<p class="unavailable">No readings for this selection</p>'
    el.onpointermove = el.onkeydown = el.onfocus = null
    return
  }
  const color = colors[key],
    { low, step } = scale(values)
  const left = 51,
    right = width - 18,
    top = 13,
    bottom = height - 31
  const x = (i) =>
    days.length === 1 ? (left + right) / 2 : left + (i * (right - left)) / (days.length - 1)
  const y = (n) => bottom - ((n - low) / (step * 4)) * (bottom - top)
  const points = days.map((d, i) => (d[key] == null ? null : [x(i), y(d[key])]))
  const axis = (v) =>
    key === 'rate' ? +v.toFixed(3) + '%' : key === 'cost' ? '$' + +v.toFixed(2) : compact(v, 3)
  const grid = Array.from({ length: 5 }, (_, i) => {
    const value = low + step * i
    return `<text x="0" y="${y(value) + 4}">${axis(value)}</text>
      <path stroke="#e6e7ef" stroke-dasharray="4 4" d="M${left} ${y(value)} H${right}"/>`
  }).join('')
  const ticks = Math.min(days.length, width < 450 ? 4 : 7)
  const labels = Array.from({ length: ticks }, (_, i) => {
    const index = Math.round((i * (days.length - 1)) / Math.max(1, ticks - 1))
    return `<text x="${x(index)}" y="${height - 4}" text-anchor="middle">${dateText(days[index].date)}</text>`
  }).join('')
  el.innerHTML = `<svg width="100%" height="100%" aria-hidden="true">${grid}${labels}
    ${trace(points, color, bottom, 'trend', 2.7)}
    ${points.at(-1) ? dot(points.at(-1), color, 4.8) : ''}
    <g class="cursor"></g></svg><div class="tip" role="status" hidden></div>`
  let index = days.length - 1
  const tip = el.querySelector('.tip'),
    cursor = el.querySelector('.cursor')
  function inspect(i) {
    index = Math.min(Math.max(i, 0), days.length - 1)
    const day = days[index],
      point = points[index]
    const value = { requests: number, rate: percent, cost: money }[key](day[key])
    const partial = day.partial || (key === 'cost' && day.costCount < day.reports)
    cursor.innerHTML = `<path stroke="${color}" stroke-dasharray="3 3" d="M${x(index)} ${top} V${bottom}"/>${point ? dot(point, color, 5) : ''}`
    tip.innerHTML = `${dateText(day.date, true)}<b>${point ? value : 'No data'}</b>${point && partial ? 'Partial data' : ''}`
    tip.hidden = false
    tip.style.left =
      Math.min(
        width - tip.offsetWidth,
        Math.max(0, x(index) + (x(index) > width * 0.6 ? -tip.offsetWidth - 10 : 10)),
      ) + 'px'
    tip.style.top = Math.max(0, Math.min(bottom - tip.offsetHeight, (point?.[1] ?? top) - 35)) + 'px'
  }
  el.onpointermove = (e) =>
    inspect(
      Math.round(
        ((e.clientX - el.getBoundingClientRect().left - left) / (right - left)) * (days.length - 1),
      ),
    )
  el.onfocus = () => inspect(index)
  el.onblur = el.onpointerleave = () => {
    tip.hidden = true
    cursor.innerHTML = ''
  }
  el.onkeydown = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      inspect(index + (e.key === 'ArrowRight' ? 1 : -1))
    }
  }
}
