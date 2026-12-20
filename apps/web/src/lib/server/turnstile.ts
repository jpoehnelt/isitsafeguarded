import * as Data from 'effect/Data';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';

export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TURNSTILE_TIMEOUT_MS = 5_000;

export class TurnstileMissingTokenError extends Data.TaggedError('TurnstileMissingTokenError')<{
	readonly reason?: string;
}> {
	override get message(): string {
		return 'Complete the verification check before running a live scan.';
	}
}

export class TurnstileRejectedError extends Data.TaggedError('TurnstileRejectedError')<{
	readonly codes: ReadonlyArray<string>;
}> {
	override get message(): string {
		return 'Verification check failed. Please retry and submit the scan again.';
	}
}

export class TurnstileUnavailableError extends Data.TaggedError('TurnstileUnavailableError')<{
	readonly cause?: unknown;
}> {
	override get message(): string {
		return 'Verification service is temporarily unavailable. Please try again.';
	}
}

export type TurnstileError =
	| TurnstileMissingTokenError
	| TurnstileRejectedError
	| TurnstileUnavailableError;

const TurnstileVerifyResponseSchema = Schema.Struct({
	success: Schema.Boolean,
	hostname: Schema.optional(Schema.String),
	'error-codes': Schema.optional(Schema.Array(Schema.String))
});

export function verifyTurnstileToken(input: {
	readonly token: string;
	readonly secretKey: string;
	readonly remoteIp?: string;
	readonly expectedHostname?: string;
	readonly fetchImpl?: typeof fetch;
}): Effect.Effect<void, TurnstileError> {
	return Effect.gen(function* () {
		const token = input.token.trim();
		if (token.length === 0) {
			return yield* new TurnstileMissingTokenError({});
		}

		const body = new URLSearchParams({
			secret: input.secretKey,
			response: token
		});
		if (input.remoteIp && input.remoteIp !== 'unknown') {
			body.set('remoteip', input.remoteIp);
		}

		const fetchFn = input.fetchImpl ?? fetch;

		const rawJson = yield* Effect.tryPromise({
			try: async () => {
				const res = await fetchFn(TURNSTILE_VERIFY_URL, {
					method: 'POST',
					headers: { 'content-type': 'application/x-www-form-urlencoded' },
					body: body.toString()
				});
				if (!res.ok) {
					throw new Error(`Turnstile verify returned HTTP ${res.status}`);
				}
				return (await res.json()) as unknown;
			},
			catch: (cause) => new TurnstileUnavailableError({ cause })
		}).pipe(
			Effect.timeoutOrElse({
				duration: Duration.millis(TURNSTILE_TIMEOUT_MS),
				orElse: () => Effect.fail(new TurnstileUnavailableError({}))
			})
		);

		const decoded = yield* Schema.decodeUnknownEffect(TurnstileVerifyResponseSchema)(rawJson).pipe(
			Effect.mapError((cause) => new TurnstileUnavailableError({ cause }))
		);

		if (!decoded.success) {
			return yield* new TurnstileRejectedError({ codes: decoded['error-codes'] ?? [] });
		}

		if (
			input.expectedHostname &&
			decoded.hostname &&
			decoded.hostname.toLowerCase() !== input.expectedHostname.toLowerCase()
		) {
			return yield* new TurnstileRejectedError({ codes: ['hostname-mismatch'] });
		}
	});
}
