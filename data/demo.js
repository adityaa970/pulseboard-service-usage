// Fictional services and deterministic traffic. No input file is needed for the demo.
export function demoReports() {
  // name, weekday requests, error percentage, p95 ms, dollars per 1K requests
  const profiles = [
    ['catalog', 330000, 0.48, 190, 0.35],
    ['invoices', 29000, 0.89, 630, 2.1],
    ['thumbnails', 88000, 0.81, 335, 1.15],
    ['checkout', 125000, 0.37, 141, 0.75],
    ['alerts', 280000, 0.24, 80, 0.12],
    ['accounts', 230000, 0.16, 125, 0.18],
    ['journal', 115000, 0.29, 170, 0.32],
    ['edge', 430000, 0.13, 52, 0.38],
  ]
  let seed = 42
  function jitter() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return 0.86 + (seed / 2 ** 32) * 0.28
  }
  const rows = []
  for (let day = 1; day <= 30; day++) {
    const date = '2026-09-' + String(day).padStart(2, '0')
    const weekend = [0, 6].includes(new Date(date).getUTCDay())
    profiles.forEach(([service, volume, rate, latency, price], index) => {
      if (service === 'edge' && day === 22) return
      const delay = service === 'catalog' ? Math.max(0, day - 18) : 0
      const requests = Math.round(volume * jitter() * (weekend ? 0.65 : 1))
      const row = {
        date,
        service,
        region: ['north', 'west', 'east'][index % 3],
        requests,
        errors: Math.round(requests * (rate + 0.28 * delay) * jitter() / 100),
        p95_ms: Math.round((latency + 65 * delay) * jitter()),
        cost_usd: Math.round(requests * price * jitter() / 10) / 100,
      }
      if (service === 'catalog' && day === 8) row.cost_usd = -25
      if (service === 'thumbnails' && [4, 13].includes(day)) row.p95_ms = null
      rows.push(row)
      if (service === 'checkout' && day === 6) rows.push({ ...row })
      if (service === 'checkout' && day === 22) {
        rows.push({ ...row, service: 'CHECKOUT', requests: 90000 })
      }
    })
  }
  return rows
}
