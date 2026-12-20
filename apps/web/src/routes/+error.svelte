<script lang="ts">
	import { page } from '$app/state';
</script>

<section class="dossier-plate space-y-4 rounded-sm bg-card p-6 sm:p-8">
	<div class="font-mono text-[11px] font-semibold tracking-[0.1em] text-destructive uppercase">
		Error response
	</div>
	<h1 class="font-display text-4xl tracking-tight">HTTP {page.status}</h1>
	<p class="text-sm text-muted-foreground">
		{page.error?.message ?? 'The requested page could not be loaded.'}
	</p>
	<a
		href="/"
		class="inline-block font-mono text-xs font-semibold tracking-[0.06em] text-signal uppercase hover:underline"
	>
		Back to scanner
	</a>
</section>
