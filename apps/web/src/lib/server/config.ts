import { readWorkerEnv } from './env.js';

export interface AppConfig {
	readonly fixtureMode: boolean;
	readonly publicSiteUrl: string;
	readonly turnstileSiteKey: string;
	readonly turnstileSecretKey: string;
}

export function readAppConfig(): AppConfig {
	const env = readWorkerEnv();
	const rawFixture = env.ISITSAFEGUARDED_FIXTURE_MODE.trim().toLowerCase();
	return {
		fixtureMode: rawFixture === '1' || rawFixture === 'true',
		publicSiteUrl: env.PUBLIC_SITE_URL.trim(),
		turnstileSiteKey: env.TURNSTILE_SITE_KEY.trim(),
		turnstileSecretKey: env.TURNSTILE_SECRET_KEY.trim()
	};
}
