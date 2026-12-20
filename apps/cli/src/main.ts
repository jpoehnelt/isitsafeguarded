import { runCli } from './runner.js';
import { runCliEffect } from './runtime.js';

declare const __ISITSAFEGUARDED_VERSION__: string | undefined;

const version =
	typeof __ISITSAFEGUARDED_VERSION__ === 'string' ? __ISITSAFEGUARDED_VERSION__ : '0.1.0';

const exitCode = await runCliEffect(
	runCli(process.argv.slice(2), {
		version,
		isTty: Boolean(process.stdout.isTTY),
		stdout: (text) => {
			process.stdout.write(text);
		},
		stderr: (text) => {
			process.stderr.write(text);
		}
	})
);

process.exitCode = exitCode;
