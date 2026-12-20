<script lang="ts">
	import type { ScanGrade, ScanVerdict } from '@isitsafeguarded/core';

	let { verdict, grade }: { verdict: ScanVerdict; grade: ScanGrade } = $props();

	const colorClass = $derived(
		verdict === 'safeguarded'
			? 'text-success'
			: verdict === 'partial'
				? 'text-warning'
				: 'text-destructive'
	);

	const label = $derived(
		verdict === 'safeguarded' ? 'SAFE' : verdict === 'partial' ? 'PARTIAL' : 'EXPOSED'
	);
</script>

<svg
	viewBox="0 0 96 96"
	class={`size-16 shrink-0 -rotate-6 sm:size-20 ${colorClass}`}
	aria-hidden="true"
>
	<polygon
		points="29,4 67,4 92,29 92,67 67,92 29,92 4,67 4,29"
		fill="currentColor"
		fill-opacity="0.07"
		stroke="currentColor"
		stroke-width="2.5"
	/>
	<polygon
		points="32,10 64,10 86,32 86,64 64,86 32,86 10,64 10,32"
		fill="none"
		stroke="currentColor"
		stroke-width="1"
		stroke-opacity="0.7"
	/>

	{#if verdict === 'safeguarded'}
		<path
			d="M36 30 L44 38 L60 22"
			fill="none"
			stroke="currentColor"
			stroke-width="3"
			stroke-linecap="square"
		/>
	{:else if verdict === 'partial'}
		<path d="M48 21 V33" stroke="currentColor" stroke-width="3.2" stroke-linecap="square" />
		<rect x="46.2" y="36.5" width="3.6" height="3.6" fill="currentColor" />
	{:else}
		<path
			d="M40 22 L56 38 M56 22 L40 38"
			fill="none"
			stroke="currentColor"
			stroke-width="3"
			stroke-linecap="square"
		/>
	{/if}

	<rect x="11" y="45" width="74" height="17" fill="currentColor" />
	<text
		x="48"
		y="57.5"
		text-anchor="middle"
		font-family="JetBrains Mono, ui-monospace, monospace"
		font-size="11.5"
		font-weight="700"
		letter-spacing="0.08em"
		class="fill-card"
	>
		{label}
	</text>
	<text
		x="48"
		y="76"
		text-anchor="middle"
		font-family="JetBrains Mono, ui-monospace, monospace"
		font-size="9.5"
		font-weight="700"
		letter-spacing="0.12em"
		fill="currentColor"
	>
		GR·{grade}
	</text>
</svg>
