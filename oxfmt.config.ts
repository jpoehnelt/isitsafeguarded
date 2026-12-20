import preset from '@benchcutlogic/oxlint-config/oxfmt' with { type: 'json' };

export default {
	...preset,
	ignorePatterns: [
		...preset.ignorePatterns,
		'**/dist/**',
		'**/build/**',
		'**/.svelte-kit/**',
		'**/.cloudflare/**',
		'**/.alchemy/**',
		'**/.wrangler/**'
	]
};
