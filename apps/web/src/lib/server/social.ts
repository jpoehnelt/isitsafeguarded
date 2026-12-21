import type { Ai100Summary } from '../reports/ai-100.js';
import { previewFindings } from '../social-copy.js';
import { decode, encode } from 'fast-png';
import type { ScanReport } from '@isitsafeguarded/core';

declare const __SOCIAL_ICON__: string;
declare const __SOCIAL_FONT__: string;
const width = 1200;
const height = 630;
const palette = Array.from({ length: 256 }, (_, i) => [i, i, i]);
palette[0] = [9, 9, 11];
palette[1] = [52, 211, 153];
palette[2] = [251, 191, 36];
palette[3] = [248, 113, 113];
palette[4] = [39, 39, 44];

let font: ReturnType<typeof decode> | undefined;
export function socialImage(report?: ScanReport | Ai100Summary) {
	const atlas = (font ??= decode(Uint8Array.from(atob(__SOCIAL_FONT__), (c) => c.charCodeAt(0))));
	const data = new Uint8Array(width * height);
	function rectangle(x: number, y: number, w: number, h: number, color: number) {
		for (let row = y; row < y + h; row++) data.fill(color, row * width + x, row * width + x + w);
	}
	function text(label: string, x: number, y: number, size: number, ink = 245) {
		const advance = Math.round(size * 0.6);
		const rows = Math.round(size * 1.1);
		for (const char of label) {
			const glyph = (char.charCodeAt(0) - 32) * 60;
			for (let row = 0; row < rows; row++) {
				const sourceY = (row * 110) / rows;
				const offset = Math.floor(sourceY) * atlas.width + glyph;
				const dy = sourceY % 1;
				for (let col = 0; col < advance; col++) {
					const sourceX = (col * 60) / advance;
					const dx = sourceX % 1;
					const pos = (offset + Math.floor(sourceX)) * 4 + 3;
					const next = pos + atlas.width * 4;
					const alpha =
						((atlas.data[pos] ?? 0) * (1 - dx) + (atlas.data[pos + 4] ?? 0) * dx) * (1 - dy) +
						((atlas.data[next] ?? 0) * (1 - dx) + (atlas.data[next + 4] ?? 0) * dx) * dy;
					if (alpha > 8)
						data[(y + row) * width + x + col] = Math.max(9, Math.round((ink * alpha) / 255));
				}
			}
			x += advance;
		}
	}
	rectangle(0, 0, width, 14, 1);
	const icon = decode(Uint8Array.from(atob(__SOCIAL_ICON__), (c) => c.charCodeAt(0)));
	for (let i = 0; i < icon.width * icon.height; i++) {
		if (Number(icon.data[i * 4 + 1]) > 100)
			data[(36 + Math.floor(i / icon.width)) * width + 64 + (i % icon.width)] = 1;
	}
	text('isitsafeguarded.com', 108, 35, 32);
	const isSurvey = report && 'sites' in report;
	if (isSurvey) text('AI 100', 1022, 35, 32, 190);
	else text('WEBSITE SCAN', 894, 35, 32, 190);
	rectangle(64, 88, 1072, 2, 4);
	// X overlays the title at the bottom. Keep the last 135px free of content.
	if (isSurvey) {
		text('Which AI sites put Claude first?', 64, 116, 53);
		text(String(report.claudeFirstOrOnly), 58, 175, 156);
		text('of ' + report.sites + ' sites', 275, 237, 64, 200);
		rectangle(64, 360, 1072, 2, 4);
		text(
			String(report.claudeFirstOrOnly - report.claudeOnly) + ' listed Claude first.',
			64,
			387,
			46
		);
		text(String(report.claudeOnly) + ' showed no open alternative to Claude.', 64, 442, 44);
	} else if (report) {
		const host = new URL(report.finalUrl).hostname;
		text(
			host.length > 49 ? host.slice(0, 22) + '...' + host.slice(-24) : host,
			64,
			98,
			host.length > 33 ? 36 : 52
		);
		const bonus = report.score === 1000;
		text(bonus ? '1,000' : String(report.score), 58, 158, bonus ? 136 : 148);
		if (!bonus) text('/100', 72 + String(report.score).length * 89, 226, 55, 165);
		else text('Bonus for naming other tools without mentioning Claude', 64, 309, 28, 200);
		for (const [index, pillar] of report.pillars.entries()) {
			const y = 157 + index * 76;
			const points = pillar.score + '/' + pillar.maxScore;
			text(pillar.label, 615, y, 31);
			text(points, 1136 - points.length * 19, y, 31);
			const ratio = pillar.maxScore > 0 ? pillar.score / pillar.maxScore : 0;
			const color = ratio >= 0.8 ? 1 : ratio >= 0.45 ? 2 : 3;
			for (let i = 0; i < 20; i++)
				rectangle(615 + i * 26, y + 45, 22, 13, i < Math.round(ratio * 20) ? color : 4);
		}
		const { bots, docs } = previewFindings(report);
		rectangle(64, 350, 1072, 2, 4);
		text('Does it block Anthropic bots?', 64, 371, 34);
		text(bots, 1136 - bots.length * 19, 371, 32, 210);
		rectangle(64, 422, 1072, 2, 4);
		text('Do its docs put Claude first?', 64, 444, 34);
		text(docs, 1136 - docs.length * 19, 444, 32, 210);
	} else {
		text('Does your site block', 60, 108, 80);
		text('Anthropic bots?', 60, 190, 80);
		rectangle(64, 296, 1072, 2, 4);
		text('Do your setup docs', 60, 319, 80);
		text('put Claude first?', 60, 401, 80);
	}
	return encode({ width, height, channels: 1, data, palette }, { zlib: { level: 1 } });
}
