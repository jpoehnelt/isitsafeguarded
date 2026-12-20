<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="min-h-screen bg-background text-foreground">
	<main class="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
		{@render children()}
	</main>
</div>
