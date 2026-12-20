import { ANTHROPIC_BOTS } from '@isitsafeguarded/core';
import type { RequestHandler } from './$types';

const ROBOTS_BODY = `${ANTHROPIC_BOTS.map((bot) => `User-agent: ${bot.token}\nDisallow: /`).join('\n\n')}

Content-Signal: ai-train=no, search=no, ai-input=no
`;

export const GET: RequestHandler = () => {
	return new Response(ROBOTS_BODY, {
		status: 200,
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
};
