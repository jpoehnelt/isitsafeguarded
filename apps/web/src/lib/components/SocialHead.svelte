<script lang="ts">
	import {
		previewFindings,
		reportPath,
		scanDescription,
		socialImagePath
	} from '$lib/social-copy.js';
	import { page } from '$app/state';
	import type { ScanReport } from '@isitsafeguarded/core';
	let { report, id }: { report?: ScanReport | null; id?: string } = $props();

	const title = $derived(
		report
			? `${new URL(report.finalUrl).hostname} · ${report.score === 1000 ? '1,000 points' : report.score + '/100'} · Anthropic bots and Claude setup`
			: 'Does your site block Anthropic bots? Do your docs put Claude first?'
	);
	const findings = $derived(report ? previewFindings(report) : null);
	const description = $derived(
		report
			? `${report.score === 1000 ? 'Harness bonus. Base score ' + report.baseScore + '/100. ' : ''}${report.pillars.map((p) => p.label + ' ' + p.score + '/' + p.maxScore).join(' · ')}. Anthropic bots · ${findings?.bots}. Setup guides · ${findings?.docs}.`
			: scanDescription
	);
	const image = $derived(page.url.origin + socialImagePath(id));
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={page.url.origin + (id ? reportPath(id) : '/')} />
	<meta property="og:image" content={image} />
	<meta property="og:image:type" content="image/png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={id ? title + ' · ' + description : scanDescription} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />
	<meta name="twitter:image:alt" content={id ? title + ' · ' + description : scanDescription} />
</svelte:head>
