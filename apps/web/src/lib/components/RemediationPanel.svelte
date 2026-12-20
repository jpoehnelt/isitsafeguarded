<script lang="ts">
	import { Badge } from '@benchcutlogic/ui/badge';
	import { CopyButton } from '@benchcutlogic/ui/copy-button';
	import type { RemediationItem } from '@isitsafeguarded/core';

	let { items }: { items: ReadonlyArray<RemediationItem> } = $props();
</script>

{#if items.length > 0}
	<section class="mt-10 border-t border-border pt-8" aria-labelledby="remediations-heading">
		<h2 id="remediations-heading" class="text-base font-semibold tracking-tight">Fixes</h2>
		<div class="mt-4 space-y-5">
			{#each items as item (item.id)}
				<div class="border border-border bg-card">
					<div class="flex flex-wrap items-start justify-between gap-2 border-b border-border px-4 py-3">
						<div class="min-w-0 space-y-1">
							<div class="flex flex-wrap items-center gap-2">
								<h3 class="text-sm font-medium">{item.title}</h3>
								<Badge
									variant={item.priority === 'high' ? 'destructive' : 'warning'}
									size="sm"
								>
									{item.priority}
								</Badge>
							</div>
							<p class="text-xs text-muted-foreground">{item.summary}</p>
						</div>
						<CopyButton value={item.snippet} label="Copy snippet" size="sm" variant="outline" />
					</div>
					<pre class="overflow-x-auto bg-muted/40 p-4 font-mono text-xs leading-relaxed"><code>{item.snippet}</code></pre>
				</div>
			{/each}
		</div>
	</section>
{/if}
