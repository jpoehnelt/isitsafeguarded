<script lang="ts">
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
	<section aria-labelledby="remediations-heading">
		<h2
			id="remediations-heading"
			class="scroll-mt-6 border-b border-foreground pb-2 text-base font-semibold tracking-tight"
		>
			Fixes
		</h2>

		{#key tabKey}
			<Tabs value={items[0]?.id ?? ''} class="mt-2 gap-0">
				<div class="border-b border-border">
					<TabsList
						variant="line"
						class="h-10 gap-3 p-0 max-sm:grid max-sm:h-auto! max-sm:w-full max-sm:grid-cols-2 max-sm:gap-1"
					>
						{#each items as item (item.id)}
							<TabsTrigger
								value={item.id}
								class="rounded-none px-1 font-mono text-xs after:bottom-0 after:bg-foreground max-sm:min-h-10 max-sm:whitespace-normal"
							>
								{tabLabel(item)}
							</TabsTrigger>
						{/each}
					</TabsList>
				</div>

				{#each items as item (item.id)}
					<TabsContent value={item.id} class="mt-0">
						<div class="flex flex-wrap items-start justify-between gap-3 py-4">
							<div class="min-w-0 space-y-1">
								<div class="flex flex-wrap items-baseline gap-2.5">
									<h3 class="text-sm font-medium text-foreground">{item.title}</h3>
									<span
										class={`font-mono text-[11px] font-semibold uppercase ${item.priority === 'high' ? 'text-destructive' : 'text-warning'}`}
									>
										{item.priority}
									</span>
								</div>
								<p class="text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
							</div>
							<CopyButton
								value={item.snippet}
								label="Copy snippet"
								size="sm"
								variant="secondary"
								class="font-mono text-xs font-medium"
							/>
						</div>

						<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
						<pre
							role="region"
							tabindex="0"
							aria-label={item.title}
							class="overflow-x-auto border border-code-border bg-code-bg p-4 font-mono text-xs leading-relaxed text-code-fg whitespace-pre-wrap wrap-anywhere"
						><code>{item.snippet}</code></pre>
					</TabsContent>
				{/each}
			</Tabs>
		{/key}
	</section>
{/if}
