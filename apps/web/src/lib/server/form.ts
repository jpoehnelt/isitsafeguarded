import { BodyReadError, BodyTooLargeError, readCappedBytes } from '@benchcutlogic/edge-kit/body';
import * as Data from 'effect/Data';
import * as Effect from 'effect/Effect';

export const MAX_FORM_BODY_BYTES = 16 * 1024;

export class UnsupportedFormMediaTypeError extends Data.TaggedError(
	'UnsupportedFormMediaTypeError'
)<{
	readonly contentType: string;
}> {
	override get message(): string {
		return 'Form Content-Type must be application/x-www-form-urlencoded or multipart/form-data.';
	}
}

export type FormReadError = BodyTooLargeError | BodyReadError | UnsupportedFormMediaTypeError;

const utf8Decoder = new TextDecoder('utf-8', { fatal: false });

/**
 * Reads an HTML form POST body with a strict streaming byte cap, preserving
 * repeated keys such as `probes=0&probes=1`.
 */
export function readCappedFormParams(
	request: Request,
	maxBytes: number = MAX_FORM_BODY_BYTES
): Effect.Effect<URLSearchParams, FormReadError> {
	return Effect.gen(function* () {
		const rawContentType = request.headers.get('content-type') ?? '';
		const lower = rawContentType.toLowerCase();
		const isUrlEncoded = lower.includes('application/x-www-form-urlencoded');
		const isMultipart = lower.includes('multipart/form-data');

		if (!isUrlEncoded && !isMultipart) {
			return yield* new UnsupportedFormMediaTypeError({ contentType: rawContentType });
		}

		const bytes = yield* readCappedBytes(request, { maxBytes });

		if (isUrlEncoded) {
			return new URLSearchParams(utf8Decoder.decode(bytes));
		}

		const formData = yield* Effect.tryPromise({
			try: () =>
				new Response(bytes.slice(), { headers: { 'content-type': rawContentType } }).formData(),
			catch: (cause) => new BodyReadError({ cause })
		});

		const params = new URLSearchParams();
		for (const [key, value] of formData.entries()) {
			if (typeof value === 'string') {
				params.append(key, value);
			}
		}
		return params;
	});
}
