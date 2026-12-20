// Read by @cloudflare/vite-plugin through @sveltejs/adapter-cloudflare for `vite dev` and `vite build`.
// Deploys use alchemy.run.ts; keep the name, bindings, and compatibility settings in step with it.
export default {
	worker: {
		name: 'isitsafeguarded-web',
		compatibilityDate: '2026-04-01',
		compatibilityFlags: ['nodejs_compat'],
		env: {
			SCAN_CACHE: { type: 'kv' },
			SCAN_RATE_LIMIT: {
				type: 'rate-limit',
				namespace: '1001',
				simple: { limit: 10, period: 60 }
			},
			TARGET_RATE_LIMIT: {
				type: 'rate-limit',
				namespace: '1002',
				simple: { limit: 6, period: 60 }
			}
		}
	}
};
