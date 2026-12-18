# Pulseboard

[Open the live demo](https://pulseboard-service-usage.vercel.app/) · [View the demo API](https://pulseboard-service-usage.vercel.app/api/usage)

A morning operations dashboard for eight services, built from daily reports for 30 days. The default demo uses fictional data generated from a fixed seed. It runs locally with Node.js 20+ and a modern browser. There are no dependencies to install.

```sh
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Set the `PORT` environment variable to use another port. Run `npm test` for the cleanup, aggregation, comparison and HTTP tests.

## Use your own data

For local analysis, place a JSON array in `data/service-usage.json` and restart the server. Git ignores JSON files in that directory. Keep operational data out of public commits. When this file is absent, Pulseboard loads the [demo generator](data/demo.js) and labels the page as a demo. Dates and services come from the selected dataset.

Each input row represents one service, day and region. For example,

```json
{"date":"2026-09-01","service":"catalog","region":"north","requests":300000,"errors":1200,"p95_ms":205,"cost_usd":105.50}
```

## Where to start

**Investigate catalog first in the demo.** Its error rate increased from 1.08% on September 17–23 to 3.02% on September 24–30. Average daily p95 latency rose from 343 ms to 772 ms. Check the deployment and dependency history around the first sustained climb. The reports alone cannot identify a cause.

- Select a summary card to chart requests, error rate or recorded cost. Hover over a day to compare all readings. Click or tap to pin it. With the chart focused, use the arrow keys, Home or End to move, Enter to pin and Escape to dismiss.
- The service picker and calendar update the dashboard, data quality report and CSV export. Choose a single day or two dates in either order. Use the arrow keys and Enter to select dates from the keyboard.
- Select a status count or press `/` to search the service table. These controls only narrow the table.
- Open a service to chart its error rate, p95 latency, requests or cost. Use the arrows beside the service name to move through the list without losing the selected metric. The panel's CSV export includes just that service. **Show on overview** keeps the same metric and date range.
- The insight panel compares the most recent seven days with the preceding seven inside the selection. Shorter ranges use the largest two equal adjacent windows available, dropping the oldest day if necessary. A comparison requires complete reports for the metric. An increase of at least 0.25 percentage points in error rate or over 30% in average daily p95 triggers an insight.

## Reading the numbers

| Metric | Rule |
| --- | --- |
| Requests | Sum available counts. Daily averages use days with a reading. |
| Error rate | Total errors divided by total requests. A missing or zero denominator gives no rate. |
| Cost | Sum valid amounts in integer cents. The average uses days with a valid amount. |
| Avg. p95 | Arithmetic mean of recorded daily p95 values in milliseconds. Computing a percentile over the full range would require the underlying latency distribution. |
| Health | Suggested thresholds on the unrounded period error rate. Healthy below 0.75%, Watch from 0.75% to below 1%, Degraded at 1% or higher, Unknown without a rate. These are review heuristics, not contractual targets. |

## Handling imperfect reports

The API cleans rows at startup without rewriting the input. This dashboard expects one region per service and one report per service per day.

| Finding | Treatment |
| --- | --- |
| Exact duplicates | Count identical reports once. |
| Conflicting records | Trim and lowercase names. For the same service, date and region, keep the most frequent source spelling, breaking ties by input order. Flag excluded rows for manual review. |
| Missing p95 | Omit the latency reading, retaining other fields. |
| Negative or missing costs | Leave the cost blank until a credit or sign error can be confirmed. Keep traffic and latency. |
| Missing report | Leave a gap. Avoid assigning a conflicting record to a different service without evidence. |

The demo includes examples of each issue. Totals and daily averages include partial days and may understate actual usage or spend. No values are imputed. Hovering a partial aggregate day identifies it. Open **Data quality** to see individual decisions.

## API and implementation

`GET /api/usage` returns `from`, `to`, `services`, cleaned `rows` and `issues`. Optional filters are `service` (case insensitive), `from` and `to` (inclusive ISO dates). Invalid ranges and unknown services return HTTP 400.

```sh
curl "http://127.0.0.1:3000/api/usage?service=catalog&from=2026-09-24&to=2026-09-30"
```

- [server.js](server.js) serves the read-only API and an explicit set of local assets.
- [usage.js](usage.js) reconciles the source rows. [metrics.js](public/metrics.js) computes summaries and comparison windows.
- [app.js](public/app.js) filters the small snapshot in memory. [charts.js](public/charts.js) draws responsive SVG charts.
- [Tests](test/usage.test.js) use the built-in Node test runner. The HTTP test starts a temporary loopback server.
- The bundled Inter Latin variable font comes from Fontsource under the [SIL Open Font License](public/Inter-LICENSE.txt). The app makes no external requests.

Built with Codex.
