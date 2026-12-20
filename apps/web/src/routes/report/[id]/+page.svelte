<script lang="ts">
	import { page } from '$app/state';
	import { reportPath } from '$lib/social-copy.js';
	import ScanResult from '$lib/components/ScanResult.svelte';
	import SocialHead from '$lib/components/SocialHead.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<SocialHead report={data.report} id={data.id} />
<svelte:head><meta name="robots" content="noindex" /></svelte:head>

<div class="flex flex-wrap items-baseline justify-between gap-2">
	<h1 class="text-2xl font-semibold tracking-tight">Shared scan</h1>
	<a
		class="text-sm underline underline-offset-4"
		href={'/?url=' + encodeURIComponent(data.report.inputUrl)}>Scan again</a
	>
</div>
<p class="mt-2 text-sm text-muted-foreground">
	Scanned {data.report.scannedAt.slice(0, 16).replace('T', ' ')} UTC · Link expires {data.expiresAt.slice(
		0,
		10
	)}
</p>
<ScanResult report={data.report} shareUrl={page.url.origin + reportPath(data.id)} />
