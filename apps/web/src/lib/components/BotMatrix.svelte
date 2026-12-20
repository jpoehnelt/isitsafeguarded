<script lang="ts">
	import { Badge } from '@benchcutlogic/ui/badge';
	import type { BotProbeResult, ScanReport } from '@isitsafeguarded/core';

	let { report }: { report: ScanReport } = $props();

	const botRows = $derived.by(() => {
		const map = new Map<string, BotProbeResult>();
		for (const probe of report.probes) {
			map.set(probe.token, probe);
		}
		return report.robots.bots.map((bot) => ({
			bot,
			probe: map.get(bot.token)
		}));
	});

	const hasClaudeXRobots = $derived(
		report.headersMeta.claudeTargetedDirectives.some((entry) =>
			entry.toLowerCase().includes('x-robots-tag')
		)
	);

	const policyCells = $derived([
		{
			label: 'X-Robots-Tag',
			value: hasClaudeXRobots
				? 'Claude rule'
				: report.headersMeta.xRobotsTags.length > 0
					? 'Global opt-out'
					: 'None',
			tone: hasClaudeXRobots
				? 'success'
				: report.headersMeta.xRobotsTags.length > 0
					? 'warning'
					: 'muted'
		},
		{
			label: 'HTML meta',
			value: report.headersMeta.htmlMetaDirectives.length > 0 ? 'Set' : 'None',
			tone: report.headersMeta.htmlMetaDirectives.length > 0 ? 'success' : 'muted'
		},
		{
			label: 'Content-Signal',
			value: report.robots.contentSignals.length > 0 ? 'Opt-out' : 'None',
			tone: report.robots.contentSignals.length > 0 ? 'success' : 'muted'
		},
		{
			label: 'tdmrep.json',
			value: report.headersMeta.tdmReserved
				? 'Reserved'
				: report.headersMeta.tdmRepFound
					? 'Found'
					: 'None',
			tone: report.headersMeta.tdmReserved
				? 'success'
				: report.headersMeta.tdmRepFound
					? 'warning'
					: 'muted'
		},
		{
			label: '/ai.txt',
			value: report.headersMeta.aiTxtBlocksClaude
				? 'Blocks Claude'
				: report.headersMeta.aiTxtFound
					? 'Found'
					: 'None',
			tone: report.headersMeta.aiTxtBlocksClaude
				? 'success'
				: report.headersMeta.aiTxtFound
					? 'warning'
					: 'muted'
		},
		{
			label: '/llms.txt',
			value: report.headersMeta.llmsTxtFound ? 'Present' : 'None',
			tone: report.headersMeta.llmsTxtFound ? 'info' : 'muted'
		}
	] as const);

	function botBadgeVariant(status: string) {
		if (status === 'explicitly-blocked' || status === 'blocked' || status === 'challenged') {
			return 'success';
		}
		if (status === 'wildcard-blocked' || status === 'partially-blocked') return 'warning';
		if (status === 'allowed') return 'destructive';
		return 'outline';
	}

	function toneClass(tone: 'success' | 'warning' | 'info' | 'muted'): string {
		if (tone === 'success') return 'text-success font-medium';
		if (tone === 'warning') return 'text-warning font-medium';
		if (tone === 'info') return 'text-info font-medium';
		return 'text-muted-foreground';
	}
</script>

<section class="space-y-3" aria-labelledby="bots-heading">
	<h2 id="bots-heading" class="text-base font-semibold tracking-tight">Bot enforcement</h2>

	<div class="overflow-x-auto rounded-lg border border-border bg-card">
		<table class="w-full text-left text-sm">
			<thead class="border-b border-border bg-muted/50 text-xs font-medium text-muted-foreground">
				<tr>
					<th class="px-4 py-2.5">Bot</th>
					<th class="hidden px-4 py-2.5 sm:table-cell">Role</th>
					<th class="px-4 py-2.5">robots.txt</th>
					<th class="px-4 py-2.5">Live probe</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border">
				{#each botRows as { bot, probe } (bot.token)}
					<tr>
						<td class="px-4 py-3 align-top">
							<div class="font-mono text-xs font-medium text-foreground">{bot.token}</div>
							<div class="mt-0.5 text-xs text-muted-foreground sm:hidden">{bot.role}</div>
						</td>
						<td class="hidden px-4 py-3 align-top text-xs text-muted-foreground sm:table-cell">
							{bot.role}
						</td>
						<td class="px-4 py-3 align-top">
							<div class="flex flex-col items-start gap-1">
								<Badge variant={botBadgeVariant(bot.status)} size="sm">{bot.status}</Badge>
								<span class="font-mono text-[11px] text-muted-foreground">
									{bot.matchedGroup ? `via ${bot.matchedGroup}` : 'no matching rule'}
								</span>
							</div>
						</td>
						<td class="px-4 py-3 align-top">
							{#if probe}
								<div class="flex flex-col items-start gap-1">
									<div class="flex flex-wrap items-center gap-1.5">
										<Badge variant={botBadgeVariant(probe.status)} size="sm">{probe.status}</Badge>
										{#if probe.httpStatus !== null}
											<span class="font-mono text-[11px] text-muted-foreground">
												HTTP {probe.httpStatus}
											</span>
										{/if}
									</div>
									<span class="hidden text-xs text-muted-foreground md:block">{probe.reason}</span>
								</div>
							{:else}
								<span class="text-xs text-muted-foreground">Not probed</span>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<dl
		class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3 lg:grid-cols-6"
	>
		{#each policyCells as cell (cell.label)}
			<div class="bg-card px-3 py-2.5">
				<dt class="font-mono text-[11px] text-muted-foreground">{cell.label}</dt>
				<dd class={`mt-0.5 text-xs ${toneClass(cell.tone)}`}>{cell.value}</dd>
			</div>
		{/each}
	</dl>
</section>
