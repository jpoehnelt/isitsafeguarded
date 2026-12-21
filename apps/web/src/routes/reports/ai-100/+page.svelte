<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowDownRight from '@lucide/svelte/icons/arrow-down-right';
	import {
		ai100Companies as rows,
		ai100Description,
		ai100Summary as summary,
		ai100Title,
		categoryStats,
		filterCompanies,
		priorityStats,
		scanWindowLabel,
		scoreDistribution,
		statusClass,
		type SignalFilter
	} from '$lib/reports/ai-100.js';
	import CompanyTable from './CompanyTable.svelte';
	import Methodology from './Methodology.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const priorities = priorityStats(rows);
	const categories = categoryStats(rows)
		.map((row) => row.category)
		.sort();
	const bins = scoreDistribution(rows);
	const perfect = rows.filter((row) => row.score === 50);
	const noOrder = perfect.filter((row) => row.status === 'no-agent-docs').length;
	const maxCount = Math.max(...priorities.map((p) => p.count));
	const description = ai100Description(summary);
	const canonical = $derived(page.url.origin + '/reports/ai-100');
	const imageUrl = $derived(canonical + '/social.png');
	const highlights = [
		{
			signal: 'buttons',
			count: summary.ctaSites,
			label: 'sites with ' + summary.ctaButtons + ' Claude buttons or links'
		},
		{ signal: 'files', count: summary.claudeFileSites, label: 'sites with Claude files' },
		{ signal: 'bonus', count: summary.bonusSites, label: 'sites with a 1,000-point bonus' }
	] as const;
	let search = $state('');
	let category = $state('all');
	let signal = $state<SignalFilter>('all');
	let heading: HTMLHeadingElement;
	const visible = $derived(
		filterCompanies(rows, { search, category, signal, lowestScore: summary.lowestScore })
	);
	const filtered = $derived(search !== '' || category !== 'all' || signal !== 'all');

	async function show(next: SignalFilter) {
		search = '';
		category = 'all';
		signal = next;
		await tick();
		heading.focus({ preventScroll: true });
		heading.scrollIntoView({ block: 'start' });
	}
</script>

<svelte:head>
	<title>{ai100Title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={canonical} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={ai100Title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={canonical} />
	<meta property="og:image" content={imageUrl} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={description} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={ai100Title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={imageUrl} />
	<meta name="twitter:image:alt" content={description} />
</svelte:head>

<article>
	<header class="grid gap-6 pb-7 md:grid-cols-2 md:items-center md:gap-10 lg:gap-20">
		<div>
			<p class="font-mono text-xs uppercase tracking-wider text-muted-foreground">
				<strong class="text-foreground">AI 100</strong> · {scanWindowLabel(rows)} UTC
			</p>
			<h1
				class="mt-4 text-balance text-3xl leading-[1.06] font-semibold tracking-[-0.04em] lg:text-5xl"
			>
				Which AI sites put Claude first?
			</h1>
			<p class="mt-4 max-w-md leading-relaxed text-muted-foreground">
				<strong class="text-foreground"
					>{summary.claudeFirstOrOnly - summary.claudeOnly} of {summary.sites} sites</strong
				>
				listed Claude first. On {summary.claudeOnly} more, the scanner found Claude setup without an open
				alternative on the page it scored.
			</p>
			<button
				class="mt-4 inline-flex items-center gap-3 bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-80"
				onclick={() => show('claude')}
				>View the {summary.claudeFirstOrOnly} sites <ArrowDown size={16} /></button
			>
		</div>
		<section aria-label="Setup order">
			<div class="flex justify-between border-b border-foreground pb-2 text-sm font-semibold">
				<h2>Setup order</h2>
				<span class="pr-6">Sites</span>
			</div>
			{#each priorities as band (band.status)}
				<button
					class="group grid w-full grid-cols-[8.5rem_1fr_2ch_1rem] items-center gap-2 border-b border-border py-2.5 text-left text-sm hover:bg-muted"
					onclick={() => show(band.status)}
				>
					<span class="group-hover:underline">{band.label}</span>
					<span class="h-2 bg-secondary"
						><span
							class="block h-full bg-current {statusClass(band.status)}"
							style:width={(100 * band.count) / maxCount + '%'}
						></span></span
					>
					<span class="text-right font-mono font-semibold">{band.count}</span>
					<ArrowDownRight size={15} class="text-muted-foreground group-hover:text-foreground" />
				</button>
			{/each}
		</section>
	</header>

	<div class="grid grid-cols-2 gap-x-4 gap-y-4 border-t-2 border-foreground py-5 sm:grid-cols-4">
		<div>
			<div class="font-mono text-2xl font-semibold">
				{summary.meanLabel}<span class="text-base font-normal text-muted-foreground">/50</span>
			</div>
			<div class="text-sm text-muted-foreground">Mean · Median {summary.medianLabel}</div>
		</div>
		{#each highlights as item (item.signal)}
			<button class="group text-left self-start" onclick={() => show(item.signal)}>
				<span class="flex items-center gap-2 font-mono text-2xl font-semibold"
					>{item.count}<ArrowDownRight size={16} class="text-muted-foreground" /></span
				>
				<span
					class="text-sm text-muted-foreground group-hover:text-foreground group-hover:underline"
					>{item.label}</span
				>
			</button>
		{/each}
	</div>
	<p class="pb-4 text-sm leading-relaxed text-muted-foreground">
		Of the {perfect.length} sites that scored 50/50, {noOrder} had no detectable setup order. The rubric
		gives those sites full priority points.
	</p>
	<Methodology {bins} />
	<section aria-labelledby="companies" class="mt-8">
		<div class="mb-4 flex flex-wrap items-baseline gap-3">
			<h2
				id="companies"
				bind:this={heading}
				tabindex="-1"
				class="scroll-mt-5 text-2xl font-semibold tracking-tight outline-none"
			>
				Companies
			</h2>
			<span aria-live="polite" class="font-mono text-sm text-muted-foreground"
				>{visible.length} of {summary.sites}</span
			>
			{#if filtered}
				<button onclick={() => show('all')} class="ml-auto text-sm underline underline-offset-4"
					>Clear filters</button
				>
			{/if}
		</div>
		<div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr]">
			<input
				class="sm:col-span-2 lg:col-span-1"
				type="search"
				aria-label="Search companies, domains or tools"
				placeholder="Company, domain or tool"
				bind:value={search}
			/>
			<select aria-label="Category" bind:value={category}>
				<option value="all">All categories</option>
				{#each categories as name (name)}<option value={name}>{name}</option>{/each}
			</select>
			<select aria-label="Filter by finding" bind:value={signal}>
				<option value="all">All findings</option>
				<option value="claude">Claude first or only</option>
				{#each priorities as band (band.status)}<option value={band.status}>{band.label}</option
					>{/each}
				<option value="buttons">Claude buttons or links</option>
				<option value="files">Claude files</option>
				<option value="bonus">1,000-point bonus</option>
				<option value="lowest">Lowest score ({summary.lowestScore}/50)</option>
			</select>
		</div>
		<CompanyTable companies={visible} now={data.now} />
	</section>
</article>

<style>
	input,
	select {
		width: 100%;
		min-width: 0;
		background: var(--card);
		border: 1px solid var(--input);
		padding: 0.625rem;
		font-size: 1rem;
	}
	@media (min-width: 40rem) {
		input,
		select {
			font-size: 0.875rem;
		}
	}
	button {
		cursor: pointer;
	}
</style>
