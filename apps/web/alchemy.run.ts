/**
 * Alchemy v2 infrastructure stack for isitsafeguarded (`isitsafeguarded.com`).
 *
 * Declares the Cloudflare Worker over the @sveltejs/adapter-cloudflare 10 output
 * in `.cloudflare/output/v1/workers/default` (`main: './worker.ts'`).
 *
 * - Production (`--stage prod`) pins Justin Poehnelt's personal Cloudflare account,
 *   checks read-only that the `isitsafeguarded.com` zone exists (never adopting or
 *   mutating the zone), stores state remotely via `Cloudflare.state()`, and retains
 *   the Worker on removal.
 * - Non-production stages use disposable local `.alchemy/` state and stage-scoped
 *   worker names with `workers.dev` enabled.
 */
import * as Cloudflare from '@alchemy.run/cloudflare';
import {
	assertCloudflareAccount,
	stageState,
	workerCompatibility,
	workerObservability
} from '@benchcutlogic/alchemy-kit/cloudflare';
import * as Alchemy from 'alchemy';
import * as RemovalPolicy from 'alchemy/RemovalPolicy';
import * as Config from 'effect/Config';
import * as ConfigProvider from 'effect/ConfigProvider';
import * as Effect from 'effect/Effect';

export const PRODUCTION_STAGE = 'prod';
export const PRODUCTION_ACCOUNT_ID = '9cfedefc6185f3dad8ab91241b401135';
export const PRODUCTION_DOMAIN = 'isitsafeguarded.com';
export const PRODUCTION_SITE_URL = `https://${PRODUCTION_DOMAIN}`;
export const PRODUCTION_WORKER_NAME = 'isitsafeguarded-web';
export const WORKER_OUTPUT = './.cloudflare/output/v1/workers/default';

export const COMPATIBILITY = workerCompatibility({ date: '2026-04-01' });
export const OBSERVABILITY = workerObservability({ logs: { invocationLogs: false } });

const isProduction = Effect.map(Alchemy.Stage, (stage) => stage === PRODUCTION_STAGE);

export default Alchemy.Stack(
	'IsItSafeguarded',
	{
		providers: Cloudflare.providers(),
		state: stageState({ remote: Cloudflare.state(), remoteStages: [PRODUCTION_STAGE] })
	},
	Effect.gen(function* () {
		const stage = yield* Alchemy.Stage;
		const production = stage === PRODUCTION_STAGE;

		if (production) {
			const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;
			yield* assertCloudflareAccount(accountId, PRODUCTION_ACCOUNT_ID, 'isitsafeguarded').pipe(
				Effect.catchTag('CloudflareAccountMismatch', (error) => Effect.die(error))
			);

			const zone = yield* Cloudflare.Zone.findZoneByName({
				accountId,
				name: PRODUCTION_DOMAIN
			}).pipe(
				Effect.mapError(
					(cause) =>
						new Config.ConfigError(
							new ConfigProvider.SourceError({ message: 'Cloudflare zone lookup failed', cause })
						)
				)
			);
			if (zone === undefined) {
				return yield* Effect.die(
					new Error(`Cloudflare zone ${PRODUCTION_DOMAIN} not found in account ${accountId}.`)
				);
			}
		}

		const web = yield* Cloudflare.Worker('Web', {
			name: production ? PRODUCTION_WORKER_NAME : `isitsafeguarded-web-${stage}`,
			main: './worker.ts',
			assets: { directory: `${WORKER_OUTPUT}/assets` },
			compatibility: COMPATIBILITY,
			...(production ? { domain: PRODUCTION_DOMAIN } : {}),
			workersDev: !production,
			observability: OBSERVABILITY,
			env: {
				PUBLIC_SITE_URL: production ? PRODUCTION_SITE_URL : ''
			}
		}).pipe(RemovalPolicy.retain(isProduction));

		return {
			stage,
			workerName: web.workerName,
			url: web.url
		};
	})
);
