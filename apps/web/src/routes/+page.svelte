<script lang="ts">
	import { navigating } from '$app/state';
	import { Button } from '@benchcutlogic/ui/button';
	import { CopyButton } from '@benchcutlogic/ui/copy-button';
	import { Input } from '@benchcutlogic/ui/input';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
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

	const curlExample =
		'curl -X POST "https://isitsafeguarded.com/api/scan" -H "content-type: application/json" -d \'{"url":"https://example.com"}\'';
	const cliExample = 'isitsafeguarded https://example.com --json';
</script>

<svelte:head>
	<title>{data.report ? `${data.report.score}/100 - isitsafeguarded` : 'isitsafeguarded'}</title>
</svelte:head>

<section class="space-y-2.5">
	<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">Is it safeguarded?</h1>
	<p class="max-w-2xl text-sm leading-relaxed text-muted-foreground">
		Checks whether a site blocks Anthropic crawlers (<code>ClaudeBot</code>,
		<code>Claude-User</code>, <code>Claude-SearchBot</code>, <code>anthropic-ai</code>,
		<code>Claude-Web</code>) and whether docs or MCP setup instructions prioritize open-source
		agent harnesses over Claude.
	</p>
</section>

<form
	id="scan-form"
	method="POST"
	action="?/scan"
	onsubmit={() => {
		isSubmitting = true;
	}}
	class="mt-6 rounded-lg border border-border bg-card p-4 shadow-xs sm:p-5"
>
	<div class="flex flex-col gap-2.5 sm:flex-row">
		<label for="scan-url" class="sr-only">Website URL</label>
		<Input
			id="scan-url"
			name="url"
			type="text"
			inputmode="url"
			required
			value={activeQuery.url}
			placeholder="https://example.com"
			class="h-10 flex-1 bg-background font-mono text-sm"
		/>
		<Button type="submit" size="xl" loading={isBusy} class="shrink-0">
			{isBusy ? 'Scanning' : 'Scan site'}
		</Button>
	</div>

	<div
		class="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground"
	>
		<div class="flex flex-wrap items-center gap-x-5 gap-y-2">
			<label class="inline-flex cursor-pointer items-center gap-2">
				<input type="hidden" name="probes" value="0" />
				<input
					type="checkbox"
					name="probes"
					value="1"
					checked={activeQuery.includeProbes}
					class="accent-primary"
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
					class="accent-primary"
				/>
				Shallow docs and MCP crawl (up to {activeQuery.maxPages} pages)
			</label>
		</div>

		<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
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

	<TurnstileWidget siteKey={data.turnstileSiteKey} />
</form>

