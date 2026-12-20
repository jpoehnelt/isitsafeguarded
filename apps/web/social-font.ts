import { readFileSync } from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

// Rasterize the bundled font once during build. Workers only need the grayscale
// glyphs, with no native dependencies, remote font requests or browser.
export function socialFont() {
	const font = readFileSync(
		'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff'
	);
	GlobalFonts.register(font, 'PreviewMono');
	const canvas = createCanvas(60 * 95, 110);
	const ctx = canvas.getContext('2d');
	ctx.font = 'bold 100px PreviewMono';
	ctx.fillStyle = 'white';
	for (let i = 0; i < 95; i++) ctx.fillText(String.fromCharCode(i + 32), 60 * i, 82);
	return {
		__SOCIAL_ICON__: JSON.stringify(
			readFileSync('static/favicon.ico').subarray(22).toString('base64')
		),
		__SOCIAL_FONT__: JSON.stringify(canvas.toBuffer('image/png').toString('base64'))
	};
}
