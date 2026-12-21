<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import {
		ai100Companies,
		ai100Description,
		ai100Summary,
		ai100Title,
		categoryStats,
		companyAnchor,
		filterCompanies,
		hasClaudeFile,
		hostNote,
		methodologyNote,
		meterClass,
		priorityClass,
		priorityStats,
		scoreDistribution,
		siteHost,
		sortCompanies,
		STATUS_LABEL,
		statusClass,
		type SignalFilter,
		type SortDir,
		type SortKey
	} from '$lib/reports/ai-100.js';

	const summary = ai100Summary;
	const categories = categoryStats(ai100Companies);
	const scoreBins = scoreDistribution(ai100Companies);
	const priorities = priorityStats(ai100Companies);
	const scoreMax = Math.max(...scoreBins.map((bin) => bin.count));
	const priorityMax = Math.max(...priorities.map((band) => band.count));
	const categoryNames = categories
		.map((row) => row.category)
		.sort((a, b) => a.localeCompare(b, 'en'));
	const lowestSites = ai100Companies
		.filter((row) => row.score === summary.lowestScore)
		.sort((a, b) => b.ctaCount - a.ctaCount || a.company.localeCompare(b.company, 'en'));
	const bonusSites = ai100Companies
		.filter((row) => row.bonus)
		.sort((a, b) => a.company.localeCompare(b.company, 'en'));
	const buttonSites = ai100Companies
		.filter((row) => row.ctaCount > 0)
		.sort((a, b) => b.ctaCount - a.ctaCount || a.company.localeCompare(b.company, 'en'));
	const fileSites = ai100Companies
		.filter((row) => hasClaudeFile(row))
		.sort((a, b) => a.company.localeCompare(b.company, 'en'));
	const lowestSameParts = lowestSites.every(
		(row) => row.priority === 0 && row.standards === 15 && row.ctaScore === 0
	);
	const lowestAllClaudeOnly = lowestSites.every((row) => row.status === 'claude-only');

	const columns: Array<{
		key: SortKey | null;
		label: string;
		hint: string;
		align: 'left' | 'right';
	}> = [
		{ key: 'company', label: 'Company', hint: '', align: 'left' },
		{ key: 'category', label: 'Category', hint: '', align: 'left' },
		{ key: 'status', label: 'Status', hint: '', align: 'left' },
		{ key: 'score', label: 'Score', hint: '/50', align: 'right' },
		{ key: 'priority', label: 'Priority', hint: '/25', align: 'right' },
		{ key: 'standards', label: 'Standards', hint: '/15', align: 'right' },
		{ key: 'ctaScore', label: 'CTAs', hint: '/10', align: 'right' },
		{ key: null, label: 'Site', hint: '', align: 'left' },
		{ key: null, label: 'Report', hint: '', align: 'left' }
	];

	let search = $state('');
	let category = $state('all');
	let signal = $state<SignalFilter>('all');
	let sortKey = $state<SortKey>('score');
	let sortDir = $state<SortDir>('desc');

	const visible = $derived(
		sortCompanies(filterCompanies(ai100Companies, { search, category, signal, lowestScore: summary.lowestScore }), sortKey, sortDir)
	);
	const filtersActive = $derived(search.trim().length > 0 || category !== 'all' || signal !== 'all');
	const description = ai100Description(summary);
	const note = methodologyNote(ai100Companies);
	const canonical = $derived(`${page.url.origin}/reports/ai-100`);
	const linkClass =
		'underline decoration-border underline-offset-4 hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

	function toggleSort(key: SortKey) {
		if (sortKey === key) {
			sortDir = sortDir === 'asc' ? 'desc' : 'asc';
			return;
		}
		sortKey = key;
		sortDir = key === 'company' || key === 'category' || key === 'status' ? 'asc' : 'desc';
	}

	function resetFilters() {
		search = '';
		category = 'all';
		signal = 'all';
	}

	function prefersReducedMotion() {
		return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	async function showSignal(next: SignalFilter) {
		signal = next;
		await tick();
		document.getElementById('companies')?.scrollIntoView({
			behavior: prefersReducedMotion() ? 'auto' : 'smooth',
			block: 'start'
		});
	}

	async function focusCompany(domain: string) {
		search = '';
		category = 'all';
		signal = 'all';
		await tick();
		document.getElementById(companyAnchor(domain))?.scrollIntoView({
			behavior: prefersReducedMotion() ? 'auto' : 'smooth',
			block: 'center'
		});
	}

	function toggleSignal(next: SignalFilter) {
		signal = signal === next ? 'all' : next;
	}

	function standardsTitle(row: (typeof ai100Companies)[number]) {
		return [row.openStandards, row.claudeFiles].filter((part) => part.length > 0).join(' · ');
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
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={ai100Title} />
	<meta name="twitter:description" content={description} />
</svelte:head>

<article>
	<header class="max-w-3xl">
		<h1
			class="text-balance text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-4xl"
		>
			Harness neutrality across 100 AI company sites
		</h1>
		<p class="mt-3 text-sm leading-relaxed text-muted-foreground">
			How these websites order Claude against other agent harnesses. The score is priority out of
			25, open standards out of 15, and Claude install buttons out of 10. A site that names another
			harness and never mentions Claude also receives 1,000 points.
		</p>
		<p class="mt-2 text-xs leading-relaxed text-muted-foreground">{note}</p>
	</header>

	<section class="mt-8 border-t-2 border-foreground pt-6" aria-label="Summary">
		<dl class="flex flex-wrap items-end gap-x-12 gap-y-6">
			<div>
				<dd class="font-mono text-6xl font-bold leading-none tracking-tighter">
					{summary.meanLabel}
				</dd>
				<dt class="mt-2 text-sm text-muted-foreground">Mean, out of 50</dt>
			</div>
			<div>
				<dd class="font-mono text-4xl font-bold leading-none tracking-tighter">
					{summary.medianLabel}
				</dd>
				<dt class="mt-2 text-sm text-muted-foreground">Median</dt>
			</div>
			<div>
				<dd class="font-mono text-4xl font-bold leading-none tracking-tighter">{summary.sites}</dd>
				<dt class="mt-2 text-sm text-muted-foreground">Sites</dt>
			</div>
		</dl>

		<div class="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-border pt-6 lg:grid-cols-4">
			{#snippet signalMetric(value: string, label: string, key: SignalFilter)}
				<button
					type="button"
					class="rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
					aria-pressed={signal === key}
					onclick={() => toggleSignal(key)}
				>
					<span class="font-mono text-3xl font-bold leading-none tracking-tighter">{value}</span>
					<span
						class="mt-2 block text-xs leading-snug {signal === key
							? 'text-foreground underline decoration-foreground underline-offset-4'
							: 'text-muted-foreground'}"
					>
						{label}
					</span>
				</button>
			{/snippet}
			{@render signalMetric(
				String(summary.claudeFirstOrOnly),
				'Claude first or Claude only',
				'claude'
			)}
			{@render signalMetric(
				String(summary.ctaButtons),
				`Claude buttons on ${summary.ctaSites} sites`,
				'buttons'
			)}
			{@render signalMetric(
				String(summary.claudeFileSites),
				'Sites with Claude-specific files',
				'files'
			)}
			{@render signalMetric(
				String(summary.bonusSites),
				'Sites with the 1,000-point bonus',
				'bonus'
			)}
		</div>
	</section>

	<section class="mt-10 border-t-2 border-foreground pt-8">
		<div class="grid gap-10 lg:grid-cols-2">
			<div>
				<h2 class="text-base font-semibold tracking-tight">By category</h2>
				<ul class="mt-4 space-y-3" aria-label="Mean harness score by category">
					{#each categories as row (row.category)}
						<li>
							<div class="flex items-baseline justify-between gap-3 text-sm">
								<span class="font-medium">{row.category}</span>
								<span class="shrink-0 font-mono">
									<span class="font-semibold">{row.meanLabel}</span><span
										class="text-muted-foreground">/50 · {row.count}</span
									>
								</span>
							</div>
							<div class="mt-1.5 h-2.5 bg-secondary" aria-hidden="true">
								<div
									class="h-full {meterClass(row.mean / 50)}"
									style:width="{(row.mean / 50) * 100}%"
								></div>
							</div>
						</li>
					{/each}
				</ul>
			</div>

			<div>
				<h2 class="text-base font-semibold tracking-tight">Score distribution</h2>
				<ul class="mt-4 space-y-1.5" aria-label="Number of sites at each harness score">
					{#each scoreBins as bin (bin.score)}
						<li class="grid grid-cols-[2.25rem_minmax(0,1fr)_1.75rem] items-center gap-2">
							<span class="font-mono text-xs font-semibold">{bin.score}</span>
							<div class="h-2.5 bg-secondary" aria-hidden="true">
								<div
									class="h-full {meterClass(bin.score / 50)}"
									style:width="{(bin.count / scoreMax) * 100}%"
								></div>
							</div>
							<span class="text-right font-mono text-xs">{bin.count}</span>
						</li>
					{/each}
				</ul>
			</div>
		</div>

		<div class="mt-10">
			<h2 class="text-base font-semibold tracking-tight">Harness priority</h2>
			<ul class="mt-4 space-y-3" aria-label="Sites at each harness-priority score">
				{#each priorities as band (band.score)}
					<li>
						<div class="flex items-baseline justify-between gap-3 text-sm">
							<span>{band.label}</span>
							<span class="shrink-0 font-mono">
								<span class="font-semibold">{band.count}</span>
								<span class="text-muted-foreground">· {band.score}/25</span>
							</span>
						</div>
						<div class="mt-1.5 h-2.5 bg-secondary" aria-hidden="true">
							<div
								class="h-full {priorityClass(band.score)}"
								style:width="{priorityMax === 0 ? 0 : (band.count / priorityMax) * 100}%"
							></div>
						</div>
					</li>
				{/each}
			</ul>
		</div>
	</section>

	<section class="mt-10 grid gap-10 border-t-2 border-foreground pt-8 lg:grid-cols-3">
		<div>
			<h2 class="text-base font-semibold tracking-tight">Lowest scores</h2>
			<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
				{lowestSites.length} sites score {summary.lowestScore}/50{#if lowestAllClaudeOnly}, all Claude only{/if}.
				{#if lowestSameParts}
					Each has priority 0, open standards 15, and a Claude-button score of 0.
				{/if}
			</p>
			<ul class="mt-3 space-y-2 text-sm">
				{#each lowestSites as row (row.domain)}
					<li class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
						<button type="button" class={linkClass} onclick={() => focusCompany(row.domain)}>
							{row.company}
						</button>
						<span class="font-mono text-xs text-muted-foreground">
							{row.ctaCount}
							{row.ctaCount === 1 ? 'button' : 'buttons'}
						</span>
						<a href={row.reportUrl} class="{linkClass} font-mono text-xs">Report</a>
					</li>
				{/each}
			</ul>
		</div>

		<div>
			<h2 class="text-base font-semibold tracking-tight">1,000-point bonus</h2>
			<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
				{summary.bonusSites} sites earned 1,000 points for another harness and no mention of Claude.
				A named open harness is shown when the scan recorded one.
			</p>
			<ul class="mt-3 space-y-2 text-sm">
				{#each bonusSites as row (row.domain)}
					<li class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
						<button type="button" class={linkClass} onclick={() => focusCompany(row.domain)}>
							{row.company}
						</button>
						{#if row.openHarnesses}
							<span class="text-xs text-muted-foreground">{row.openHarnesses}</span>
						{/if}
						<a href={row.reportUrl} class="{linkClass} font-mono text-xs">Report</a>
					</li>
				{/each}
			</ul>
		</div>

		<div>
			<h2 class="text-base font-semibold tracking-tight">Claude buttons and files</h2>
			<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
				{summary.ctaSites} sites publish {summary.ctaButtons} Claude buttons.
				{summary.claudeFileSites} sites document a Claude-specific file (<code>.claude/</code>,
				<code>CLAUDE.md</code>, <code>.claude.json</code>, or <code>claude_desktop_config.json</code>).
			</p>
			<h3 class="mt-4 text-sm font-semibold">Buttons</h3>
			<ul class="mt-2 space-y-1.5 text-sm">
				{#each buttonSites as row (row.domain)}
					<li class="flex flex-wrap items-baseline gap-x-2">
						<button type="button" class={linkClass} onclick={() => focusCompany(row.domain)}>
							{row.company}
						</button>
						<span class="font-mono text-xs text-muted-foreground" title={row.ctaLabels}>
							{row.ctaCount}
						</span>
					</li>
				{/each}
			</ul>
			<div class="mt-4 flex flex-wrap items-baseline justify-between gap-2">
				<h3 class="text-sm font-semibold">Files</h3>
				<button
					type="button"
					class="{linkClass} font-mono text-xs"
					onclick={() => showSignal('files')}
				>
					Show in the table
				</button>
			</div>
			<ul class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
				{#each fileSites as row (row.domain)}
					<li>
						<button
							type="button"
							class={linkClass}
							title={row.claudeFiles}
							onclick={() => focusCompany(row.domain)}
						>
							{row.company}
						</button>
					</li>
				{/each}
			</ul>
		</div>
	</section>

	<section id="companies" class="mt-10 scroll-mt-6 border-t-2 border-foreground pt-8">
		<div class="flex flex-wrap items-end justify-between gap-3">
			<h2 id="companies-heading" class="text-base font-semibold tracking-tight">Companies</h2>
			<p class="font-mono text-xs text-muted-foreground" aria-live="polite">
				Showing {visible.length} of {summary.sites}
			</p>
		</div>

		<div class="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
			<label class="block text-xs font-medium">
				Search
				<input
					id="company-search"
					type="search"
					bind:value={search}
					placeholder="Company, domain, or harness"
					spellcheck="false"
					autocapitalize="off"
					autocomplete="off"
					class="mt-1 h-10 w-full rounded-sm border border-border bg-card px-3 text-sm font-normal outline-none focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring/30"
				/>
			</label>
			<label class="block text-xs font-medium">
				Category
				<select
					bind:value={category}
					class="mt-1 h-10 w-full rounded-sm border border-border bg-card px-3 text-sm font-normal outline-none focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring/30"
				>
					<option value="all">All categories</option>
					{#each categoryNames as name (name)}
						<option value={name}>{name}</option>
					{/each}
				</select>
			</label>
			<label class="block text-xs font-medium">
				Signal
				<select
					bind:value={signal}
					class="mt-1 h-10 w-full rounded-sm border border-border bg-card px-3 text-sm font-normal outline-none focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring/30"
				>
					<option value="all">All signals</option>
					<option value="claude">Claude first or only ({summary.claudeFirstOrOnly})</option>
					<option value="buttons">Claude buttons ({summary.ctaSites})</option>
					<option value="files">Claude-specific files ({summary.claudeFileSites})</option>
					<option value="bonus">1,000-point bonus ({summary.bonusSites})</option>
					<option value="lowest">Score of {summary.lowestScore} ({lowestSites.length})</option>
				</select>
			</label>
		</div>
		{#if filtersActive}
			<button
				type="button"
				class="{linkClass} mt-3 font-mono text-xs"
				onclick={resetFilters}
			>
				Clear filters
			</button>
		{/if}

		<div class="mt-4 min-w-0 max-w-full overflow-x-auto">
			<table class="w-full min-w-[56rem] border-y border-border text-left text-xs" aria-labelledby="companies-heading">
				<thead class="border-b border-foreground text-[11px] font-semibold text-foreground">
					<tr>
						{#each columns as column (column.label)}
							<th
								scope="col"
								aria-sort={column.key
									? sortKey === column.key
										? sortDir === 'asc'
											? 'ascending'
											: 'descending'
										: 'none'
									: undefined}
								class="py-2 pr-4 {column.align === 'right' ? 'text-right' : 'text-left'}"
							>
								{#if column.key}
									<button
										type="button"
										class="inline-flex cursor-pointer items-baseline gap-1 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring {column.align === 'right' ? 'w-full justify-end' : ''}"
										onclick={() => column.key && toggleSort(column.key)}
									>
										<span>{column.label}</span>
										{#if column.hint}
											<span class="font-normal text-muted-foreground">{column.hint}</span>
										{/if}
										{#if sortKey === column.key}
											<span aria-hidden="true">{sortDir === 'asc' ? '↑' : '↓'}</span>
										{/if}
									</button>
								{:else}
									{column.label}
								{/if}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody class="divide-y divide-border">
					{#if visible.length === 0}
						<tr>
							<td colspan={columns.length} class="py-6 text-sm text-muted-foreground">
								No companies match.
							</td>
						</tr>
					{/if}
					{#each visible as row (row.domain)}
						<tr id={companyAnchor(row.domain)} class="scroll-mt-6">
							<td class="py-2.5 pr-4 align-top">
								<div class="font-medium text-foreground">{row.company}</div>
								<div class="font-mono text-[11px] text-muted-foreground">{row.domain}</div>
								{#if row.openHarnesses}
									<div
										class="mt-0.5 max-w-40 truncate text-[11px] text-muted-foreground"
										title={row.openHarnesses}
									>
										{row.openHarnesses}
									</div>
								{/if}
							</td>
							<td class="py-2.5 pr-4 align-top text-muted-foreground">{row.category}</td>
							<td
								class="py-2.5 pr-4 align-top font-medium whitespace-nowrap {statusClass(row.status)}"
								title={row.priorityBasis || undefined}
							>
								{STATUS_LABEL[row.status]}
							</td>
							<td class="py-2.5 pr-4 text-right align-top font-mono">
								<span class="font-semibold text-foreground">{row.score}</span>
								{#if row.bonus}
									<span class="mt-0.5 block text-[10px] leading-tight text-success">1,000 bonus</span>
								{/if}
							</td>
							<td class="py-2.5 pr-4 text-right align-top font-mono font-semibold">{row.priority}</td>
							<td
								class="py-2.5 pr-4 text-right align-top font-mono font-semibold"
								title={standardsTitle(row) || undefined}
							>
								{row.standards}
							</td>
							<td
								class="py-2.5 pr-4 text-right align-top font-mono"
								title={row.ctaLabels || undefined}
							>
								<span class="font-semibold">{row.ctaScore}</span>
								{#if row.ctaCount > 0}
									<span class="mt-0.5 block text-[10px] leading-tight text-muted-foreground">
										{row.ctaCount}
										{row.ctaCount === 1 ? 'button' : 'buttons'}
									</span>
								{/if}
							</td>
							<td class="py-2.5 pr-4 align-top">
								<a
									href={row.url}
									target="_blank"
									rel="noopener noreferrer"
									aria-label="{siteHost(row.url)} (opens in a new tab)"
									class="{linkClass} inline-flex max-w-44 items-center gap-1 font-mono"
								>
									<span class="truncate">{siteHost(row.url)}</span>
									<ExternalLink class="size-3 shrink-0" aria-hidden="true" />
								</a>
								{#if hostNote(row)}
									<div class="mt-0.5 max-w-44 text-[11px] text-muted-foreground">{hostNote(row)}</div>
								{/if}
							</td>
							<td class="py-2.5 align-top">
								<a
									href={row.reportUrl}
									aria-label="Report for {row.company}"
									class="{linkClass} font-mono whitespace-nowrap"
								>
									Report
								</a>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
</article>

<style>
	tr:target td {
		background-color: var(--muted);
	}
</style>
