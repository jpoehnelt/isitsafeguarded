// Read by @cloudflare/vite-plugin through @sveltejs/adapter-cloudflare for `vite dev` and `vite build`.
// Deploys use alchemy.run.ts; keep the name and compatibility settings in step with it.
export default {
	worker: {
		name: 'isitsafeguarded-web',
		compatibilityDate: '2026-04-01',
		compatibilityFlags: ['nodejs_compat']
	}
};
