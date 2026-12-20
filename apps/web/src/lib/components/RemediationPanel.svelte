<script lang="ts">
	import { Badge } from '@benchcutlogic/ui/badge';
	import { CopyButton } from '@benchcutlogic/ui/copy-button';
	import { Tabs, TabsContent, TabsList, TabsTrigger } from '@benchcutlogic/ui/tabs';
	import type { RemediationItem } from '@isitsafeguarded/core';

	let { items }: { items: ReadonlyArray<RemediationItem> } = $props();

	const TAB_LABELS: Record<string, string> = {
		'remediate-robots-txt': 'robots.txt',
		'remediate-waf': 'Edge / WAF',
		'remediate-headers': 'Headers & meta',
		'remediate-harness-neutrality': 'Open harnesses'
	};

	const tabKey = $derived(items.map((item) => item.id).join('|'));

	function tabLabel(item: RemediationItem): string {
		return TAB_LABELS[item.id] ?? item.title;
	}
</script>

{#if items.length > 0}
	<section class="space-y-3" aria-labelledby="remediations-heading">
		<h2 id="remediations-heading" class="text-base font-semibold tracking-tight">Fixes</h2>

		<div class="overflow-hidden rounded-lg border border-border bg-card">
			{#key tabKey}
				<Tabs value={items[0]?.id ?? ''} class="gap-0">
					<div class="overflow-x-auto overflow-y-hidden border-b border-border bg-muted/40 px-3">
						<TabsList variant="line" class="h-10 gap-2 p-0">
							{#each items as item (item.id)}
								<TabsTrigger value={item.id} class="rounded-none px-2.5 text-xs after:bottom-0">
									{tabLabel(item)}
								</TabsTrigger>
							{/each}
						</TabsList>
					</div>

					{#each items as item (item.id)}
						<TabsContent value={item.id} class="mt-0">
							<div
								class="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5"
							>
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
									<p class="text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
								</div>
								<CopyButton
									value={item.snippet}
									label="Copy snippet"
									size="sm"
									variant="secondary"
								/>
							</div>

							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<pre
								role="region"
								tabindex="0"
								aria-label={item.title}
								class="overflow-x-auto bg-code-bg p-4 font-mono text-xs leading-relaxed text-code-fg sm:p-5"
							><code>{item.snippet}</code></pre>
						</TabsContent>
					{/each}
				</Tabs>
			{/key}
		</div>
	</section>
{/if}
