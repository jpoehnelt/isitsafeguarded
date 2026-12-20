<script lang="ts">
	import { page } from '$app/state';
</script>

<section class="space-y-4 border-t-2 border-foreground pt-6">
	<h1 class="text-2xl font-semibold tracking-tight">HTTP {page.status}</h1>
	<p class="text-sm text-muted-foreground">
		{page.error?.message ?? 'The requested page could not be loaded.'}
	</p>
	<a
		href="/"
		class="inline-block font-mono text-xs font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground"
	>
		Back to scanner
	</a>
</section>
