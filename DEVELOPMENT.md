# Development

## Local setup

Build the scanner in `packages/core` before starting the SvelteKit app in `apps/web`.

```bash
pnpm install --frozen-lockfile
pnpm --filter @isitsafeguarded/core build
pnpm dev
```

Set `ISITSAFEGUARDED_FIXTURE_MODE=1` locally to return deterministic reports for `https://safe.example` and `https://exposed.example`.

## Verification

```bash
pnpm build
pnpm check
pnpm test
pnpm lint
pnpm format:check
```

## Cloudflare Workers and Alchemy

[The Alchemy stack](apps/web/alchemy.run.ts) deploys the `isitsafeguarded-web` Worker to `isitsafeguarded.com` in the Benchcut Logic account. The `prod` stage stores state remotely with `Cloudflare.state()`. Other stages use local `.alchemy/` state.

The Worker uses `createWorkersScanOptions()` from `@isitsafeguarded/core/workers` for outbound requests. It combines DNS checks with `createWorkersSsrfFetch` from `@benchcutlogic/edge-kit/ssrf`. Workers cannot pin the connection to the IP address returned by the DNS check.
