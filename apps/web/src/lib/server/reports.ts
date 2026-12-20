import type { ScanReport } from '@isitsafeguarded/core';
import { readWorkerEnv } from './env.js';

const TTL_SECONDS = 30 * 24 * 60 * 60;
const ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export interface Snapshot {
	report: ScanReport;
	expiresAt: string;
}

export async function saveSnapshot(report: ScanReport): Promise<string> {
	const kv = readWorkerEnv().SCAN_CACHE;
	if (!kv) throw new Error('Snapshot storage unavailable');
	const id = crypto.randomUUID();
	const expiresAt = new Date(Date.now() + TTL_SECONDS * 1000).toISOString();
	await kv.put('report:' + id, JSON.stringify({ report, expiresAt }), {
		expirationTtl: TTL_SECONDS
	});
	return id;
}

export async function readSnapshot(id: string): Promise<Snapshot | null> {
	if (!ID.test(id)) return null;
	const kv = readWorkerEnv().SCAN_CACHE;
	if (!kv) throw new Error('Snapshot storage unavailable');
	const raw = await kv.get('report:' + id);
	if (!raw) return null;
	const snapshot = JSON.parse(raw) as Snapshot;
	return Date.parse(snapshot.expiresAt) > Date.now() ? snapshot : null;
}
