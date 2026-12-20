<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { SkipLink } from '@benchcutlogic/ui/skip-link';
	import { ThemeToggle, mode } from '@benchcutlogic/ui/theme';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';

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

	<header class="border-b border-border bg-card">
		<div class="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
			<a
				href="/"
				class="inline-flex min-w-0 items-center gap-2 font-mono text-sm font-semibold tracking-tight text-foreground hover:text-primary"
			>
				<ShieldCheck class="size-4 shrink-0 text-primary" aria-hidden="true" />
				<span class="truncate">isitsafeguarded.com</span>
			</a>

			<nav aria-label="Primary" class="flex shrink-0 items-center gap-1 sm:gap-2">
				<a
					href="/#rubric"
					class="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
				>
					Rubric
				</a>
				<a
					href="/#api"
					class="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
				>
					API
				</a>
				<a
					href="/robots.txt"
					class="hidden rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground sm:inline-flex"
				>
					robots.txt
				</a>
				<ThemeToggle variant="ghost" size="icon-sm" />
			</nav>
		</div>
	</header>

	<main id="main-content" class="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
		{@render children()}
	</main>

	<footer class="border-t border-border bg-card/60">
		<div
			class="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-5 text-xs text-muted-foreground sm:px-6"
		>
			<p>isitsafeguarded.com blocks Anthropic crawlers on its own routes.</p>
			<div class="flex items-center gap-4">
				<a href="/robots.txt" class="hover:text-foreground hover:underline">robots.txt</a>
				<a href="/healthz" class="hover:text-foreground hover:underline">healthz</a>
			</div>
		</div>
	</footer>
</div>
