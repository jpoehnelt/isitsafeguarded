import { env as cfEnv } from 'cloudflare:workers';

export interface KvNamespaceLike {
	get(key: string): Promise<string | null>;
	put(key: string, value: string, options?: { readonly expirationTtl?: number }): Promise<void>;
}

export interface RateLimitLike {
	limit(options: { readonly key: string }): Promise<{ readonly success: boolean }>;
}

export interface WorkerBindings {
	readonly SCAN_CACHE?: KvNamespaceLike;
	readonly SCAN_RATE_LIMIT?: RateLimitLike;
	readonly TARGET_RATE_LIMIT?: RateLimitLike;
	readonly PUBLIC_SITE_URL: string;
	readonly TURNSTILE_SITE_KEY: string;
	readonly TURNSTILE_SECRET_KEY: string;
	readonly ISITSAFEGUARDED_FIXTURE_MODE: string;
}

function isKvNamespace(value: unknown): value is KvNamespaceLike {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as KvNamespaceLike).get === 'function' &&
		typeof (value as KvNamespaceLike).put === 'function'
	);
}

function isRateLimit(value: unknown): value is RateLimitLike {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as RateLimitLike).limit === 'function'
	);
}

function readString(
	source: Record<string, unknown>,
	key: string,
	fallback: string | undefined
): string {
	const value = source[key];
	if (typeof value === 'string') return value;
	return fallback ?? '';
}

function safeCfEnv(): Record<string, unknown> {
	try {
		if (typeof cfEnv === 'object' && cfEnv !== null) {
			return cfEnv as unknown as Record<string, unknown>;
		}
	} catch {
		// Expected outside a Worker request context (for example prerender checks).
	}
	return {};
}

export function readWorkerEnv(): WorkerBindings {
	const source = safeCfEnv();
	const scanCache = source.SCAN_CACHE;
	const scanRateLimit = source.SCAN_RATE_LIMIT;
	const targetRateLimit = source.TARGET_RATE_LIMIT;

	return {
		...(isKvNamespace(scanCache) ? { SCAN_CACHE: scanCache } : {}),
		...(isRateLimit(scanRateLimit) ? { SCAN_RATE_LIMIT: scanRateLimit } : {}),
		...(isRateLimit(targetRateLimit) ? { TARGET_RATE_LIMIT: targetRateLimit } : {}),
		PUBLIC_SITE_URL: readString(source, 'PUBLIC_SITE_URL', process.env.PUBLIC_SITE_URL),
		TURNSTILE_SITE_KEY: readString(source, 'TURNSTILE_SITE_KEY', process.env.TURNSTILE_SITE_KEY),
		TURNSTILE_SECRET_KEY: readString(
			source,
			'TURNSTILE_SECRET_KEY',
			process.env.TURNSTILE_SECRET_KEY
		),
		ISITSAFEGUARDED_FIXTURE_MODE: readString(
			source,
			'ISITSAFEGUARDED_FIXTURE_MODE',
			process.env.ISITSAFEGUARDED_FIXTURE_MODE
		)
	};
}
