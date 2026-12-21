<script lang="ts">
	import { tick } from 'svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import {
		STATUS_LABEL,
		companyAnchor,
		hostNote,
		siteHost,
		savedScanLink,
		sortCompanies,
		statusClass,
		type Ai100Company,
		type SortKey,
		type SortDir
	} from '$lib/reports/ai-100.js';
	let { companies, now }: { companies: readonly Ai100Company[]; now: number } = $props();
	const columns = [
		{ key: 'company', label: 'Company', width: '19%' },
		{ key: 'category', label: 'Category', width: '16%' },
		{ key: 'status', label: 'Setup order', width: '12%' },
		{ key: 'score', label: 'Score', max: 50, width: '10%' },
		{ key: 'priority', label: 'Priority', max: 25, width: '11%' },
		{ key: 'standards', label: 'Standards', max: 15, width: '12%' },
		{ key: 'ctaScore', label: 'Actions', max: 10, width: '11%' }
	] as const;
	let sortKey = $state<SortKey>('score');
	let direction = $state<SortDir>('desc');
	let expanded = $state('');
	const visible = $derived(
		sortCompanies(companies, sortKey, direction).map((row) => ({
			row,
			scan: savedScanLink(row, now)
		}))
	);
	function sort(key: SortKey) {
		if (key === sortKey) direction = direction === 'asc' ? 'desc' : 'asc';
		else direction = key === 'company' || key === 'category' || key === 'status' ? 'asc' : 'desc';
		sortKey = key;
	}
	function list(values: string) {
		return values.replaceAll(';', ', ') || 'None detected';
	}

	async function toggleEvidence(domain: string, button: HTMLButtonElement) {
		expanded = expanded === domain ? '' : domain;
		if (!expanded) return;
		await tick();
		const group = button.closest('tbody');
		if (group) {
			group.scrollIntoView({
				block: group.offsetHeight > window.innerHeight ? 'start' : 'nearest'
			});
		}
	}
</script>

