<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { SkipLink } from '@benchcutlogic/ui/skip-link';
	import { ThemeToggle, mode } from '@benchcutlogic/ui/theme';

	let { children }: { children: Snippet } = $props();

	$effect(() => {
		const dark = mode.resolved === 'dark';
		document.documentElement.classList.toggle('dark', dark);
		document.documentElement.classList.toggle('light', !dark && mode.preference === 'light');
		document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
	});
</script>

<div class="flex min-h-screen flex-col bg-background text-foreground">
	<SkipLink href="#main-content" />

	<header class="mx-auto w-full max-w-6xl px-4 sm:px-6">
		<div class="flex h-14 items-center justify-between gap-4 border-b-2 border-foreground">
			<a
				href="/"
				class="truncate font-mono text-sm font-semibold tracking-tight text-foreground hover:underline hover:underline-offset-4"
			>
				isitsafeguarded.com
			</a>

			<nav aria-label="Primary" class="flex shrink-0 items-center gap-3 sm:gap-5">
				<a
					href="/#rubric"
					class="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline hover:underline-offset-4"
				>
					Rubric
				</a>
				<a
					href="/#api"
					class="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline hover:underline-offset-4"
				>
					API
				</a>
				<a
					href="/robots.txt"
					class="hidden text-xs font-medium text-muted-foreground hover:text-foreground hover:underline hover:underline-offset-4 sm:inline-flex"
				>
					robots.txt
				</a>
				<ThemeToggle variant="ghost" size="icon-sm" />
			</nav>
		</div>
	</header>

	<main id="main-content" class="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
		{@render children()}
	</main>

	<footer class="mx-auto w-full max-w-6xl px-4 sm:px-6">
		<div
			class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border py-5 text-xs text-muted-foreground"
		>
			<p>This site blocks Anthropic crawlers on its own routes.</p>
			<div class="flex items-center gap-4 font-mono">
				<a href="/robots.txt" class="hover:text-foreground hover:underline">robots.txt</a>
				<a href="/healthz" class="hover:text-foreground hover:underline">healthz</a>
			</div>
		</div>
	</footer>
</div>
