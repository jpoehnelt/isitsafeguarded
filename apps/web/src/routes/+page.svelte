<script lang="ts">
	import { navigating } from '$app/state';
	import { Button } from '@benchcutlogic/ui/button';
	import { CopyButton } from '@benchcutlogic/ui/copy-button';
	import { Input } from '@benchcutlogic/ui/input';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import ScanResult from '$lib/components/ScanResult.svelte';
	import SocialHead from '$lib/components/SocialHead.svelte';
	import TurnstileWidget from '$lib/components/TurnstileWidget.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let isSubmitting = $state(false);

	$effect(() => {
		const reset = () => {
			isSubmitting = false;
		};
		window.addEventListener('pageshow', reset);
		return () => window.removeEventListener('pageshow', reset);
	});

	const activeQuery = $derived(form?.query ?? data.query);
	const activeError = $derived(form?.error ?? data.error);
	const isBusy = $derived(isSubmitting || navigating.to !== null);

	const scoringRows = [
		{ name: 'robots.txt', detail: 'Explicit Disallow rules for the 5 Anthropic bots', max: 20 },
		{
			name: 'Live User-Agent probes',
			detail: 'HTTP 403 or challenge on Anthropic User-Agents',
			max: 20
		},
		{
			name: 'Headers and policy files',
			detail: 'X-Robots-Tag, meta noai, Content-Signal, tdmrep.json, /ai.txt',
			max: 10
		},
		{
			name: 'MCP and harness priority',
			detail: 'Default tab, then install action, then order of mentions',
			max: 25
		},
		{
			name: 'Open standards vs Claude files',
			detail: '.mcp.json, AGENTS.md, SKILL.md without Claude-only configs',
			max: 15
		},
		{
			name: 'Claude install CTAs',
			detail: 'No "Add to Claude" buttons or claude:// deep links',
			max: 10
		}
	] as const;

	const skillCommand = 'npx skills add jpoehnelt/isitsafeguarded';
	const curlExample = `curl -sS -X POST \\
  https://isitsafeguarded.com/api/scan \\
  -H "content-type: application/json" \\
  -d '{"url":"https://example.com"}'`;
</script>

<SocialHead report={data.report} />

