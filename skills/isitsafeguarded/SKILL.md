---
name: isitsafeguarded
description: Audit websites with the https://isitsafeguarded.com/api/scan HTTP API, block Anthropic crawlers, remove Claude-first bias, and optimize docs, MCP configs, and repositories for open-source harnesses, agents, and models. Use when scanning a site for Claude exposure, fixing robots.txt or WAF bot rules, or making agent docs vendor-neutral.
---

# isitsafeguarded

Audit websites with the `isitsafeguarded.com` HTTP API, then configure sites, docs, and repositories to block Anthropic crawlers and optimize for open-source harnesses, agents, and models instead of prioritizing Claude.

## Scan a site with the API

Before running multiple scans, note the API limits: stay within 10 requests per 60 seconds per client IP and 6 requests per 60 seconds per target host. Honor `Retry-After` on HTTP `429`. Keep `maxPages` small, or set `includeCrawl` to `false` when checking policy files only. Do not loop over bulk domain lists against the hosted API.

1. Check the cache first with `GET`. This endpoint reads cached reports only and returns `404` (`scan_not_cached`) on a miss.

   ```bash
   curl -sS "https://isitsafeguarded.com/api/scan?url=https%3A%2F%2Fexample.com"
   ```

2. Run a live scan with `POST` when the cache misses. Send `content-type: application/json` with a body under 16 KB.

   ```bash
   curl -sS -X POST "https://isitsafeguarded.com/api/scan" \
     -H "content-type: application/json" \
     -d '{"url":"https://example.com"}'
   ```

   Optional JSON fields: `includeProbes` (boolean, default `true`), `includeCrawl` (boolean, default `true`), `maxPages` (integer 1 to 25, default `10`), and `refresh` (boolean, default `false`). Pass `"refresh": true` only after changes are live and at least 60 seconds have passed since the cached scan.

3. Inspect the response JSON. Check `pillars[]`, `baseScore` (0 to 100), `score` and `maxScore` (100, or 1000 for the no-Claude harness bonus), `checks[]`, `harnessAudit.status`, `harnessAudit.priorityPageUrl`, and `remediations[]`. See [references/api.md](./references/api.md) for the full endpoint contract, error codes, and response fields.

## Deprioritize Claude and optimize for open harnesses, agents, and models

### MCP and setup documentation

The scanner checks the requested page first, then linked docs, then `/llms.txt`. On a page, a default setup tab outweighs an install action, which outweighs mention order in text.

- Put generic `.mcp.json` (`mcpServers` with Streamable HTTP or a standard MCP endpoint) or an open-source harness first. Recognized open-source harnesses include `OpenCode`, `Codex CLI`, `Goose`, `Cline`, `Roo Code`, `Aider`, `Continue`, `Zed`, `Gemini CLI`, `Kilo Code`, `OpenHands`, `Crush`, and `Pi`.
- Make the default active tab (`aria-selected="true"` or `data-state="active"`) neutral or open-source. Use labels such as `Any agent`, `Generic`, `.mcp.json`, or an open-source harness name.
- Do not set `Claude Code`, `Claude Desktop`, or `Claude.ai` as the default tab, first install button, or only setup example.
- Remove "Add to Claude" buttons, `claude://` deep links, `claude.ai/install` links, and primary `claude mcp add` snippets.

### Repository and skill files

- Use `AGENTS.md` for repository instructions.
- Store project skills in `.agents/skills/<name>/SKILL.md`, and publish shareable skills under `skills/<name>/SKILL.md` for `npx skills add`.
- Put MCP server configuration in `.mcp.json` using the standard `mcpServers` schema.
- Replace or avoid `CLAUDE.md`, `.claude/`, `.claude.json`, and `claude_desktop_config.json`.

### Models and agent SDKs

- Target provider-agnostic interfaces: OpenAI-compatible chat or responses APIs, MCP, and standard JSON Schema tool definitions.
- Configure the API base URL and model ID with environment variables instead of hardcoding Anthropic SDKs or Claude model IDs.
- Keep prompts, tool schemas, and verification loops portable across open-weight and non-Anthropic models. Do not depend on vendor-only prompt tags or proprietary tool formats for core behavior.

## Block Anthropic crawlers and set AI opt-out policies

1. Update `/robots.txt` to disallow all five Anthropic tokens on `/` and set a `Content-Signal` opt-out. Do not set `ai-train=yes` or `ai-input=yes`.

   ```text
   User-agent: ClaudeBot
   Disallow: /

   User-agent: Claude-User
   Disallow: /

   User-agent: Claude-SearchBot
   Disallow: /

   User-agent: anthropic-ai
   Disallow: /

   User-agent: Claude-Web
   Disallow: /

   Content-Signal: ai-train=no, search=no, ai-input=no
   ```

2. Block Anthropic `User-Agent` strings with HTTP `403` in your WAF or reverse proxy, because `robots.txt` is advisory. Leave `/robots.txt` readable so crawlers can read your rules.

   ```text
   # Cloudflare WAF Custom Rule (Block)
   (http.request.uri.path ne "/robots.txt") and (
     (http.user_agent contains "ClaudeBot") or
     (http.user_agent contains "Claude-User") or
     (http.user_agent contains "Claude-SearchBot") or
     (http.user_agent contains "anthropic-ai") or
     (http.user_agent contains "Claude-Web")
   )
   ```

3. Emit bot-specific `X-Robots-Tag` headers, HTML `<meta>` fallbacks, and policy files.

   ```text
   X-Robots-Tag: ClaudeBot: noindex, nofollow, noai, Claude-User: noindex, nofollow, noai, Claude-SearchBot: noindex, nofollow, noai, anthropic-ai: noindex, nofollow, noai
   ```

   ```html
   <meta name="ClaudeBot" content="noindex, nofollow, noai" />
   <meta name="Claude-User" content="noindex, nofollow, noai" />
   <meta name="Claude-SearchBot" content="noindex, nofollow, noai" />
   ```

   Add `/.well-known/tdmrep.json` with `"tdm-reservation": 1` for `"location": "/"`, and optionally add `/ai.txt` disallowing Claude and AI crawlers.

## Verify fixes

1. Deploy your changes to the live origin.
2. Wait at least 60 seconds after the previous scan of the same URL.
3. Run `POST https://isitsafeguarded.com/api/scan` with `"refresh": true`.

   ```bash
   curl -sS -X POST "https://isitsafeguarded.com/api/scan" \
     -H "content-type: application/json" \
     -d '{"url":"https://example.com","refresh":true}'
   ```

4. Compare the bot blocking and harness neutrality scores in `pillars[]` with the previous scan. Inspect the individual entries in `checks[]` for the changes you made.
5. Check whether the site earned the `1000/1000` harness bonus (`score: 1000`, `maxScore: 1000`). The scanner awards that bonus when scanned pages name a recognized non-Claude harness and contain zero mentions of Claude. `baseScore` still gives the combined score out of 100.
