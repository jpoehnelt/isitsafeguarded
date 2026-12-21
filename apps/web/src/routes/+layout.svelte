<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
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
		<div class="flex h-14 items-center justify-between gap-2 border-b-2 border-foreground">
			<a
				href="/"
				class="truncate font-mono text-sm max-[360px]:text-xs font-semibold tracking-tight text-foreground hover:underline hover:underline-offset-4"
			>
				isitsafeguarded.com
			</a>

			<nav aria-label="Primary" class="flex shrink-0 items-center gap-3 max-[360px]:gap-2 sm:gap-5">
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
					href="/reports/ai-100"
					aria-current={page.url.pathname === '/reports/ai-100' ? 'page' : undefined}
					class="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline hover:underline-offset-4 aria-[current=page]:text-foreground"
				>
					AI 100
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

	<main
		id="main-content"
		class="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-16 pt-5 sm:px-6 sm:pt-10"
	>
		{@render children()}
	</main>

	<footer class="mx-auto w-full max-w-6xl px-4 sm:px-6">
		<div
			class="flex flex-wrap items-center justify-end gap-4 border-t border-border py-5 font-mono text-xs text-muted-foreground"
		>
			<a href="/reports/ai-100" class="hover:text-foreground hover:underline">AI 100</a>
			<a href="/robots.txt" class="hover:text-foreground hover:underline">robots.txt</a>
			<a href="/healthz" class="hover:text-foreground hover:underline">healthz</a>
		</div>
	</footer>
</div>
