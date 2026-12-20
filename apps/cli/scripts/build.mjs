// Bundles the CLI into one ESM file with no runtime dependencies.
import { chmod, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const outfile = `${root}dist/isitsafeguarded.mjs`;

await rm(`${root}dist`, { recursive: true, force: true });
await build({
	entryPoints: [`${root}src/main.ts`],
	outfile,
	bundle: true,
	platform: 'node',
	format: 'esm',
	target: 'node22',
	minify: true,
	treeShaking: true,
	legalComments: 'none',
	banner: {
		js: '#!/usr/bin/env node\nimport { createRequire as __createRequire } from "node:module";\nconst require = __createRequire(import.meta.url);'
	},
	define: { __ISITSAFEGUARDED_VERSION__: JSON.stringify(version) },
	logLevel: 'warning'
});
await chmod(outfile, 0o755);
