import { createEdgeSecurityHandle } from '@benchcutlogic/edge-kit/sveltekit';
import type { Handle } from '@sveltejs/kit/hooks';

const CLAUDE_X_ROBOTS_TAG =
	'ClaudeBot: noindex, nofollow, noai, Claude-User: noindex, nofollow, noai, Claude-SearchBot: noindex, nofollow, noai, anthropic-ai: noindex, nofollow, noai';

const edgeHandle = createEdgeSecurityHandle({
	headers: {
		csp: false,
		permissionsPolicy: 'camera=(), microphone=(), geolocation=()'
	},
	methodRules: [
		{ pattern: '/', methods: ['GET', 'POST'] },
		{ pattern: '/api/scan', methods: ['GET', 'POST'] },
		{ pattern: '/social.png', methods: ['GET', 'HEAD'] },
		{ pattern: '/healthz', methods: ['GET'] },
		{ pattern: '/robots.txt', methods: ['GET'] },
		{ pattern: '/reports/ai-100', methods: ['GET', 'HEAD'] },
		{ pattern: '/reports/ai-100/social.png', methods: ['GET', 'HEAD'] }
	],
	// /api/scan is intentionally callable from scripts without a browser Origin header.
	csrfExemptPaths: ['/api/scan']
});

export const handle: Handle = async ({ event, resolve }) => {
	const response = await edgeHandle({ event, resolve });
	const headers = new Headers(response.headers);
	headers.set('X-Robots-Tag', CLAUDE_X_ROBOTS_TAG);
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
};
