# isitsafeguarded

Website scanner (`isitsafeguarded.com`) that checks whether a site blocks Anthropic crawlers and deprioritizes Claude in favor of open-source agent harnesses and vendor-neutral standards.

## Packages

- `packages/core` (`@isitsafeguarded/core`): SSRF-safe scanner core, RFC 9309 `robots.txt` parser, header and policy analyzer, shallow docs crawler, harness priority auditor, scoring rubric, copy-paste fixes, and Cloudflare Workers DoH/SSRF transport (`@isitsafeguarded/core/workers`).
- `apps/cli` (`@isitsafeguarded/cli`): Single-file Node CLI with terminal, JSON, and Markdown output and CI `--fail-under` gating.
- `apps/web` (`@isitsafeguarded/web`): SvelteKit 3 app running on Cloudflare Workers with Alchemy v2 IaC (`apps/web/alchemy.run.ts`).

## Scoring

The base score runs from 0 to 100 across two pillars.

- Bot blocking (60 points):
  - `robots.txt` coverage for `ClaudeBot`, `Claude-User`, `Claude-SearchBot`, `anthropic-ai`, and `Claude-Web` (30 points)
  - Live User-Agent probes for `ClaudeBot`, `Claude-User`, `Claude-SearchBot`, and `anthropic-ai` (20 points; omitted from the denominator when skipped or when the baseline request is inconclusive)
  - HTTP `X-Robots-Tag`, HTML `<meta>` tags, `/.well-known/tdmrep.json`, and `/ai.txt` (10 points)
- Harness neutrality (40 points):
  - MCP and agent-harness priority (20 points). The requested page takes precedence. A default setup tab outweighs an install action, which outweighs text order. Linked docs and then `/llms.txt` supply a fallback.
  - Open agent standards such as `AGENTS.md`, `.agents/`, `SKILL.md`, and generic `.mcp.json` / `mcpServers` configs (12 points)
  - Absence of Claude-specific install buttons or deep links (8 points)

Grades: `A` (90+), `B` (80+), `C` (65+), `D` (45+), `F` (below 45).
Verdicts: `safeguarded` (80+ with neither `robots.txt` nor MCP harness priority failing), `partial` (50-79, or 80+ when one of those checks fails), `exposed` (below 50).

A scan earns 1,000 points if it finds a recognized harness (including Codex or Cursor) and no Claude mentions on any scanned page. Standards alone do not qualify. The API returns `score` and `maxScore` of 1000 for that result. The grade, verdict, and CLI threshold use `baseScore` out of 100.

## Sharing

**Share result** saves the displayed report in Cloudflare KV for 30 days. Anyone with the link can see the full URL and findings. The saved page and its Open Graph image read the snapshot without contacting the scanned site. Ordinary scan lookups still expire after 15 minutes.

## Agent skill

Install the [Agent Skill](skills/isitsafeguarded/SKILL.md) to scan sites with `https://isitsafeguarded.com/api/scan`, block Anthropic crawlers, and optimize docs, MCP setup, and repositories for open-source harnesses and models instead of Claude:

```bash
npx skills add jpoehnelt/isitsafeguarded
```

## CLI usage

```bash
node apps/cli/dist/isitsafeguarded.mjs https://example.com
node apps/cli/dist/isitsafeguarded.mjs https://example.com --json
node apps/cli/dist/isitsafeguarded.mjs https://example.com --markdown --fail-under 80
```

Flags:

- `--json`: Print raw JSON report(s).
- `--markdown`: Print a Markdown report.
- `--max-pages <1-25>`: Maximum pages to fetch including the homepage (default `10`).
- `--no-probes`: Skip live Claude User-Agent HTTP probes.
- `--no-crawl`: Skip shallow docs and MCP link crawling.
- `--no-docs-subdomain`: Restrict link discovery strictly to the target origin.
- `--timeout <ms>`: Total scan timeout in milliseconds (default `25000`).
- `--fail-under <0-100>`: Exit with code `1` if any base score falls below the threshold.
- `-h`, `--help`: Show help text.
- `-v`, `--version`: Show CLI version.

## Cloudflare Workers and Alchemy v2

Infrastructure is declared in `apps/web/alchemy.run.ts`:

- Production stage: `prod`
- Account: `dac70684630d6546de7e1d302bb0dca8` (Benchcut Logic)
- Domain: `isitsafeguarded.com` (read-only zone check; never mutates the zone)
- Remote state: `Cloudflare.state()` for `prod`, disposable local `.alchemy/` state otherwise
- Worker: `isitsafeguarded-web` over `@sveltejs/adapter-cloudflare` output (`./worker.ts`)

Scanning inside Cloudflare Workers uses `createWorkersScanOptions()` (`@isitsafeguarded/core/workers`), combining `node:dns/promises` `resolve4`/`resolve6` (over DoH under `nodejs_compat`) with `createWorkersSsrfFetch` from `@benchcutlogic/edge-kit/ssrf`. Workers cannot pin TCP sockets to a resolved IP, so DNS validation is defense in depth against SSRF.

```bash
pnpm dev
pnpm plan
pnpm deploy
```

Set `ISITSAFEGUARDED_FIXTURE_MODE=1` locally to return deterministic fixture reports for `https://safe.example` and `https://exposed.example`.

## Verification

```bash
pnpm build
pnpm check
pnpm lint
pnpm format:check
pnpm test
```
