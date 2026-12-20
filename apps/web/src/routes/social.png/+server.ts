import { error } from '@sveltejs/kit';
import { readSnapshot } from '$lib/server/reports.js';
import { socialImage } from '$lib/server/social.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const id = url.searchParams.get('id');
	const snapshot = id === null ? null : await readSnapshot(id);
	if (id !== null && !snapshot) error(404, 'Report not found.');
	const lifetime = snapshot
		? Math.min(86400, Math.floor((Date.parse(snapshot.expiresAt) - Date.now()) / 1000))
		: 86400;
	return new Response(new Uint8Array(socialImage(snapshot?.report)), {
		headers: {
			'content-type': 'image/png',
			'cache-control': 'public, max-age=' + Math.max(0, lifetime)
		}
	});
};
