import { calendar } from './metrics.js'
import { dateText } from './charts.js'

const $ = (selector) => document.querySelector(selector)
export function dateRange(start, end, year = true) {
  if (start === end) return dateText(start, year)
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  const first = dateText(start, year && start.slice(0, 4) !== end.slice(0, 4))
  return sameMonth
    ? first + '–' + Number(end.slice(-2)) + (year ? ', ' + end.slice(0, 4) : '')
    : first + ' – ' + dateText(end, year)
}

// Preview edits in the popover. Only Apply or a preset changes the dashboard.
export function setupFilters(data, state, changed, serviceIcon, icon, escapeText) {
  const dates = calendar(data.from, data.to)
  const serviceButton = $('#serviceButton'),
    dateButton = $('#dateButton')
  const services = $('#servicePanel'),
    panel = $('#datePanel')
  const find = $('#findService'),
    days = $('#calendar')
  const presets = [...panel.querySelectorAll('[data-days]')]
  let start, end, month
  const monthStart = (date) => date.slice(0, 7) + '-01'
  const monthOffset = (delta) => {
    const date = new Date(month)
    date.setUTCMonth(date.getUTCMonth() + delta)
    return date.toISOString().slice(0, 10)
  }
  function close(focus = false) {
    for (const [trigger, menu] of [
      [dateButton, panel],
      [serviceButton, services],
    ]) {
      if (menu.hidden) continue
      menu.hidden = true
      trigger.setAttribute('aria-expanded', 'false')
      if (focus) trigger.focus({ preventScroll: true })
    }
  }
  function open(trigger, menu) {
    const show = menu.hidden
    close()
    if (show) {
      trigger.setAttribute('aria-expanded', 'true')
      menu.hidden = false
    }
    return show
  }
  function commit(changes) {
    Object.assign(state, changes)
    close(true)
    changed()
  }
  function options() {
    const names = ['', ...data.services].filter((name) =>
      (name || 'all services').includes(find.value.trim().toLowerCase()),
    )
    $('#options').innerHTML =
      names
        .map(
          (name) => `<button data-service="${escapeText(name)}" aria-pressed="${state.service === name}">
      ${serviceIcon(name)}${escapeText(name || 'All services')}${state.service === name ? icon('check') : ''}
      </button>`,
        )
        .join('') || '<p>No matching services</p>'
  }
  serviceButton.onclick = () => {
    if (!open(serviceButton, services)) return
    find.value = ''
    options()
    find.focus({ preventScroll: true })
  }
  find.oninput = options
  services.onclick = (e) => {
    const button = e.target.closest('button')
    if (button) commit({ service: button.dataset.service })
  }
  services.onkeydown = (e) => {
    const buttons = [find, ...services.querySelectorAll('button')]
    if (e.key === 'Enter' && e.target === find) buttons[1]?.click()
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      const next = buttons.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1)
      buttons[(next + buttons.length) % buttons.length].focus()
    }
  }
  function paintRange(hover = null) {
    const [low, high] = [start, end || hover || start].sort()
    for (const cell of days.querySelectorAll('button')) {
      const date = cell.dataset.date
      cell.classList.toggle('between', date > low && date < high)
      cell.classList.toggle('edge', date === low || date === high)
      cell.setAttribute('aria-pressed', String(date === start || date === end))
    }
  }
  function drawMonth() {
    $('#monthName').textContent = new Date(month).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
    $('#prevMonth').disabled = month <= monthStart(data.from)
    $('#nextMonth').disabled = month >= monthStart(data.to)
    const last = new Date(Date.parse(monthOffset(1)) - 86400000).toISOString().slice(0, 10)
    days.innerHTML =
      ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => '<span>' + day + '</span>').join('') +
      '<span></span>'.repeat(new Date(month).getUTCDay()) +
      calendar(month, last)
        .map(
          (date) => `<button type="button" data-date="${date}" aria-label="${dateText(date, true)}"
        ${date < data.from || date > data.to ? 'disabled' : ''}>${Number(date.slice(-2))}</button>`,
        )
        .join('')
    const focusDate =
      days.querySelector('[data-date="' + start + '"]') || days.querySelector('button:enabled')
    for (const cell of days.querySelectorAll('button')) cell.tabIndex = cell === focusDate ? 0 : -1
    $('#calendarNote').textContent = end
      ? dateRange(start, end)
      : dateText(start) + ' · Choose an end date or apply one day'
    $('.apply .primary').textContent = end && start !== end ? 'Apply range' : 'Apply day'
    presets.forEach((btn) =>
      btn.setAttribute('aria-pressed', String(end === data.to && start === presetStart(btn))),
    )
    paintRange()
  }
  function presetStart(btn) {
    return btn.dataset.days === 'all' ? data.from : dates.at(-Number(btn.dataset.days)) || data.from
  }
  dateButton.onclick = () => {
    if (!open(dateButton, panel)) return
    start = state.from
    end = state.to
    month = monthStart(start)
    drawMonth()
  }
  $('#prevMonth').onclick = () => {
    month = monthOffset(-1)
    drawMonth()
  }
  $('#nextMonth').onclick = () => {
    month = monthOffset(1)
    drawMonth()
  }
  days.onclick = (e) => {
    const date = e.target.dataset.date
    if (!date) return
    if (end) {
      start = date
      end = null
    } else [start, end] = [start, date].sort()
    drawMonth()
    focusDay(date)
  }
  function focusDay(date) {
    if (monthStart(date) !== month) {
      month = monthStart(date)
      drawMonth()
    }
    days.querySelector('[tabindex="0"]').tabIndex = -1
    const target = days.querySelector('[data-date="' + date + '"]')
    target.tabIndex = 0
    target.focus({ preventScroll: true })
    if (!end) paintRange(date)
  }
  days.onkeydown = (e) => {
    const offset = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!offset) return
    e.preventDefault()
    const index = dates.indexOf(e.target.dataset.date)
    focusDay(dates[Math.max(0, Math.min(dates.length - 1, index + offset))])
  }
  days.onpointerover = (e) => {
    if (!end && !e.target.disabled && e.target.dataset.date) paintRange(e.target.dataset.date)
  }
  days.onpointerleave = () => paintRange()
  $('#cancel').onclick = () => close(true)
  panel.onsubmit = (e) => {
    e.preventDefault()
    commit({ from: start, to: end || start })
  }
  presets.forEach((btn) => (btn.onclick = () => commit({ from: presetStart(btn), to: data.to })))
  $('#reset').onclick = () => {
    commit({ service: '', from: data.from, to: data.to })
    serviceButton.focus({ preventScroll: true })
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close(true)
  })
  for (const event of ['pointerdown', 'focusin']) {
    document.addEventListener(event, (e) => {
      if (!e.target.closest('.filters')) close()
    })
  }
  return close
}
