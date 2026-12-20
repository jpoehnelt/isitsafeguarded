export const env: Record<string, unknown> = {};

export function waitUntil(_promise: Promise<unknown>): void {
	// No-op in unit tests.
}

export function setMockCloudflareEnv(overrides: Record<string, unknown>): void {
	Object.assign(env, overrides);
}

export function resetMockCloudflareEnv(): void {
	for (const key of Object.keys(env)) {
		delete env[key];
	}
}