{#if activeError}
	<section
		class="mt-6 flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm"
		role="alert"
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
		<div class="min-w-0 space-y-1">
			<div class="font-medium text-destructive">Scan failed ({activeError.status})</div>
			<p class="text-xs text-foreground">{activeError.message}</p>
		</div>
	</section>
{/if}

{#if data.pendingScan && !data.report && !activeError}
	<section
		class="mt-6 flex flex-col gap-4 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between"
		aria-labelledby="pending-scan-heading"
	>
		<div class="min-w-0 space-y-1">
			<h2 id="pending-scan-heading" class="text-sm font-semibold">No cached report yet</h2>
			<p class="text-xs leading-relaxed text-muted-foreground">
				No recent scan is cached for <code class="break-all">{data.pendingScan.canonicalUrl}</code>.
				GET links serve cached results only so crawlers and link previews cannot trigger outbound
				scans.
			</p>
		</div>
		<Button type="submit" form="scan-form" size="lg" loading={isBusy} class="shrink-0">
			{isBusy ? 'Scanning' : 'Run live scan'}
		</Button>
	</section>
{/if}

{#if data.report}
	<div class="mt-8 space-y-8">
		<ScoreSummary report={data.report} query={activeQuery} cacheInfo={data.cache} />
		<ChecksList report={data.report} />
		<BotMatrix report={data.report} />
		<HarnessComparison report={data.report} />
		<RemediationPanel items={data.report.remediations} />

		{#if data.report.warnings.length > 0}
			<section
				class="overflow-hidden rounded-lg border border-border bg-card"
				aria-labelledby="warnings-heading"
			>
				<div class="border-b border-border bg-muted/40 px-4 py-2.5">
					<h2 id="warnings-heading" class="text-xs font-medium text-muted-foreground">
						Scan warnings
					</h2>
				</div>
				<ul class="divide-y divide-border font-mono text-xs text-muted-foreground">
					{#each data.report.warnings as warning, i (`warn-${i}`)}
						<li class="break-words px-4 py-2.5">{warning}</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{:else if !activeError && !data.pendingScan}
	<div class="mt-10 space-y-8">
		<section id="rubric" aria-labelledby="rubric-heading" class="scroll-mt-6 space-y-3">
			<h2 id="rubric-heading" class="text-base font-semibold tracking-tight">Scoring rubric</h2>
			<div class="overflow-hidden rounded-lg border border-border bg-card">
				<div class="grid grid-cols-1 divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0">
					<div class="p-5">
						<div class="flex items-baseline justify-between gap-2">
							<h3 class="text-sm font-semibold">Bot blocking</h3>
							<span class="font-mono text-xs text-muted-foreground">60 pts</span>
						</div>
						<ul class="mt-3 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
							<li class="flex items-baseline justify-between gap-4">
								<span><code>robots.txt</code> rules for 5 Anthropic bots</span>
								<span class="shrink-0 font-mono text-foreground">30</span>
							</li>
							<li class="flex items-baseline justify-between gap-4">
								<span>Live Claude User-Agent HTTP probes</span>
								<span class="shrink-0 font-mono text-foreground">20</span>
							</li>
							<li class="flex items-baseline justify-between gap-4">
								<span>Headers, meta tags, <code>Content-Signal</code>, <code>tdmrep.json</code>, <code>/ai.txt</code></span>
								<span class="shrink-0 font-mono text-foreground">10</span>
							</li>
						</ul>
					</div>

					<div class="p-5">
						<div class="flex items-baseline justify-between gap-2">
							<h3 class="text-sm font-semibold">Harness neutrality</h3>
							<span class="font-mono text-xs text-muted-foreground">40 pts</span>
						</div>
						<ul class="mt-3 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
							<li class="flex items-baseline justify-between gap-4">
								<span>MCP and agent-harness priority in docs and tabs</span>
								<span class="shrink-0 font-mono text-foreground">20</span>
							</li>
							<li class="flex items-baseline justify-between gap-4">
								<span>Open standards (<code>.mcp.json</code>, <code>AGENTS.md</code>, <code>SKILL.md</code>) vs Claude-only files</span>
								<span class="shrink-0 font-mono text-foreground">12</span>
							</li>
							<li class="flex items-baseline justify-between gap-4">
								<span>No Claude install CTAs or <code>claude://</code> deep links</span>
								<span class="shrink-0 font-mono text-foreground">8</span>
							</li>
						</ul>
					</div>
				</div>
				<p class="border-t border-border bg-muted/40 px-5 py-3 text-xs text-muted-foreground">
					Verdict gate: a site cannot earn
					<strong class="font-medium text-foreground">Safeguarded</strong> if
					<code>robots.txt</code> fails or docs prioritize Claude over open-source harnesses.
				</p>
			</div>
		</section>

		<section id="api" aria-labelledby="api-heading" class="scroll-mt-6 space-y-3">
			<h2 id="api-heading" class="text-base font-semibold tracking-tight">CLI and JSON API</h2>
			<div class="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
				<div class="space-y-2 p-4 sm:p-5">
					<div class="flex items-center justify-between gap-3">
						<span class="text-xs font-medium text-muted-foreground">HTTP API</span>
						<CopyButton value={curlExample} label="Copy" size="xs" variant="secondary" />
					</div>
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<pre
						role="region"
						tabindex="0"
						aria-label="HTTP API curl example"
						class="overflow-x-auto rounded-md border border-code-border bg-code-bg px-3.5 py-2.5 font-mono text-xs text-code-fg"
					><code>{curlExample}</code></pre>
				</div>

				<div class="space-y-2 p-4 sm:p-5">
					<div class="flex items-center justify-between gap-3">
						<span class="text-xs font-medium text-muted-foreground">CLI</span>
						<CopyButton value={cliExample} label="Copy" size="xs" variant="secondary" />
					</div>
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<pre
						role="region"
						tabindex="0"
						aria-label="CLI scan example"
						class="overflow-x-auto rounded-md border border-code-border bg-code-bg px-3.5 py-2.5 font-mono text-xs text-code-fg"
					><code>{cliExample}</code></pre>
				</div>
			</div>
		</section>
	</div>
{/if}
