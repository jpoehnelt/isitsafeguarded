# isitsafeguarded API reference

Base URL: `https://isitsafeguarded.com`

## GET /api/scan

Looks up a cached scan report without sending outbound requests to the target site.

### Query parameters

| Parameter  | Type                                   | Default  | Description                                                                   |
| ---------- | -------------------------------------- | -------- | ----------------------------------------------------------------------------- |
| `url`      | string                                 | required | Target HTTP or HTTPS URL. Bare hostnames normalize to `https://`.             |
| `probes`   | `0`, `1`, `true`, `false`, `yes`, `no` | `true`   | Matches cached scans created with or without live Claude `User-Agent` probes. |
| `crawl`    | `0`, `1`, `true`, `false`, `yes`, `no` | `true`   | Matches cached scans created with or without shallow docs crawling.           |
| `maxPages` | integer (`1` to `25`)                  | `10`     | Matches cached scans created with that page limit.                            |

### Responses

- `200 OK`: returns a JSON `ScanReport`. Headers: `X-Scan-Cache: HIT`, `X-Scan-Cached-At` (ISO-8601 timestamp), `Cache-Control: public, max-age=60`.
- `404 Not Found`: returns `{"code":"scan_not_cached","message":"..."}`. Headers: `X-Scan-Cache: MISS`, `Cache-Control: no-store`.

## POST /api/scan

Runs a live scan on a cache miss, or returns the cached report on a hit unless `refresh` is `true`.

### Request

- Header: `Content-Type: application/json`
- Maximum body size: `16384` bytes (16 KB)

| Field           | Type                 | Default  | Description                                                      |
| --------------- | -------------------- | -------- | ---------------------------------------------------------------- |
| `url`           | string               | required | Target HTTP or HTTPS URL.                                        |
| `includeProbes` | boolean              | `true`   | Sends live requests with Anthropic crawler `User-Agent` headers. |
| `includeCrawl`  | boolean              | `true`   | Crawls linked docs and `/llms.txt` pages.                        |
| `maxPages`      | number (`1` to `25`) | `10`     | Maximum pages scanned, including the homepage.                   |
| `refresh`       | boolean              | `false`  | Forces a fresh scan after the 60-second cooldown expires.        |

### Response

- `200 OK`: returns a JSON `ScanReport`. Headers: `X-Scan-Cache: HIT` or `MISS`, `X-Scan-Cached-At` (ISO-8601 timestamp), `Cache-Control: no-store`.

## Error responses

Error responses return `{"code":"<string>","message":"<string>"}` with `Cache-Control: no-store`.

| Status | `code`                                                       | Meaning                                                                                                     |
| ------ | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `400`  | `missing_url`, `invalid_request`, `SafeguardInvalidUrlError` | Missing query parameter, invalid JSON body, or invalid URL scheme or syntax.                                |
| `403`  | `SafeguardTargetBlockedError`                                | Target URL or redirect resolves to a private, loopback, or otherwise blocked address.                       |
| `404`  | `scan_not_cached`                                            | `GET /api/scan` found no cached report for the normalized URL and options.                                  |
| `413`  | `BodyTooLargeError`                                          | Request body exceeded 16 KB.                                                                                |
| `415`  | `unsupported_media_type`                                     | `POST /api/scan` did not send `Content-Type: application/json`.                                             |
| `429`  | `ScanRateLimitedError`, `ScanCooldownError`                  | IP limit, target host limit, or 60-second refresh cooldown hit. Response includes `Retry-After` in seconds. |
| `502`  | `SafeguardRequestError`                                      | Target fetch failed.                                                                                        |
| `504`  | `SafeguardScanTimeoutError`                                  | Target request or total scan timed out.                                                                     |

## Caching and rate limits

| Constant or limit                           | Value                            |
| ------------------------------------------- | -------------------------------- |
| Cache TTL (`SCAN_CACHE_TTL_SECONDS`)        | `900` seconds (15 minutes)       |
| Rescan cooldown (`RESCAN_COOLDOWN_SECONDS`) | `60` seconds                     |
| Per-IP limit (`SCAN_RATE_LIMIT`)            | `10` live scans per `60` seconds |
| Per-target-host limit (`TARGET_RATE_LIMIT`) | `6` live scans per `60` seconds  |

## ScanReport fields

| Field                            | Type                                    | Description                                                                                                                                                      |
| -------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inputUrl`, `finalUrl`, `origin` | string                                  | Requested URL, final URL after redirects, and origin.                                                                                                            |
| `scannedAt`                      | string                                  | ISO-8601 completion timestamp.                                                                                                                                   |
| `durationMs`                     | number                                  | Elapsed scan duration in milliseconds.                                                                                                                           |
| `score`, `maxScore`              | number                                  | Headline score and maximum (`100`, or `1000` when the no-Claude harness bonus applies).                                                                          |
| `baseScore`                      | number                                  | Regular score from `0` to `100` used for `grade`, `verdict`, and CLI thresholds.                                                                                 |
| `grade`                          | `A` \| `B` \| `C` \| `D` \| `F`         | `A` (90+), `B` (80+), `C` (65+), `D` (45+), `F` (below 45).                                                                                                      |
| `verdict`                        | `safeguarded` \| `partial` \| `exposed` | `safeguarded` requires `baseScore >= 80` and passing `robots-txt-bots` and `mcp-harness-priority`.                                                               |
| `summary`                        | string                                  | Combined summary from the `robots.txt` and harness priority checks.                                                                                              |
| `pillars`                        | array                                   | Scores for `bot-blocking` (60 max) and `harness-neutrality` (40 max).                                                                                            |
| `checks`                         | array                                   | Individual check results with `id`, `status`, `score`, `maxScore`, `summary`, and `details`.                                                                     |
| `robots`                         | object                                  | Parsed `robots.txt` result, per-bot status, and `contentSignals`.                                                                                                |
| `probes`                         | array                                   | Live Anthropic `User-Agent` probe outcomes (`blocked`, `challenged`, `allowed`, `inconclusive`, `error`).                                                        |
| `headersMeta`                    | object                                  | `X-Robots-Tag`, HTML `<meta>`, `tdmrep.json`, `/ai.txt`, and `/llms.txt` findings.                                                                               |
| `harnessAudit`                   | object                                  | `status`, `priorityPageUrl`, `firstDetectedHarness`, `defaultTabHarness`, detected harnesses, standards, Claude patterns, CTAs, tab groups, and per-page audits. |
| `crawledUrls`                    | array                                   | Unique URLs inspected during the scan.                                                                                                                           |
| `remediations`                   | array                                   | Prioritized fixes with `id`, `priority`, `title`, `summary`, `language`, and copy-paste `snippet`.                                                               |
| `warnings`                       | array                                   | Non-fatal fetch errors from optional endpoints or crawled pages.                                                                                                 |

### Check IDs

| `id`                   | Category             | Max score                                                    |
| ---------------------- | -------------------- | ------------------------------------------------------------ |
| `robots-txt-bots`      | `bot-blocking`       | `30`                                                         |
| `live-ua-probes`       | `bot-blocking`       | `20` (omitted from denominator when skipped or inconclusive) |
| `headers-meta-policy`  | `bot-blocking`       | `10`                                                         |
| `mcp-harness-priority` | `harness-neutrality` | `20`                                                         |
| `open-agent-standards` | `harness-neutrality` | `12`                                                         |
| `claude-promotion`     | `harness-neutrality` | `8`                                                          |
