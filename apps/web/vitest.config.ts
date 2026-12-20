import { socialFont } from './social-font.js';
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	define: socialFont(),
	plugins: [svelte()],
	resolve: {
		alias: {
			$lib: resolve('./src/lib'),
			'cloudflare:workers': resolve('./src/lib/server/testing/cloudflare-workers-mock.ts')
		}
	},
	test: {
		environment: 'node',
		include: ['src/**/*.test.ts']
	}
});
