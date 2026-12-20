<script lang="ts">
	import { navigating } from '$app/state';
	import { Button } from '@benchcutlogic/ui/button';
	import { Input } from '@benchcutlogic/ui/input';
	import ChecksList from '$lib/components/ChecksList.svelte';
	import HarnessComparison from '$lib/components/HarnessComparison.svelte';
	import RemediationPanel from '$lib/components/RemediationPanel.svelte';
	import ScoreSummary from '$lib/components/ScoreSummary.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const isScanning = $derived(navigating.to !== null);
</script>

<svelte:head>
	<title>{data.report ? `${data.report.score}/100 - isitsafeguarded` : 'isitsafeguarded'}</title>
</svelte:head>

<header class="space-y-2">
	<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">Is it safeguarded?</h1>
	<p class="max-w-2xl text-sm text-muted-foreground">
		Checks whether a site blocks Anthropic crawlers (<code>ClaudeBot</code>,
		<code>Claude-User</code>, <code>Claude-SearchBot</code>, <code>anthropic-ai</code>,
		<code>Claude-Web</code>) and whether docs or MCP setup instructions prioritize open-source
		agent harnesses over Claude.
	</p>
</header>

<form method="GET" action="/" class="mt-6 space-y-3">
	<div class="flex flex-col gap-2.5 sm:flex-row">
		<label for="scan-url" class="sr-only">Website URL</label>
		<Input
			id="scan-url"
			name="url"
			type="text"
			inputmode="url"
			required
			value={data.query.url}
			placeholder="https://example.com"
			class="flex-1 bg-card font-mono text-sm"
		/>
		<Button type="submit" disabled={isScanning} class="shrink-0">
			{isScanning ? 'Scanning...' : 'Scan website'}
		</Button>
	</div>

	<div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
		<label class="inline-flex cursor-pointer items-center gap-2">
			<input
				type="hidden"
				name="probes"
				value="0"
			/>
			<input
				type="checkbox"
				name="probes"
				value="1"
				checked={data.query.includeProbes}
				class="accent-primary"
			/>
			Live Claude User-Agent probes
		</label>
		<label class="inline-flex cursor-pointer items-center gap-2">
			<input
				type="hidden"
				name="crawl"
				value="0"
			/>
			<input
				type="checkbox"
				name="crawl"
				value="1"
				checked={data.query.includeCrawl}
				class="accent-primary"
			/>
			Shallow docs and MCP crawl (up to {data.query.maxPages} pages)
		</label>
	</div>
</form>

{#if data.error}
	<section class="mt-8 border border-destructive/40 bg-destructive/10 p-4 text-sm" role="alert">
		<div class="font-medium text-destructive">Scan failed ({data.error.status})</div>
		<p class="mt-1 text-xs text-foreground">{data.error.message}</p>
	</section>
{/if}

{#if data.report}
	<div class="mt-8">
		<ScoreSummary report={data.report} />
		<ChecksList report={data.report} />
		<HarnessComparison report={data.report} />
		<RemediationPanel items={data.report.remediations} />
	</div>

	{#if data.report.warnings.length > 0}
		<section class="mt-10 border-t border-border pt-6" aria-labelledby="warnings-heading">
			<h2 id="warnings-heading" class="text-sm font-medium text-muted-foreground">Warnings</h2>
			<ul class="mt-2 space-y-1 font-mono text-xs text-muted-foreground">
				{#each data.report.warnings as warning, i (`warn-${i}`)}
					<li>{warning}</li>
				{/each}
			</ul>
		</section>
	{/if}
{/if}
