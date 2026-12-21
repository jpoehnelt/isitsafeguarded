import { describe, expect, it } from 'vitest';
import {
	ai100Companies,
	ai100Description,
	ai100Summary,
	categoryStats,
	companyAnchor,
	filterCompanies,
	hasClaudeFile,
	hostNote,
	methodologyNote,
	priorityStats,
	scoreDistribution,
	sortCompanies,
	summarizeAi100
} from './ai-100.js';

describe('AI 100 harness report', () => {
	it('keeps the verified 21 December 2026 harness scores', () => {
		expect(ai100Companies).toHaveLength(100);
		expect(new Set(ai100Companies.map((row) => row.domain)).size).toBe(100);
		expect(new Set(ai100Companies.map((row) => row.reportUrl)).size).toBe(100);
		expect(ai100Summary).toEqual({
			sites: 100,
			scoreSum: 3815,
			meanLabel: '38.2',
			medianLabel: '38',
			claudeFirstOrOnly: 47,
			ctaSites: 14,
			ctaButtons: 66,
			claudeFileSites: 24,
			bonusSites: 8,
			lowestScore: 15
		});
		expect(summarizeAi100(ai100Companies)).toEqual(ai100Summary);
		expect(methodologyNote(ai100Companies)).toBe(
			'Bot blocking and Anthropic are excluded from this report. Scanned 21 December 2026 UTC. Saved /report links expire after 30 days.'
		);
		expect(ai100Description(ai100Summary)).toContain('38.2/50');
		expect(ai100Companies.some((row) => /anthropic/i.test(`${row.company} ${row.domain}`))).toBe(
			false
		);
		for (const row of ai100Companies) {
			expect(row.priority + row.standards + row.ctaScore).toBe(row.score);
			expect(row.score).toBeGreaterThanOrEqual(0);
			expect(row.score).toBeLessThanOrEqual(50);
			expect(row.scannedAt.startsWith('2026-12-21')).toBe(true);
			expect(row.ctaCount > 0).toBe(row.ctaScore < 10);
			expect(hasClaudeFile(row)).toBe(row.claudeFiles.trim().length > 0);
		}
	});

	it('spot-checks OpenAI, Runway, and the score-15 sites', () => {
		expect(ai100Companies.find((row) => row.domain === 'openai.com')).toMatchObject({
			company: 'OpenAI',
			score: 50,
			priority: 25,
			standards: 15,
			ctaScore: 10,
			bonus: true,
			status: 'open-only',
			openHarnesses: 'Codex CLI',
			ctaCount: 0,
			reportUrl: 'https://isitsafeguarded.com/report/adfdd5fc-d95f-4427-b181-2f91afb2cbd3'
		});
		expect(ai100Companies.find((row) => row.domain === 'runwayml.com')).toMatchObject({
			company: 'Runway',
			score: 15,
			status: 'claude-only',
			ctaCount: 19,
			ctaLabels: 'Try it in Claude',
			reportUrl: 'https://isitsafeguarded.com/report/f8cf6ded-6cb6-4914-b02d-c0692d9a7d0a'
		});
		const lowest = ai100Companies
			.filter((row) => row.score === 15)
			.map((row) => row.company)
			.sort();
		expect(lowest).toEqual(['Descript', 'Replicate', 'Runway', 'Synthesia', 'Turbopuffer']);
		expect(
			ai100Companies
				.filter((row) => row.score === 15)
				.every(
					(row) =>
						row.status === 'claude-only' &&
						row.priority === 0 &&
						row.standards === 15 &&
						row.ctaScore === 0
				)
		).toBe(true);
		expect(
			ai100Companies
				.filter((row) => row.bonus)
				.map((row) => row.company)
				.sort()
		).toEqual([
			'Cerebras',
			'Continue',
			'CoreWeave',
			'Mistral AI',
			'Nebius',
			'OpenAI',
			'Sierra',
			'xAI'
		]);
		expect(
			ai100Companies
				.filter((row) => row.bonus)
				.every((row) => row.score === 50 && row.ctaCount === 0 && !hasClaudeFile(row))
		).toBe(true);
	});

	it('summarizes categories, scores, and priority without dropping a site', () => {
		const categories = categoryStats(ai100Companies);
		expect(categories.map((row) => row.category)).toEqual([
			'Enterprise & vertical',
			'Frontier labs',
			'Coding agents',
			'Inference & hosting',
			'Agent frameworks',
			'Observability & data',
			'Search & apps',
			'Voice, video & creative'
		]);
		expect(categories.reduce((total, row) => total + row.count, 0)).toBe(100);
		expect(categories.find((row) => row.category === 'Voice, video & creative')?.meanLabel).toBe(
			'30.8'
		);
		expect(categories.find((row) => row.category === 'Enterprise & vertical')?.meanLabel).toBe(
			'50'
		);
		const bins = scoreDistribution(ai100Companies);
		expect(bins.reduce((total, row) => total + row.count, 0)).toBe(100);
		expect(bins[0]).toEqual({ score: 50, count: 39 });
		expect(bins.at(-1)).toEqual({ score: 15, count: 5 });
		expect(priorityStats(ai100Companies)).toEqual([
			{ score: 25, count: 41, label: 'No Claude setup or no ordering found' },
			{ score: 20, count: 12, label: 'Another harness first' },
			{ score: 9, count: 38, label: 'Claude first' },
			{ score: 0, count: 9, label: 'Claude only' }
		]);
	});

	it('filters and sorts the company table', () => {
		const base = { search: '', category: 'all', signal: 'all' as const, lowestScore: 15 };
		expect(filterCompanies(ai100Companies, { ...base, search: 'HEYGEN' })).toMatchObject([
			{ company: 'HeyGen', ctaCount: 21 }
		]);
		expect(
			filterCompanies(ai100Companies, { ...base, search: 'x.ai' }).map((row) => row.company)
		).toEqual(['xAI']);
		expect(
			filterCompanies(ai100Companies, { ...base, search: 'index' }).map((row) => row.company)
		).toContain('LlamaIndex');
		expect(filterCompanies(ai100Companies, { ...base, category: 'Frontier labs' })).toHaveLength(
			13
		);
		expect(filterCompanies(ai100Companies, { ...base, signal: 'bonus' })).toHaveLength(8);
		expect(
			filterCompanies(ai100Companies, {
				...base,
				category: 'Frontier labs',
				signal: 'bonus'
			}).map((row) => row.company)
		).toEqual(['OpenAI', 'xAI', 'Mistral AI']);
		expect(filterCompanies(ai100Companies, { ...base, signal: 'buttons' })).toHaveLength(14);
		expect(filterCompanies(ai100Companies, { ...base, signal: 'files' })).toHaveLength(24);
		expect(filterCompanies(ai100Companies, { ...base, signal: 'lowest' })).toHaveLength(5);
		expect(sortCompanies(ai100Companies, 'score', 'asc')[0]?.company).toBe('Descript');
		expect(sortCompanies(ai100Companies, 'score', 'desc').at(-1)?.company).toBe('Turbopuffer');
		expect(companyAnchor('openai.com')).toBe('company-openai-com');
		expect(hostNote(ai100Companies.find((row) => row.domain === 'x.ai')!)).toBe('');
		expect(hostNote(ai100Companies.find((row) => row.domain === 'wandb.ai')!)).toBe(
			'docs on docs.coreweave.com'
		);
	});
});
