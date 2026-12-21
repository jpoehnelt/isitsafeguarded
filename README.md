# isitsafeguarded

[isitsafeguarded.com](https://isitsafeguarded.com) checks whether a site blocks Anthropic bots and whether its setup guides put Claude first.

## Scan a site

Replace `https://example.com` with the page you want to check.

```bash
curl -fsS https://isitsafeguarded.com/api/scan \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://example.com"}'
```

The endpoint returns a JSON report. To see just the score and findings, append `| jq '{score, pillars, summary}'` to the command.

`POST /api/scan` reuses a cached report for up to 15 minutes. To check the cache without starting a scan, use `GET`. A cache miss returns `404`.

```bash
curl -sS -G https://isitsafeguarded.com/api/scan \
  --data-urlencode 'url=https://example.com'
```

See the [API reference](skills/isitsafeguarded/references/api.md) for scan options, rate limits, and response fields.

## Scoring

The two scores in `pillars` add up to `baseScore` out of 100.

- **Bot blocking (50 points)** covers `robots.txt` (20), live requests using Anthropic user agents (20), and policy headers and files (10). When probes are skipped or inconclusive, their 20 points go to `robots.txt`.
- **Harness neutrality (50 points)** covers setup order (25), open agent standards (15), and the absence of Claude-specific install buttons and deep links (10). The scanner checks the requested page first. A selected tab takes priority over an install action, then text order.

The scanner counts an untargeted `npx skills add owner/repo` command as a generic setup. It records product names in compatibility examples and limitation warnings, but skips those mentions when deciding setup order.

If the scanned pages name a recognized harness such as Codex or Cursor and never mention Claude, `score` and `maxScore` both become 1,000. Standards alone don’t earn the bonus. The scanner withholds the bonus if it cannot read the requested page or a selected documentation page.

The page limit includes the requested page and `llms.txt`. Redirects to the same page count once. Check `warnings` for missing pages or inconclusive probes. A scan with no readable pages gets no harness points.

The report links to known GitHub source files and lists documentation links found on each scanned page. Check the repository license before reusing content.

## Sharing

Select **Share result** on the website to save a report for 30 days. Anyone with the link can see the full URL and findings.

## Agent skill

Install the [agent skill](skills/isitsafeguarded/SKILL.md) to scan a site and check fixes to crawler rules and setup guides.

```bash
npx skills add jpoehnelt/isitsafeguarded
```

## Development

See [Development](DEVELOPMENT.md) for local setup, Cloudflare infrastructure, and tests.

## License

[MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)
