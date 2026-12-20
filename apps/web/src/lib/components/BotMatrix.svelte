<script lang="ts">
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

	function botStatusClass(status: string): string {
		if (status === 'explicitly-blocked' || status === 'blocked' || status === 'challenged') {
			return 'text-success';
		}
		if (status === 'wildcard-blocked' || status === 'partially-blocked') return 'text-warning';
		if (status === 'allowed') return 'text-destructive';
		return 'text-muted-foreground';
	}

	function toneTextClass(tone: 'success' | 'warning' | 'info' | 'muted'): string {
		if (tone === 'success') return 'text-success font-medium';
		if (tone === 'warning') return 'text-warning font-medium';
		if (tone === 'info') return 'text-info font-medium';
		return 'text-muted-foreground';
	}
</script>

<section aria-labelledby="bots-heading">
	<h2
		id="bots-heading"
		class="scroll-mt-6 border-b border-foreground pb-2 text-base font-semibold tracking-tight"
	>
		Bot enforcement
	</h2>

	<div class="overflow-x-auto">
		<table class="w-full border-b border-border text-left text-sm">
			<thead class="border-b border-border text-[11px] font-semibold text-muted-foreground">
				<tr>
					<th class="py-2.5 pr-4">Bot</th>
					<th class="hidden py-2.5 pr-4 sm:table-cell">Role</th>
					<th class="py-2.5 pr-4">robots.txt</th>
					<th class="py-2.5">Live probe</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border">
				{#each botRows as { bot, probe } (bot.token)}
					<tr>
						<td class="py-3 pr-4 align-top">
							<div class="font-mono text-xs font-semibold text-foreground">{bot.token}</div>
							<div class="mt-0.5 text-xs text-muted-foreground sm:hidden">{bot.role}</div>
						</td>
						<td class="hidden py-3 pr-4 align-top text-xs text-muted-foreground sm:table-cell">
							{bot.role}
						</td>
						<td class="py-3 pr-4 align-top">
							<div class={`font-mono text-xs font-semibold ${botStatusClass(bot.status)}`}>
								{bot.status}
							</div>
							<div class="mt-0.5 font-mono text-[11px] text-muted-foreground">
								{bot.matchedGroup ? `via ${bot.matchedGroup}` : 'no matching rule'}
							</div>
						</td>
						<td class="py-3 align-top">
							{#if probe}
								<div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
									<span class={`font-mono text-xs font-semibold ${botStatusClass(probe.status)}`}>
										{probe.status}
									</span>
									{#if probe.httpStatus !== null}
										<span class="font-mono text-[11px] text-muted-foreground">
											HTTP {probe.httpStatus}
										</span>
									{/if}
								</div>
								<div class="mt-0.5 hidden text-xs text-muted-foreground md:block">
									{probe.reason}
								</div>
							{:else}
								<span class="font-mono text-xs text-muted-foreground">not probed</span>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<dl class="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-border py-4 sm:grid-cols-3 lg:grid-cols-6">
		{#each policyCells as cell (cell.label)}
			<div>
				<dt class="font-mono text-[11px] text-muted-foreground">{cell.label}</dt>
				<dd class={`mt-0.5 text-xs ${toneTextClass(cell.tone)}`}>{cell.value}</dd>
			</div>
		{/each}
	</dl>
</section>