<section>
	{#if data.report}
		<h1 class="text-2xl font-semibold tracking-tight">Scan results</h1>
	{:else}
		<h1
			class="max-w-3xl text-balance text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-5xl"
		>
			Audit any site for Anthropic bots and Claude-first docs.
		</h1>
		<div class="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm">
			<p class="max-w-2xl leading-relaxed text-muted-foreground">
				Check crawler rules, live responses, and how setup guides present AI tools.
			</p>
			<nav
				aria-label="Project"
				class="-my-2 flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1 font-medium"
			>
				<a
					href="https://github.com/jpoehnelt/isitsafeguarded"
					target="_blank"
					rel="noopener noreferrer"
					class="inline-flex min-h-11 items-center gap-1.5 underline decoration-border underline-offset-4 hover:decoration-foreground"
				>
					GitHub <ExternalLink class="size-3" aria-hidden="true" />
				</a>
				<a
					href="https://github.com/jpoehnelt/isitsafeguarded/blob/main/skills/isitsafeguarded/SKILL.md"
					target="_blank"
					rel="noopener noreferrer"
					class="inline-flex min-h-11 items-center gap-1.5 underline decoration-border underline-offset-4 hover:decoration-foreground"
				>
					Agent skill <ExternalLink class="size-3" aria-hidden="true" />
				</a>
				<CopyButton
					value={skillCommand}
					label={skillCommand}
					aria-label={`Copy agent skill install command: ${skillCommand}`}
					title="Copy agent skill install command"
					variant="ghost"
					style={`--command-width: ${skillCommand.length}ch`}
					class="h-auto min-h-11 max-w-full cursor-pointer flex-row-reverse gap-3 rounded-sm border-border bg-muted py-1 text-left font-mono text-[11px] whitespace-normal hover:border-foreground sm:text-xs [&>span]:w-(--command-width) [&>span]:min-w-0 [&>span]:break-words"
				/>
			</nav>
		</div>
	{/if}

	<form
		id="scan-form"
		method="POST"
		action="?/scan"
		onsubmit={() => {
			isSubmitting = true;
		}}
		class={data.report ? 'mt-3' : 'mt-6'}
	>
		<input type="hidden" name="maxPages" value={activeQuery.maxPages} />
		<label for="scan-url" class={data.report ? 'sr-only' : 'mb-2 block text-sm font-medium'}
			>Website URL</label
		>
		<div class="grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-2 sm:gap-3">
			<Input
				id="scan-url"
				name="url"
				type="text"
				inputmode="url"
				autocomplete="url"
				autocapitalize="none"
				autocorrect="off"
				spellcheck={false}
				enterkeyhint="go"
				required
				value={activeQuery.url}
				placeholder="https://example.com"
				class="h-13 min-w-0 rounded-sm border border-muted-foreground bg-card text-ellipsis focus:text-clip px-3 text-base shadow-none focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring/30 sm:h-14 sm:px-4 sm:text-lg"
			/>
			<Button
				type="submit"
				loading={isBusy}
				class="h-13 min-w-20 rounded-sm px-5 text-base font-semibold sm:h-14 sm:px-9"
			>
				{isBusy ? 'Scanning' : 'Scan'}
			</Button>
		</div>

		<div class="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
			<div class="flex flex-col items-start gap-x-5 sm:flex-row sm:flex-wrap">
				<label class="inline-flex min-h-10 cursor-pointer items-center gap-2.5">
					<input type="hidden" name="probes" value="0" />
					<input
						type="checkbox"
						name="probes"
						value="1"
						checked={activeQuery.includeProbes}
						class="size-4 shrink-0 accent-foreground"
					/>
					Test Claude bot access
				</label>
				<label class="inline-flex min-h-10 cursor-pointer items-center gap-2.5">
					<input type="hidden" name="crawl" value="0" />
					<input
						type="checkbox"
						name="crawl"
						value="1"
						checked={activeQuery.includeCrawl}
						class="size-4 shrink-0 accent-foreground"
					/>
					Check linked docs (up to {activeQuery.maxPages} pages)
				</label>
			</div>

			{#if !data.report}<div
					class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted-foreground"
				>
					<span>Try:</span>
					<a
						href="/?url=https%3A%2F%2Fmodelcontextprotocol.io"
						class="underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-foreground"
					>
						modelcontextprotocol.io
					</a>
					<span aria-hidden="true">/</span>
					<a
						href="/?url=https%3A%2F%2Fexample.com"
						class="underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-foreground"
					>
						example.com
					</a>
				</div>{/if}
		</div>

		{#if data.turnstileSiteKey.length > 0}
			<div class="max-w-sm">
				<TurnstileWidget siteKey={data.turnstileSiteKey} />
			</div>
		{/if}
	</form>
</section>

{#if form?.shareError}
	<p role="alert" class="mt-4 text-sm text-destructive">{form.shareError}</p>
{/if}

{#if activeError}
	<section
		class="mt-8 border-y border-destructive/50 border-l-4 border-l-destructive bg-destructive/5 py-4 pl-4 pr-3 text-sm"
		role="alert"
	>
		<div class="font-mono text-xs font-semibold text-destructive">
			Scan failed (HTTP {activeError.status})
		</div>
		<p class="mt-1 text-xs leading-relaxed text-foreground">{activeError.message}</p>
	</section>
{/if}

{#if data.pendingScan && !data.report && !activeError}
	<section
		class="mt-8 flex flex-col gap-4 border-y border-border py-5 sm:flex-row sm:items-center sm:justify-between"
		aria-labelledby="pending-scan-heading"
	>
		<div class="min-w-0 space-y-1">
			<h2 id="pending-scan-heading" class="text-sm font-semibold">No cached report yet</h2>
			<p class="text-xs leading-relaxed text-muted-foreground">
				No recent scan is cached for <code class="break-all">{data.pendingScan.canonicalUrl}</code>.
				GET links return cached reports only so crawlers and link previews do not trigger outbound
				scans.
			</p>
		</div>
		<Button
			type="submit"
			form="scan-form"
			size="lg"
			loading={isBusy}
			class="shrink-0 rounded-sm font-mono text-xs font-semibold"
		>
			{isBusy ? 'Scanning' : 'Run live scan'}
		</Button>
	</section>
{/if}

{#if data.report}
	<ScanResult report={data.report} query={data.query} cacheInfo={data.cache} />
{:else if !activeError && !data.pendingScan}
	<div
		class="mt-7 grid grid-cols-1 gap-10 sm:mt-12 border-t-2 border-foreground pt-8 lg:grid-cols-12"
	>
		<section id="rubric" aria-labelledby="rubric-heading" class="scroll-mt-6 lg:col-span-7">
			<h2 id="rubric-heading" class="text-base font-semibold tracking-tight">Scoring</h2>
			<div class="mt-3 overflow-x-auto">
				<table class="w-full border-y border-border text-left text-xs">
					<thead class="border-b border-foreground text-[11px] font-semibold text-foreground">
						<tr>
							<th class="py-2 pr-4">Check</th>
							<th class="py-2 pr-4">What it inspects</th>
							<th class="py-2 text-right font-mono">Max</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-border">
						{#each scoringRows as row (row.name)}
							<tr>
								<td class="py-2.5 pr-4 align-top font-medium text-foreground sm:whitespace-nowrap">
									{row.name}
								</td>
								<td class="py-2.5 pr-4 align-top text-muted-foreground">{row.detail}</td>
								<td class="py-2.5 text-right align-top font-mono font-semibold text-foreground">
									{row.max}
								</td>
							</tr>
						{/each}
					</tbody>
					<tfoot class="border-t border-foreground font-mono text-xs font-semibold text-foreground">
						<tr>
							<td class="py-2 pr-4" colspan="2">Total</td>
							<td class="py-2 text-right">100</td>
						</tr>
					</tfoot>
				</table>
			</div>
			<p class="mt-3 text-xs text-muted-foreground">
				Bot blocking and harness neutrality each count for 50 points. When live tests are skipped or
				inconclusive, their 20 points move to <code>robots.txt</code>. Scans that find a harness
				such as OpenCode or Codex and no mention of Claude earn 1,000 points.
			</p>
		</section>

		<div class="space-y-10 lg:col-span-5">
			<section aria-labelledby="audited-bots-heading">
				<h2 id="audited-bots-heading" class="text-base font-semibold tracking-tight">
					Audited Anthropic bots
				</h2>
				<div class="mt-3 overflow-x-auto">
					<table class="w-full border-y border-border text-left text-xs">
						<thead class="border-b border-foreground text-[11px] font-semibold text-foreground">
							<tr>
								<th class="py-2 pr-3">Token</th>
								<th class="py-2 pr-3">Role</th>
								<th class="py-2 text-right">Live probe</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-border">
							{#each data.auditedBots as bot (bot.token)}
								<tr>
									<td class="py-2 pr-3 font-mono font-medium whitespace-nowrap text-foreground">
										{bot.token}
									</td>
									<td class="py-2 pr-3 text-muted-foreground">{bot.role}</td>
									<td class="py-2 text-right font-mono text-muted-foreground">
										{bot.probed ? 'Yes' : 'robots.txt only'}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>

			<section id="api" aria-labelledby="api-heading" class="scroll-mt-6 space-y-4">
				<h2 id="api-heading" class="text-base font-semibold tracking-tight">API</h2>

				<div class="space-y-1.5">
					<div class="flex items-center justify-between gap-3">
						<span class="font-mono text-[11px] text-muted-foreground">POST /api/scan</span>
						<CopyButton value={curlExample} label="Copy" size="xs" variant="ghost" />
					</div>
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<pre
						role="region"
						tabindex="0"
						aria-label="HTTP API curl example"
						class="overflow-x-auto border border-code-border bg-code-bg px-3.5 py-3 font-mono text-xs leading-relaxed text-code-fg"><code
							>{curlExample}</code
						></pre>
				</div>
			</section>
		</div>
	</div>
{/if}
