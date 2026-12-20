import * as Data from 'effect/Data';

export class SafeguardInvalidUrlError extends Data.TaggedError('SafeguardInvalidUrlError')<{
	readonly url: string;
	readonly reason: string;
}> {
	override get message(): string {
		return `Invalid target URL "${this.url}": ${this.reason}`;
	}
}

export class SafeguardTargetBlockedError extends Data.TaggedError('SafeguardTargetBlockedError')<{
	readonly url: string;
	readonly reason: string;
	readonly address?: string;
}> {
	override get message(): string {
		const addr = this.address ? ` (${this.address})` : '';
		return `Target URL blocked by SSRF guard "${this.url}"${addr}: ${this.reason}`;
	}
}

export class SafeguardScanTimeoutError extends Data.TaggedError('SafeguardScanTimeoutError')<{
	readonly url: string;
	readonly timeoutMs: number;
}> {
	override get message(): string {
		return `Scan of "${this.url}" exceeded deadline of ${this.timeoutMs}ms`;
	}
}

export class SafeguardRequestError extends Data.TaggedError('SafeguardRequestError')<{
	readonly url: string;
	readonly cause: unknown;
}> {
	override get message(): string {
		const detail = this.cause instanceof Error ? this.cause.message : String(this.cause);
		return `Request failed for "${this.url}": ${detail}`;
	}
}

export type SafeguardScanError =
	| SafeguardInvalidUrlError
	| SafeguardTargetBlockedError
	| SafeguardScanTimeoutError
	| SafeguardRequestError;
