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
 * Boundary runner for SvelteKit loads and endpoints. Forwards the request
 * AbortSignal so a disconnected client interrupts the in-flight scan.
 */
export function runServerResult<A, E>(
	effect: Effect.Effect<A, E, never>,
	options?: { readonly signal?: AbortSignal }
): Promise<Result.Result<A, E>> {
	return serverRuntime().runPromise(
		effect.pipe(
			Effect.tapError((error) => Effect.logWarning('scan.failure', { error })),
			Effect.result
		),
		options?.signal ? { signal: options.signal } : undefined
	);
}
