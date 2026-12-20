<script lang="ts">
	import { page } from '$app/state';
</script>

<section class="space-y-4 border-t border-border pt-8">
	<h1 class="text-2xl font-semibold tracking-tight">HTTP {page.status}</h1>
	<p class="text-sm text-muted-foreground">
		{page.error?.message ?? 'The requested page could not be loaded.'}
	</p>
	<a href="/" class="inline-block text-sm font-medium text-primary hover:underline">
		Back to scanner
	</a>
</section>
