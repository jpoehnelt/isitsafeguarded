import type { RateLimitLike } from './env.js';

export const RATE_LIMIT_WINDOW_SECONDS = 60;
export const FALLBACK_IP_LIMIT = 10;
export const FALLBACK_TARGET_LIMIT = 6;
const FALLBACK_MAX_KEYS = 2_000;

interface FixedWindowCounter {
	count: number;
	resetAtMs: number;
}

const fallbackBuckets = new Map<string, FixedWindowCounter>();

export type RateLimitResult =
	| { readonly allowed: true }
	| {
			readonly allowed: false;
			readonly scope: 'ip' | 'target';
			readonly retryAfterSeconds: number;
	  };

/**
 * Extracts the client IP from Cloudflare's trusted `cf-connecting-ip` header or
 * the runtime-supplied socket address. Never trusts spoofable `x-forwarded-for`.
 */
export function extractClientIp(request: Request, fallbackAddress?: string): string {
	const cfIp = request.headers.get('cf-connecting-ip')?.trim();
	if (cfIp && cfIp.length > 0) return cfIp;
	const fallback = fallbackAddress?.trim();
	if (fallback && fallback.length > 0) return fallback;
	return 'unknown';
}

function checkFallbackWindow(
	key: string,
	limit: number,
	nowMs: number
): { readonly allowed: boolean; readonly retryAfterSeconds: number } {
	const existing = fallbackBuckets.get(key);
	const windowMs = RATE_LIMIT_WINDOW_SECONDS * 1000;
	if (existing === undefined || nowMs >= existing.resetAtMs) {
		while (fallbackBuckets.size >= FALLBACK_MAX_KEYS) {
			const oldest = fallbackBuckets.keys().next().value;
			if (oldest === undefined) break;
			fallbackBuckets.delete(oldest);
		}
		fallbackBuckets.set(key, { count: 1, resetAtMs: nowMs + windowMs });
		return { allowed: true, retryAfterSeconds: 0 };
	}

	if (existing.count >= limit) {
		return {
			allowed: false,
			retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000))
		};
	}

	existing.count += 1;
	return { allowed: true, retryAfterSeconds: 0 };
}

async function checkSingleLimiter(
	key: string,
	limiter: RateLimitLike | undefined,
	fallbackLimit: number,
	nowMs: number
): Promise<{ readonly allowed: boolean; readonly retryAfterSeconds: number }> {
	if (limiter !== undefined) {
		const outcome = await limiter.limit({ key });
		return outcome.success
			? { allowed: true, retryAfterSeconds: 0 }
			: { allowed: false, retryAfterSeconds: RATE_LIMIT_WINDOW_SECONDS };
	}
	return checkFallbackWindow(key, fallbackLimit, nowMs);
}

export async function checkScanRateLimits(input: {
	readonly clientIp: string;
	readonly targetHost: string;
	readonly ipLimiter?: RateLimitLike;
	readonly targetLimiter?: RateLimitLike;
	readonly nowMs?: number;
}): Promise<RateLimitResult> {
	const nowMs = input.nowMs ?? Date.now();
	const ipOutcome = await checkSingleLimiter(
		`ip:${input.clientIp}`,
		input.ipLimiter,
		FALLBACK_IP_LIMIT,
		nowMs
	);
	if (!ipOutcome.allowed) {
		return {
			allowed: false,
			scope: 'ip',
			retryAfterSeconds: ipOutcome.retryAfterSeconds
		};
	}

	const hostOutcome = await checkSingleLimiter(
		`host:${input.targetHost.toLowerCase()}`,
		input.targetLimiter,
		FALLBACK_TARGET_LIMIT,
		nowMs
	);
	if (!hostOutcome.allowed) {
		return {
			allowed: false,
			scope: 'target',
			retryAfterSeconds: hostOutcome.retryAfterSeconds
		};
	}

	return { allowed: true };
}

export function resetFallbackRateLimits(): void {
	fallbackBuckets.clear();
}
