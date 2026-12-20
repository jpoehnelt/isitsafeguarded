<script lang="ts">
	import { page } from '$app/state';
	import type { ScanReport } from '@isitsafeguarded/core';
	let { report, id }: { report?: ScanReport | null; id?: string } = $props();

	const title = $derived(
		report
			? `${new URL(report.finalUrl).hostname} · ${report.score === 1000 ? '1,000 points' : report.score + '/100'} · isitsafeguarded`
			: 'Is it safeguarded?'
	);
	const description = $derived(
		report
			? `${report.score === 1000 ? 'Harness bonus. Base score ' + report.baseScore + '/100. ' : ''}Grade ${report.grade} · ${report.verdict}. ${report.summary}`
			: 'Check how a site handles Anthropic bots and whether its setup guides put Claude first.'
	);
	const image = $derived(page.url.origin + '/social.png' + (id ? '?id=' + id : ''));
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={page.url.origin + (id ? '/report/' + id : '/')} />
	<meta property="og:image" content={image} />
	<meta property="og:image:type" content="image/png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta
		property="og:image:alt"
		content={id ? title : 'Is it safeguarded? Anthropic bot and harness audit'}
	/>
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />
</svelte:head>
