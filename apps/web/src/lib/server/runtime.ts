import { scrubError } from '@benchcutlogic/edge-kit/scrub';
import { structuredLoggerLayer } from '@benchcutlogic/effect-kit/worker';
import * as Effect from 'effect/Effect';
import * as ManagedRuntime from 'effect/ManagedRuntime';
import type * as Result from 'effect/Result';

type ServerRuntime = ManagedRuntime.ManagedRuntime<never, never>;

let cachedRuntime: ServerRuntime | null = null;

function serverRuntime(): ServerRuntime {
	if (cachedRuntime === null) {
		cachedRuntime = ManagedRuntime.make(structuredLoggerLayer('isitsafeguarded-web', 'production'));
	}
	return cachedRuntime;
}

/**
 * Scrubs secret tokens, auth headers, and query strings from scan errors before
 * emitting structured Worker logs.
 */
export function scrubScanLogError(error: unknown): {
	readonly name: string;
	readonly tag?: string;
	readonly message: string;
} {
	const scrubbed = scrubError(error, {
		redactEmails: true,
		redactIpAddresses: true,
		redactHomePaths: true
	});
	const tag =
		typeof error === 'object' && error !== null && '_tag' in error && typeof error._tag === 'string'
			? error._tag
			: undefined;
	return {
		name: scrubbed.name,
		...(tag !== undefined ? { tag } : {}),
		message: scrubbed.message
	};
}

/**
 * Boundary runner for SvelteKit loads and endpoints. Forwards the request
 * AbortSignal so a disconnected client interrupts the in-flight scan.
 */
export function runServerResult<A, E>(
	effect: Effect.Effect<A, E, never>,
	options?: { readonly signal?: AbortSignal }
): Promise<Result.Result<A, E>> {
	return serverRuntime().runPromise(
		effect.pipe(
			Effect.tapError((error) =>
				Effect.logWarning('scan.failure', { error: scrubScanLogError(error) })
			),
			Effect.result
		),
		options?.signal ? { signal: options.signal } : undefined
	);
}
