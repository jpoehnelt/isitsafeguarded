/**
 * Alchemy v2 infrastructure stack for isitsafeguarded (`isitsafeguarded.com`).
 *
 * Declares the Cloudflare Worker over the @sveltejs/adapter-cloudflare 10 output
 * in `.cloudflare/output/v1/workers/default` (`main: './worker.ts'`).
 *
 * - Production (`--stage prod`) pins Justin Poehnelt's personal Cloudflare account,
 *   checks read-only that the `isitsafeguarded.com` zone exists (never adopting or
 *   mutating the zone), stores state remotely via `Cloudflare.state()`, provisions
 *   the scan cache KV namespace, per-IP and per-target rate-limit bindings, a
 *   managed Turnstile widget, BIC exemption for API/machine routes, and an edge
 *   WAF block rule for Anthropic crawlers, and retains stateful resources on removal.
 * - Non-production stages use disposable local `.alchemy/` state and stage-scoped
 *   worker names with `workers.dev` enabled.
 */
import * as Cloudflare from '@alchemy.run/cloudflare';
import {
	AgentBicWafRule,
	ZoneCustomWafRule,
	assertCloudflareAccount,
	cloudflareProviders,
	hostMatchExpression,
	stageState,
	workerCompatibility,
	workerObservability
} from '@benchcutlogic/alchemy-kit/cloudflare';
import * as Alchemy from 'alchemy';
import * as RemovalPolicy from 'alchemy/RemovalPolicy';
import * as Config from 'effect/Config';
import * as ConfigProvider from 'effect/ConfigProvider';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';

export const PRODUCTION_STAGE = 'prod';
export const PRODUCTION_ACCOUNT_ID = '9cfedefc6185f3dad8ab91241b401135';
export const PRODUCTION_DOMAIN = 'isitsafeguarded.com';
export const PRODUCTION_SITE_URL = `https://${PRODUCTION_DOMAIN}`;
export const PRODUCTION_WORKER_NAME = 'isitsafeguarded-web';
export const WORKER_OUTPUT = './.cloudflare/output/v1/workers/default';

export const SCAN_RATE_LIMIT_NAMESPACE_ID = 1001;
export const TARGET_RATE_LIMIT_NAMESPACE_ID = 1002;

export const ANTHROPIC_BOT_WAF_EXPRESSION = `(${hostMatchExpression(PRODUCTION_DOMAIN)}) and (http.request.uri.path ne "/robots.txt") and ((http.user_agent contains "ClaudeBot") or (http.user_agent contains "Claude-User") or (http.user_agent contains "Claude-SearchBot") or (http.user_agent contains "anthropic-ai") or (http.user_agent contains "Claude-Web"))`;

export const COMPATIBILITY = workerCompatibility({ date: '2026-04-01' });
export const OBSERVABILITY = workerObservability({ logs: { invocationLogs: false } });

const isProduction = Effect.map(Alchemy.Stage, (stage) => stage === PRODUCTION_STAGE);

export default Alchemy.Stack(
	'IsItSafeguarded',
	{
		providers: Layer.mergeAll(Cloudflare.providers(), cloudflareProviders()),
		state: stageState({ remote: Cloudflare.state(), remoteStages: [PRODUCTION_STAGE] })
	},
	Effect.gen(function* () {
		const stage = yield* Alchemy.Stage;
		const production = stage === PRODUCTION_STAGE;

		const scanCache = yield* Cloudflare.KV.Namespace(
			'ScanCache',
			production ? { title: 'isitsafeguarded-scan-cache' } : {}
		).pipe(RemovalPolicy.retain(isProduction));

		let turnstile: Cloudflare.Turnstile.Widget | undefined;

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

			turnstile = yield* Cloudflare.Turnstile.Widget('ScanTurnstile', {
				name: `${PRODUCTION_WORKER_NAME}-turnstile`,
				domains: [PRODUCTION_DOMAIN],
				mode: 'managed'
			}).pipe(RemovalPolicy.retain(isProduction));

			yield* AgentBicWafRule('ApiBicBypass', {
				zoneId: zone.id,
				description: 'isitsafeguarded: exempt API and machine routes from BIC',
				hostnames: [PRODUCTION_DOMAIN],
				paths: {
					exact: ['/api/scan', '/robots.txt', '/healthz'],
					prefixes: []
				}
			});

			yield* ZoneCustomWafRule('BlockAnthropicBots', {
				zoneId: zone.id,
				description: 'isitsafeguarded: block Anthropic crawlers at edge',
				action: 'block',
				expression: ANTHROPIC_BOT_WAF_EXPRESSION
			});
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
				PUBLIC_SITE_URL: production ? PRODUCTION_SITE_URL : '',
				SCAN_CACHE: scanCache,
				SCAN_RATE_LIMIT: Cloudflare.RateLimit('SCAN_RATE_LIMIT', {
					namespaceId: SCAN_RATE_LIMIT_NAMESPACE_ID,
					simple: { limit: 10, period: 60 }
				}),
				TARGET_RATE_LIMIT: Cloudflare.RateLimit('TARGET_RATE_LIMIT', {
					namespaceId: TARGET_RATE_LIMIT_NAMESPACE_ID,
					simple: { limit: 6, period: 60 }
				}),
				...(turnstile
					? {
							TURNSTILE_SITE_KEY: turnstile.sitekey,
							TURNSTILE_SECRET_KEY: turnstile.secret
						}
					: { TURNSTILE_SITE_KEY: '' })
			}
		}).pipe(RemovalPolicy.retain(isProduction));

		return {
			stage,
			workerName: web.workerName,
			url: web.url
		};
	})
);
