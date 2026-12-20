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

	<header class="border-b border-rule/30 bg-card">
		<div class="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
			<a
				href="/"
				class="inline-flex min-w-0 items-center gap-2.5 text-foreground hover:text-signal"
			>
				<svg
					viewBox="0 0 20 20"
					class="size-5 shrink-0 text-foreground"
					fill="none"
					aria-hidden="true"
				>
					<rect x="2.25" y="2.25" width="15.5" height="15.5" stroke="currentColor" stroke-width="1.5" />
					<path d="M10 0.75V4.25M10 15.75V19.25M0.75 10H4.25M15.75 10H19.25" stroke="currentColor" stroke-width="1.25" />
					<circle cx="10" cy="10" r="2.25" class="fill-signal" />
				</svg>
				<span class="truncate font-mono text-xs font-bold tracking-[0.12em] uppercase">
					ISITSAFEGUARDED<span class="hidden font-medium text-muted-foreground sm:inline">.COM</span>
				</span>
			</a>

			<nav aria-label="Primary" class="flex shrink-0 items-center gap-1 sm:gap-2">
				<a
					href="/#rubric"
					class="rounded-sm px-2 py-1 font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase hover:bg-muted hover:text-foreground"
				>
					Rubric
				</a>
				<a
					href="/#api"
					class="rounded-sm px-2 py-1 font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase hover:bg-muted hover:text-foreground"
				>
					API
				</a>
				<a
					href="/robots.txt"
					class="hidden rounded-sm px-2 py-1 font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase hover:bg-muted hover:text-foreground sm:inline-flex"
				>
					robots.txt
				</a>
				<span class="mx-1 hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true"></span>
				<ThemeToggle variant="ghost" size="icon-sm" />
			</nav>
		</div>
	</header>

	<main id="main-content" class="mx-auto w-full max-w-5xl flex-1 px-4 pb-12 pt-6 sm:px-6 sm:pb-16">
		{@render children()}
	</main>

	<footer class="border-t border-rule/25 bg-card/80">
		<div
			class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-5 font-mono text-[11px] tracking-[0.06em] text-muted-foreground uppercase sm:px-6"
		>
			<p>ISITSAFEGUARDED.COM · Anthropic crawlers blocked on all routes</p>
			<div class="flex items-center gap-4">
				<a href="/robots.txt" class="hover:text-foreground hover:underline">robots.txt</a>
				<a href="/healthz" class="hover:text-foreground hover:underline">healthz</a>
			</div>
		</div>
	</footer>
</div>
