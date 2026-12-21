import { ai100Summary } from '$lib/reports/ai-100.js';
import { socialImage } from '$lib/server/social.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () =>
	new Response(new Uint8Array(socialImage(ai100Summary)), {
		headers: {
			'content-type': 'image/png',
			'cache-control': 'public, max-age=86400'
		}
	});
