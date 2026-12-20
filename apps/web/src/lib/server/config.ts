export interface AppConfig {
	readonly fixtureMode: boolean;
}

export function readAppConfig(): AppConfig {
	const raw = process.env.ISITSAFEGUARDED_FIXTURE_MODE;
	return {
		fixtureMode: raw === '1' || raw?.toLowerCase() === 'true'
	};
}
