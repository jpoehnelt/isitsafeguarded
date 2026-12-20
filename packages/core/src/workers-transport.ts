import { promises as nodeDns } from 'node:dns';
import {
	createWorkersSsrfFetch,
	type DnsResolver,
	type WorkersSsrfFetchOptions
} from '@benchcutlogic/edge-kit/ssrf';
import type { ScanOptions } from './types.js';

export interface WorkersDnsRecordResolver {
	readonly resolve4: (hostname: string) => Promise<ReadonlyArray<string>>;
	readonly resolve6: (hostname: string) => Promise<ReadonlyArray<string>>;
}

const NO_RECORDS_CODES: ReadonlySet<string> = new Set(['ENODATA', 'ENOTFOUND', 'SERVFAIL']);

function isNoRecordsError(cause: unknown): boolean {
	return (
		typeof cause === 'object' &&
		cause !== null &&
		'code' in cause &&
		NO_RECORDS_CODES.has(String((cause as { readonly code: unknown }).code))
	);
}

/**
 * Resolves A and AAAA records through `node:dns/promises` (which runs over DoH
 * in Cloudflare Workers under `nodejs_compat`).
 *
 * Treats `ENODATA` / `ENOTFOUND` on one address family as empty so IPv4-only
 * and IPv6-only hosts succeed, and fails closed if both lookups fail or return
 * no addresses.
 */
export function createWorkersDnsResolver(
	resolver: WorkersDnsRecordResolver = nodeDns
): DnsResolver {
	return async (hostname: string): Promise<ReadonlyArray<string>> => {
		const [v4Result, v6Result] = await Promise.allSettled([
			resolver.resolve4(hostname),
			resolver.resolve6(hostname)
		]);

		const addresses: Array<string> = [];
		const unexpectedErrors: Array<unknown> = [];

		if (v4Result.status === 'fulfilled') {
			addresses.push(...v4Result.value);
		} else if (!isNoRecordsError(v4Result.reason)) {
			unexpectedErrors.push(v4Result.reason);
		}

		if (v6Result.status === 'fulfilled') {
			addresses.push(...v6Result.value);
		} else if (!isNoRecordsError(v6Result.reason)) {
			unexpectedErrors.push(v6Result.reason);
		}

		if (addresses.length > 0) {
			return [...new Set(addresses)];
		}

		if (unexpectedErrors.length > 0) {
			throw unexpectedErrors[0];
		}

		return [];
	};
}

export interface WorkersScanTransportOverrides {
	readonly fetch?: WorkersSsrfFetchOptions['fetch'];
	readonly dns?: WorkersDnsRecordResolver;
	readonly allowHttp?: boolean;
}

/**
 * Builds `ScanOptions` transport and DNS resolver wired for Cloudflare Workers.
 *
 * Uses `createWorkersSsrfFetch` for per-hop URL/IP/redirect validation and
 * `node:dns/promises` (`resolve4`/`resolve6`) over Cloudflare DoH.
 * Workers cannot pin TCP sockets to a resolved IP, so DNS checks are defense
 * in depth against SSRF.
 */
export function createWorkersScanOptions(
	overrides: WorkersScanTransportOverrides = {}
): Pick<ScanOptions, 'transport' | 'dnsResolve'> {
	return {
		transport: createWorkersSsrfFetch({
			allowHttp: overrides.allowHttp ?? true,
			...(overrides.fetch !== undefined ? { fetch: overrides.fetch } : {})
		}),
		dnsResolve: createWorkersDnsResolver(overrides.dns)
	};
}
