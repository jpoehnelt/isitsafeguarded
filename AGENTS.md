# isitsafeguarded

- Package manager: `pnpm` (root lockfile, `catalog:` dependencies).
- Hosting and scanning: Cloudflare Workers via `@sveltejs/adapter-cloudflare` and Alchemy v2 (`apps/web/alchemy.run.ts`, stage `prod`, domain `isitsafeguarded.com`).
- Lint and format: `pnpm lint`, `pnpm format`, `pnpm format:check` (oxlint + oxfmt).
- Verify before claiming done: `pnpm build && pnpm check && pnpm test && pnpm lint && pnpm format:check`.
- Never run `alchemy deploy` against `prod` without explicit authorization.
- Keep outbound fetches SSRF-safe using `ssrfFetch` from `@benchcutlogic/edge-kit/ssrf` and `createWorkersScanOptions()` from `@isitsafeguarded/core/workers` on Cloudflare Workers.