{#if !visible.length}
	<p class="py-10 text-center text-sm text-muted-foreground">
		No companies match these filters. Try a different name or clear the filters.
	</p>
{:else}
	<div class="mt-2 flex items-center gap-2 text-sm lg:hidden">
		<label for="sort">Sort by</label>
		<select
			class="min-w-0 flex-1 border border-input bg-card p-2 text-base"
			id="sort"
			value={sortKey}
			onchange={(e) => sort(e.currentTarget.value as SortKey)}
		>
			{#each columns as col (col.key)}<option value={col.key}>{col.label}</option>{/each}
		</select>
		<button
			class="flex items-center gap-1 border border-input bg-card p-2.5"
			onclick={() => sort(sortKey)}
			aria-label={direction === 'asc' ? 'Sort descending' : 'Sort ascending'}
		>
			{#if direction === 'asc'}<ArrowUp size={16} />Asc{:else}<ArrowDown size={16} />Desc{/if}
		</button>
	</div>
	<table class="mt-4 w-full border-t-2 border-foreground text-left text-sm lg:table-fixed">
		<caption class="sr-only"
			>Company scores out of 50. Select a company name to see the scanned evidence.</caption
		>
		<thead class="sticky top-0 z-10 bg-background text-xs text-muted-foreground max-lg:sr-only">
			<tr>
				{#each columns as col (col.key)}
					<th
						scope="col"
						style:width={col.width}
						aria-sort={sortKey === col.key
							? direction === 'asc'
								? 'ascending'
								: 'descending'
							: undefined}
					>
						<button
							class={[
								'flex w-full items-center gap-1 py-3 hover:text-foreground max-lg:hidden',
								'max' in col && 'justify-end',
								sortKey === col.key && 'text-foreground'
							]}
							onclick={() => sort(col.key)}
						>
							{col.label}{#if 'max' in col}<span class="font-normal">/{col.max}</span>{/if}
							{#if sortKey !== col.key}<ArrowUpDown
									size={12}
								/>{:else if direction === 'asc'}<ArrowUp size={13} />{:else}<ArrowDown
									size={13}
								/>{/if}
						</button>
						<span class="lg:hidden">{col.label}</span>
					</th>
				{/each}
				<th scope="col" class="text-right">Scan</th>
			</tr>
		</thead>
		{#each visible as { row, scan } (row.domain)}
			<tbody>
				<tr
					id={companyAnchor(row.domain)}
					class={[
						'company border-t border-border hover:bg-muted target:bg-secondary',
						expanded === row.domain && 'bg-muted'
					]}
				>
					<th scope="row" class="name">
						<button
							class="flex items-center gap-1.5 text-left max-lg:min-h-8 font-semibold hover:underline"
							aria-expanded={expanded === row.domain}
							onclick={(event) => toggleEvidence(row.domain, event.currentTarget)}
						>
							<ChevronDown
								size={15}
								class={expanded === row.domain ? 'rotate-180' : ''}
							/>{row.company}<span class="sr-only"> evidence</span>
						</button>
						<a
							href={row.url}
							target="_blank"
							rel="noopener noreferrer"
							class="ml-5 inline-flex max-lg:min-h-6 items-center gap-1 text-xs font-normal text-muted-foreground"
							>{siteHost(row.url).replace(/^www\./, '')}<ExternalLink size={11} /></a
						>
					</th>
					<td class="category text-xs text-muted-foreground">{row.category}</td>
					<td class="ordering text-xs font-medium {statusClass(row.status)}"
						>{STATUS_LABEL[row.status]}</td
					>
					<td class="score text-right font-mono text-base font-semibold"
						>{row.score}<span class="text-xs font-normal text-muted-foreground lg:hidden">/50</span>
						{#if row.bonus}<span class="block text-xs font-medium text-success">1,000 bonus</span
							>{/if}
					</td>
					{#each columns as col (col.key)}
						{#if 'max' in col && col.key !== 'score'}
							<td class="part text-right font-mono"
								><span class="mb-0.5 block font-sans text-xs text-muted-foreground lg:hidden"
									>{col.label}</span
								>{row[col.key]}<span class="text-xs text-muted-foreground lg:hidden"
									>/{col.max}</span
								></td
							>
						{/if}
					{/each}
					<td class="scan text-right text-xs"
						><a
							href={scan.href}
							class="max-lg:py-2"
							aria-label={scan.label + ' for ' + row.company}
							data-sveltekit-preload-data="off">{scan.label}</a
						></td
					>
				</tr>
				{#if expanded === row.domain}
					<tr class="bg-muted">
						<td colspan="8" class="p-4">
							<div
								class="grid grid-cols-1 gap-4 text-sm wrap-anywhere md:grid-cols-2 lg:grid-cols-3"
							>
								<div>
									<h3 class="mb-1 font-semibold">Priority source</h3>
									{#if siteHost(row.url).replace(/^www\./, '') !== row.domain}<p
											class="mb-1 text-xs text-muted-foreground"
										>
											Scanned from {row.domain}
										</p>{/if}
									{#if row.priorityPageUrl}
										<p>{row.priorityBasis}</p>
										<a
											class="font-mono text-xs"
											href={row.priorityPageUrl}
											target="_blank"
											rel="noopener noreferrer">{row.priorityPageUrl}</a
										>
									{:else}
										<p>No setup order detected. The rubric awards 25/25 for priority.</p>
									{/if}
									<p class="mt-2 text-xs text-muted-foreground">
										{row.pageCount}
										{row.pageCount === 1 ? 'page' : 'pages'} scanned{hostNote(row)
											? ' · ' + hostNote(row)
											: ''}
									</p>
								</div>
								<dl>
									<dt>Open harnesses</dt>
									<dd>{list(row.openHarnesses)}</dd>
									<dt>Other harnesses</dt>
									<dd>{list(row.otherHarnesses)}</dd>
									<dt>Claude buttons and links ({row.ctaCount})</dt>
									<dd>{list(row.ctaLabels)}</dd>
								</dl>
								<dl>
									<dt>Open standards</dt>
									<dd>{list(row.openStandards)}</dd>
									<dt>Claude files</dt>
									<dd>{list(row.claudeFiles)}</dd>
								</dl>
							</div>
						</td>
					</tr>
				{/if}
			</tbody>
		{/each}
	</table>
{/if}

<style>
	button {
		cursor: pointer;
	}
	a {
		text-decoration: underline;
		text-decoration-color: var(--input);
		text-underline-offset: 0.2rem;
	}
	a:hover {
		color: var(--foreground);
		text-decoration-color: currentColor;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin-bottom: 0.5rem;
		color: var(--muted-foreground);
	}
	.company {
		overflow-wrap: anywhere;
	}
	.name button {
		max-width: 100%;
	}
	.name a {
		max-width: calc(100% - 1.25rem);
	}
	@media (min-width: 64rem) {
		tbody,
		.company {
			scroll-margin-top: 3rem;
		}
		thead th:first-child,
		.name {
			padding-left: 1rem;
		}
		thead th:last-child,
		.scan {
			padding-right: 1rem;
		}
		.name,
		.category,
		.ordering {
			padding-right: 0.5rem;
		}
		.company > * {
			padding-block: 0.75rem;
		}
		.company > .part,
		.company > .score {
			padding-right: 1.1rem;
		}
	}
	@media (max-width: 63.999rem) {
		table,
		tbody,
		tr,
		th,
		td {
			display: block;
		}
		.company {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			grid-template-areas: 'name name score' 'category category score' 'ordering ordering scan' 'a b c';
			align-items: center;
			padding: 1rem 0.75rem;
		}
		.name {
			grid-area: name;
		}
		.category {
			grid-area: category;
			margin-left: 1.25rem;
		}
		.ordering {
			grid-area: ordering;
		}
		.scan {
			grid-area: scan;
			padding-block: 0.65rem;
		}
		.score {
			grid-area: score;
			align-self: start;
			font-size: 1.35rem;
		}
		.part {
			text-align: left;
			border-top: 1px dashed var(--border);
			padding-top: 0.55rem;
		}
		.part:nth-last-child(3) {
			text-align: center;
		}
		.part:nth-last-child(2) {
			text-align: right;
		}
	}
</style>
