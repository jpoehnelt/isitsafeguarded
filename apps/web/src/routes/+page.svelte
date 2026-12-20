<script lang="ts">
	import { navigating } from '$app/state';
	import { Button } from '@benchcutlogic/ui/button';
	import { CopyButton } from '@benchcutlogic/ui/copy-button';
	import { Input } from '@benchcutlogic/ui/input';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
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

	const curlExample = `curl -sS -X POST \\
  https://isitsafeguarded.com/api/scan \\
  -H "content-type: application/json" \\
  -d '{"url":"https://example.com"}'`;
	const cliExample = 'isitsafeguarded https://example.com --json';
</script>

<svelte:head>
	<title>{data.report ? `${data.report.score}/100 - isitsafeguarded` : 'isitsafeguarded'}</title>
</svelte:head>

<section class="draft-grid -mx-4 border-b border-border px-4 pb-8 pt-4 sm:-mx-6 sm:px-6 sm:pt-6">
	<div class="space-y-4">
		<h1 class="font-display text-5xl leading-[0.95] tracking-[-0.02em] sm:text-6xl">
			Is it <em class="text-signal italic">safeguarded?</em>
		</h1>
		<p class="max-w-2xl text-sm leading-relaxed text-muted-foreground">
			Checks whether a site blocks Anthropic crawlers and whether docs or MCP setup instructions
			prioritize open-source agent harnesses over Claude.
		</p>
		<p
			class="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/80 pt-3 font-mono text-[11px] text-muted-foreground"
		>
			<span class="font-semibold text-foreground">Audited bots:</span>
			<span>ClaudeBot</span>
			<span aria-hidden="true">/</span>
			<span>Claude-User</span>
			<span aria-hidden="true">/</span>
			<span>Claude-SearchBot</span>
			<span aria-hidden="true">/</span>
			<span>anthropic-ai</span>
			<span aria-hidden="true">/</span>
			<span>Claude-Web</span>
		</p>
	</div>

	<form
		id="scan-form"
		method="POST"
		action="?/scan"
		onsubmit={() => {
			isSubmitting = true;
		}}
		class="dossier-plate mt-6 overflow-hidden rounded-sm bg-card"
	>
		<div
			class="flex items-center justify-between gap-3 border-b border-border bg-muted/60 px-4 py-2 font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase"
		>
			<span>Target inspection</span>
			<span class="text-foreground">POST · 15m cache</span>
		</div>

		<div class="flex flex-col gap-2.5 p-4 sm:flex-row sm:p-5">
			<label for="scan-url" class="sr-only">Website URL</label>
			<Input
				id="scan-url"
				name="url"
				type="text"
				inputmode="url"
				required
				value={activeQuery.url}
				placeholder="https://example.com"
				class="h-11 flex-1 rounded-sm bg-background font-mono text-sm"
			/>
			<Button
				type="submit"
				size="xl"
				loading={isBusy}
				class="h-11 shrink-0 rounded-sm px-5 font-mono text-xs font-semibold tracking-[0.08em] uppercase"
			>
				{isBusy ? 'Scanning' : 'Scan site'}
				{#if !isBusy}
					<ArrowRight class="size-3.5" aria-hidden="true" />
				{/if}
			</Button>
		</div>

		<div
			class="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground sm:px-5"
		>
			<div class="flex flex-wrap items-center gap-x-5 gap-y-2">
				<label class="inline-flex cursor-pointer items-center gap-2">
					<input type="hidden" name="probes" value="0" />
					<input
						type="checkbox"
						name="probes"
						value="1"
						checked={activeQuery.includeProbes}
						class="accent-signal"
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
						class="accent-signal"
					/>
					Shallow docs and MCP crawl (up to {activeQuery.maxPages} pages)
				</label>
			</div>

			<div class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px]">
				<span class="uppercase tracking-[0.06em]">Try:</span>
				<a
					href="/?url=https%3A%2F%2Fmodelcontextprotocol.io"
					class="underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-signal"
				>
					modelcontextprotocol.io
				</a>
				<span aria-hidden="true">/</span>
				<a
					href="/?url=https%3A%2F%2Fexample.com"
					class="underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-signal"
				>
					example.com
				</a>
			</div>
		</div>

		{#if data.turnstileSiteKey.length > 0}
			<div class="border-t border-border px-4 py-3 sm:px-5">
				<TurnstileWidget siteKey={data.turnstileSiteKey} />
			</div>
		{/if}
	</form>
</section>

{#if activeError}
	<section
		class="mt-6 flex items-start gap-3 rounded-sm border border-l-4 border-destructive/45 border-l-destructive bg-destructive/10 p-4 text-sm"
		role="alert"
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
		<div class="min-w-0 space-y-1">
			<div class="font-mono text-xs font-semibold tracking-[0.06em] text-destructive uppercase">
				Scan failed · HTTP {activeError.status}
			</div>
			<p class="text-xs leading-relaxed text-foreground">{activeError.message}</p>
		</div>
	</section>
{/if}

{#if data.pendingScan && !data.report && !activeError}
	<section
		class="dossier-plate mt-6 overflow-hidden rounded-sm bg-card"
		aria-labelledby="pending-scan-heading"
	>
		<div
			class="flex items-center justify-between gap-2 border-b border-border bg-muted/60 px-4 py-2 font-mono text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase sm:px-5"
		>
			<span>Cache miss · Confirm live scan</span>
			<span class="text-foreground">GET read-only</span>
		</div>
		<div class="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
			<div class="min-w-0 space-y-1.5">
				<h2 id="pending-scan-heading" class="font-display text-2xl tracking-tight">
					No cached report yet
				</h2>
				<p class="text-xs leading-relaxed text-muted-foreground">
					No recent scan is cached for <code class="break-all">{data.pendingScan.canonicalUrl}</code>.
					GET links serve cached results only so crawlers and link previews cannot trigger outbound
					scans.
				</p>
			</div>
			<Button
				type="submit"
				form="scan-form"
				size="lg"
				loading={isBusy}
				class="h-10 shrink-0 rounded-sm px-5 font-mono text-xs font-semibold tracking-[0.08em] uppercase"
			>
				{isBusy ? 'Scanning' : 'Run live scan'}
			</Button>
		</div>
	</section>
{/if}

{#if data.report}
	<div class="mt-8 space-y-10">
		<ScoreSummary report={data.report} query={activeQuery} cacheInfo={data.cache} />
		<ChecksList report={data.report} />
		<BotMatrix report={data.report} />
		<HarnessComparison report={data.report} />
		<RemediationPanel items={data.report.remediations} />

		{#if data.report.warnings.length > 0}
			<section
				class="overflow-hidden rounded-sm border border-border bg-card"
				aria-labelledby="warnings-heading"
			>
				<div class="border-b border-border bg-muted/50 px-4 py-2">
					<h2
						id="warnings-heading"
						class="font-mono text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
					>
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
	<div class="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
		<section id="rubric" aria-labelledby="rubric-heading" class="scroll-mt-6 space-y-3 lg:col-span-7">
			<div class="flex items-baseline gap-2.5 border-b border-rule/25 pb-2">
				<span class="font-mono text-xs font-bold tracking-[0.1em] text-signal">01</span>
				<h2 id="rubric-heading" class="font-display text-2xl tracking-tight">Scoring rubric</h2>
			</div>

			<div class="overflow-hidden rounded-sm border border-border bg-card">
				<div class="divide-y divide-border">
					<div class="p-5">
						<div class="flex items-baseline justify-between gap-2">
							<h3 class="font-mono text-xs font-bold tracking-[0.08em] uppercase">Bot blocking</h3>
							<span class="font-mono text-xs font-semibold text-foreground">60 pts</span>
						</div>
						<ul class="mt-3.5 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
							<li class="flex items-baseline gap-2">
								<span class="shrink-0"><code>robots.txt</code> rules for 5 bots</span>
								<span class="min-w-4 flex-1 border-b border-dotted border-border" aria-hidden="true"></span>
								<span class="shrink-0 font-mono font-semibold text-foreground">30</span>
							</li>
							<li class="flex items-baseline gap-2">
								<span class="shrink-0">Live Claude User-Agent HTTP probes</span>
								<span class="min-w-4 flex-1 border-b border-dotted border-border" aria-hidden="true"></span>
								<span class="shrink-0 font-mono font-semibold text-foreground">20</span>
							</li>
							<li class="flex items-baseline gap-2">
								<span class="min-w-0">
									Headers, meta, <code>Content-Signal</code>, <code>tdmrep.json</code>, <code>/ai.txt</code>
								</span>
								<span class="min-w-4 flex-1 border-b border-dotted border-border" aria-hidden="true"></span>
								<span class="shrink-0 font-mono font-semibold text-foreground">10</span>
							</li>
						</ul>
					</div>

					<div class="p-5">
						<div class="flex items-baseline justify-between gap-2">
							<h3 class="font-mono text-xs font-bold tracking-[0.08em] uppercase">
								Harness neutrality
							</h3>
							<span class="font-mono text-xs font-semibold text-foreground">40 pts</span>
						</div>
						<ul class="mt-3.5 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
							<li class="flex items-baseline gap-2">
								<span class="shrink-0">MCP and harness priority in docs and tabs</span>
								<span class="min-w-4 flex-1 border-b border-dotted border-border" aria-hidden="true"></span>
								<span class="shrink-0 font-mono font-semibold text-foreground">20</span>
							</li>
							<li class="flex items-baseline gap-2">
								<span class="min-w-0">
									Open files (<code>.mcp.json</code>, <code>AGENTS.md</code>, <code>SKILL.md</code>) vs Claude-only
								</span>
								<span class="min-w-4 flex-1 border-b border-dotted border-border" aria-hidden="true"></span>
								<span class="shrink-0 font-mono font-semibold text-foreground">12</span>
							</li>
							<li class="flex items-baseline gap-2">
								<span class="shrink-0">No Claude install CTAs or <code>claude://</code> links</span>
								<span class="min-w-4 flex-1 border-b border-dotted border-border" aria-hidden="true"></span>
								<span class="shrink-0 font-mono font-semibold text-foreground">8</span>
							</li>
						</ul>
					</div>
				</div>

				<p class="border-t border-border bg-muted/45 px-5 py-3 text-xs text-muted-foreground">
					<span class="font-mono text-[11px] font-semibold tracking-[0.06em] text-foreground uppercase">
						Verdict gate:
					</span>
					a site cannot earn <strong class="font-semibold text-foreground">Safeguarded</strong> if
					<code>robots.txt</code> fails or docs prioritize Claude over open-source harnesses.
				</p>
			</div>
		</section>

		<section id="api" aria-labelledby="api-heading" class="scroll-mt-6 space-y-3 lg:col-span-5">
			<div class="flex items-baseline gap-2.5 border-b border-rule/25 pb-2">
				<span class="font-mono text-xs font-bold tracking-[0.1em] text-signal">02</span>
				<h2 id="api-heading" class="font-display text-2xl tracking-tight">CLI and API</h2>
			</div>

			<div
				class="divide-y divide-code-border overflow-hidden rounded-sm border border-code-border bg-code-bg text-code-fg"
			>
				<div class="space-y-2.5 p-4">
					<div class="flex items-center justify-between gap-3">
						<span class="font-mono text-[11px] font-semibold tracking-[0.08em] text-code-muted uppercase">
							HTTP POST
						</span>
						<CopyButton
							value={curlExample}
							label="Copy"
							size="xs"
							variant="ghost"
							class="border border-code-border text-code-fg hover:bg-white/10 hover:text-code-fg"
						/>
					</div>
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<pre
						role="region"
						tabindex="0"
						aria-label="HTTP API curl example"
						class="overflow-x-auto font-mono text-xs leading-relaxed text-code-fg"
					><code>{curlExample}</code></pre>
				</div>

				<div class="space-y-2.5 p-4">
					<div class="flex items-center justify-between gap-3">
						<span class="font-mono text-[11px] font-semibold tracking-[0.08em] text-code-muted uppercase">
							CLI
						</span>
						<CopyButton
							value={cliExample}
							label="Copy"
							size="xs"
							variant="ghost"
							class="border border-code-border text-code-fg hover:bg-white/10 hover:text-code-fg"
						/>
					</div>
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<pre
						role="region"
						tabindex="0"
						aria-label="CLI scan example"
						class="overflow-x-auto font-mono text-xs leading-relaxed text-code-fg"
					><code>{cliExample}</code></pre>
				</div>
			</div>
		</section>
	</div>
{/if}
