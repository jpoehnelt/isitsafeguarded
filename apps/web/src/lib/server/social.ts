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
export function socialImage(report?: ScanReport) {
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
	const accent = report?.verdict === 'partial' ? 2 : report?.verdict === 'exposed' ? 3 : 1;
	rectangle(0, 0, width, 14, accent);
	const icon = decode(Uint8Array.from(atob(__SOCIAL_ICON__), (c) => c.charCodeAt(0)));
	for (let i = 0; i < icon.width * icon.height; i++) {
		if (Number(icon.data[i * 4 + 1]) > 100)
			data[(55 + Math.floor(i / icon.width)) * width + 64 + (i % icon.width)] = 1;
	}
	text('isitsafeguarded.com', 108, 54, 32);
	rectangle(64, 120, 1072, 2, 4);
	if (report) {
		const host = new URL(report.finalUrl).hostname;
		text(
			host.length > 49 ? host.slice(0, 22) + '...' + host.slice(-24) : host,
			64,
			150,
			host.length > 33 ? 36 : 52
		);
		const bonus = report.score === 1000;
		text(bonus ? '1,000' : String(report.score), 58, 232, 170);
		text(
			bonus ? 'POINTS' : '/100',
			bonus ? 590 : 72 + String(report.score).length * 102,
			315,
			55,
			165
		);
		text(report.verdict.toUpperCase(), 822, 253, 44);
		text(
			'Grade ' + report.grade + (bonus ? '  ' + report.baseScore + '/100' : ''),
			822,
			320,
			30,
			180
		);
		if (bonus) text('Harness bonus / No Claude mentions', 64, 424, 28, 195);
		for (const [index, pillar] of report.pillars.entries()) {
			const left = 64 + index * 558;
			text(pillar.label, left, 490, 28);
			text(pillar.score + '/' + pillar.maxScore, left + 426, 490, 28);
			const fraction = pillar.maxScore ? pillar.score / pillar.maxScore : 0;
			for (let i = 0; i < 20; i++)
				rectangle(
					left + i * 26,
					548,
					22,
					22,
					i < Math.round(fraction * 20) ? (fraction >= 0.8 ? 1 : fraction >= 0.45 ? 2 : 3) : 4
				);
		}
	} else {
		text('Is it', 60, 163, 106);
		text('safeguarded?', 60, 273, 130);
		text('Check Anthropic bot access and Claude-first docs.', 64, 479, 35, 196);
		for (let i = 0; i < 40; i++) rectangle(64 + i * 27, 557, 23, 18, i < 32 ? 1 : 4);
	}
	return encode({ width, height, channels: 1, data, palette }, { zlib: { level: 1 } });
}
