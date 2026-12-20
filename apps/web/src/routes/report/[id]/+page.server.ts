import { error } from '@sveltejs/kit';
import { readSnapshot } from '$lib/server/reports.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	const snapshot = await readSnapshot(params.id);
	if (!snapshot) error(404, 'This scan link is invalid or has expired.');
	return { ...snapshot, id: params.id };
};
