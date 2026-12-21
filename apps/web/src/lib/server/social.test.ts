import { ai100Summary } from '../reports/ai-100.js';
import { decode } from 'fast-png';
import { describe, expect, it } from 'vitest';
import { SAFE_FIXTURE_REPORT } from './fixtures.js';
import { socialImage } from './social.js';

describe('social cards', () => {
	it.each([
		['home', undefined],
		['AI 100', ai100Summary],
		['report', SAFE_FIXTURE_REPORT],
		['bonus', { ...SAFE_FIXTURE_REPORT, score: 1000 }]
	] as const)('keeps the X title overlay clear on the %s card', (_, report) => {
		const { data, width } = decode(socialImage(report));
		// At a 320px display width, leave 36px below the last line for the title.
		const overlay = data.subarray(-135 * width);
		expect(overlay.every((pixel) => pixel === 0)).toBe(true);
		expect(data.subarray(360 * width, 495 * width).some((pixel) => pixel > 200)).toBe(true);
	});
});
