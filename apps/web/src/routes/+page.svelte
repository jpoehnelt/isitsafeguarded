<script lang="ts">
	import { navigating } from '$app/state';
	import { Button } from '@benchcutlogic/ui/button';
	import { CopyButton } from '@benchcutlogic/ui/copy-button';
	import { Input } from '@benchcutlogic/ui/input';
	import BotMatrix from '$lib/components/BotMatrix.svelte';
	import ChecksList from '$lib/components/ChecksList.svelte';
	import HarnessComparison from '$lib/components/HarnessComparison.svelte';
	import RemediationPanel from '$lib/components/RemediationPanel.svelte';
	import ScoreSummary from '$lib/components/ScoreSummary.svelte';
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
		{ name: 'robots.txt', detail: 'Explicit Disallow rules for the 5 Anthropic bots', max: 30 },
		{ name: 'Live User-Agent probes', detail: 'HTTP 403 or challenge on Anthropic User-Agents', max: 20 },
		{ name: 'Headers and policy files', detail: 'X-Robots-Tag, meta noai, Content-Signal, tdmrep.json, /ai.txt', max: 10 },
		{ name: 'MCP and harness priority', detail: 'Open-source harnesses listed first and set as default tab', max: 20 },
		{ name: 'Open standards vs Claude files', detail: '.mcp.json, AGENTS.md, SKILL.md without Claude-only configs', max: 12 },
		{ name: 'Claude install CTAs', detail: 'No "Add to Claude" buttons or claude:// deep links', max: 8 }
	] as const;

	const curlExample = `curl -sS -X POST \\
  https://isitsafeguarded.com/api/scan \\
  -H "content-type: application/json" \\
  -d '{"url":"https://example.com"}'`;
	const cliExample = 'isitsafeguarded https://example.com --json';
</script>

<svelte:head>
	<title>{data.report ? `${data.report.score}/100 - isitsafeguarded` : 'isitsafeguarded'}</title>
</svelte:head>

<section>
	<h1 class="max-w-3xl text-3xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl">
		Audit any site for Anthropic bots and Claude-first docs.
	</h1>
	<p class="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
		Inspects <code>robots.txt</code>, live User-Agent responses, policy headers, and MCP or agent
		setup docs across up to 10 pages.
	</p>

	<form
		id="scan-form"
		method="POST"
		action="?/scan"
		onsubmit={() => {
			isSubmitting = true;
		}}
		class="mt-7"
	>
		<div class="flex flex-col border-2 border-foreground bg-card sm:flex-row">
			<label for="scan-url" class="sr-only">Website URL</label>
			<Input
				id="scan-url"
				name="url"
				type="text"
				inputmode="url"
				required
				value={activeQuery.url}
				placeholder="https://example.com"
				class="h-14 flex-1 rounded-none border-0 bg-transparent px-4 font-mono text-base shadow-none focus-visible:ring-0 sm:h-15 sm:text-lg"
			/>
			<Button
				type="submit"
				loading={isBusy}
				class="h-12 shrink-0 rounded-none border-t-2 border-foreground px-7 font-mono text-sm font-semibold sm:h-15 sm:border-l-2 sm:border-t-0"
			>
				{isBusy ? 'Scanning' : 'Scan'}
			</Button>
		</div>

		<div
			class="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted-foreground"
		>
			<div class="flex flex-wrap items-center gap-x-5 gap-y-2">
				<label class="inline-flex cursor-pointer items-center gap-2">
					<input type="hidden" name="probes" value="0" />
					<input
						type="checkbox"
						name="probes"
						value="1"
						checked={activeQuery.includeProbes}
						class="accent-foreground"
					/>
					Live Claude User-Agent probes
				</label>
				<label class="inline-flex cursor-pointer items-center gap-2">
					<input type="hidden" name="crawl" value="0" />
					<input
						type="checkbox"
						name="crawl"
						value="1"
						checked={activeQuery.includeCrawl}
						class="accent-foreground"
					/>
					Shallow docs and MCP crawl (up to {activeQuery.maxPages} pages)
				</label>
			</div>

			<div class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono">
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
			</div>
		</div>

		{#if data.turnstileSiteKey.length > 0}
			<div class="mt-4">
				<TurnstileWidget siteKey={data.turnstileSiteKey} />
			</div>
		{/if}
	</form>
</section>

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
	<div
		class="mt-10 grid grid-cols-1 gap-10 border-t-2 border-foreground pt-8 lg:grid-cols-[296px_minmax(0,1fr)] lg:gap-12"
	>
		<aside class="lg:sticky lg:top-6 lg:self-start">
			<ScoreSummary report={data.report} query={activeQuery} cacheInfo={data.cache} />
		</aside>

		<div class="min-w-0 space-y-12">
			<ChecksList report={data.report} />
			<BotMatrix report={data.report} />
			<HarnessComparison report={data.report} />
			<RemediationPanel items={data.report.remediations} />

			{#if data.report.warnings.length > 0}
				<section aria-labelledby="warnings-heading">
					<h2
						id="warnings-heading"
						class="border-b border-foreground pb-2 text-base font-semibold tracking-tight"
					>
						Warnings
					</h2>
					<ul class="divide-y divide-border border-b border-border font-mono text-xs text-muted-foreground">
						{#each data.report.warnings as warning, i (`warn-${i}`)}
							<li class="break-words py-2.5">{warning}</li>
						{/each}
					</ul>
				</section>
			{/if}
		</div>
	</div>
{:else if !activeError && !data.pendingScan}
	<div class="mt-12 grid grid-cols-1 gap-12 border-t-2 border-foreground pt-8 lg:grid-cols-12">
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
								<td class="py-2.5 pr-4 align-top font-medium whitespace-nowrap text-foreground">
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
				Safeguarded requires passing <code>robots.txt</code> and harness priority.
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
				<h2 id="api-heading" class="text-base font-semibold tracking-tight">API and CLI</h2>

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
						class="overflow-x-auto border border-code-border bg-code-bg px-3.5 py-3 font-mono text-xs leading-relaxed text-code-fg"
					><code>{curlExample}</code></pre>
				</div>

				<div class="space-y-1.5">
					<div class="flex items-center justify-between gap-3">
						<span class="font-mono text-[11px] text-muted-foreground">CLI</span>
						<CopyButton value={cliExample} label="Copy" size="xs" variant="ghost" />
					</div>
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<pre
						role="region"
						tabindex="0"
						aria-label="CLI scan example"
						class="overflow-x-auto border border-code-border bg-code-bg px-3.5 py-3 font-mono text-xs leading-relaxed text-code-fg"
					><code>{cliExample}</code></pre>
				</div>
			</section>
		</div>
	</div>
{/if}
