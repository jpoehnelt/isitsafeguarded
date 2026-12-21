// These are links published by the scanned page. They do not establish a license.
export function githubSourceLink(href: string, label: string): string | null {
	if (href.length > 1024 || !/^https:\/\/github\.com\//i.test(href)) return null;
	const url = URL.parse(href);
	if (!url || url.origin !== 'https://github.com' || url.username || url.password) return null;
	const [, owner, repo, action, ref, ...rest] = url.pathname.replace(/\/+$/, '').split('/');
	if (!owner || !repo || !/^[a-z\d-]+$/i.test(owner) || !/^[-.\w]+$/.test(repo)) return null;
	if (/%(?:2f|5c|00)/i.test(url.pathname)) return null;
	const sourceLabel =
		/\b(?:edit (?:this |the )?(?:page|doc(?:umentation)?|file|on github)|(?:page|website|docs?) source|view source|source (?:code )?on github)\b/i.test(
			label
		);
	const docsRepo = /(?:^|[-_.])(?:docs?|documentation|website|github\.io)(?:$|[-_.])/i.test(repo);
	const path = rest.join('/');
	if (!action) {
		if (!docsRepo && !sourceLabel) return null;
	} else {
		if (!ref || !['edit', 'blob', 'tree'].includes(action)) return null;
		if (
			action !== 'edit' &&
			!sourceLabel &&
			!docsRepo &&
			!/(?:^|\/)(?:docs?|documentation|website|pages|content)(?:\/|$)/i.test(path)
		)
			return null;
		if (
			action !== 'tree' &&
			!/\.(?:mdx?|markdown|rst|adoc|html?|astro|svelte|vue|[jt]sx?)$/i.test(path)
		)
			return null;
	}
	const root = 'https://github.com/' + owner + '/' + repo;
	if (!action) return root;
	return root + '/' + (action === 'edit' ? 'blob' : action) + '/' + [ref, ...rest].join('/');
}

// Verified page-to-file mappings for sites that omit a source link in some
// representations. Never infer a file from an arbitrary domain or route.
const knownPages = new Map([
	['https://aider.chat/', 'Aider-AI/aider/blob/main/aider/website/index.html'],
	['https://docs.ollama.com/quickstart', 'ollama/ollama/blob/main/docs/quickstart.mdx'],
	[
		'https://supabase.com/docs/guides/ai-tools/ai-skills',
		'supabase/supabase/blob/master/apps/docs/content/guides/ai-tools/ai-skills.mdx'
	],
	[
		'https://docs.helicone.ai/getting-started/quick-start',
		'helicone/helicone/blob/main/docs/getting-started/quick-start.mdx'
	],
	[
		'https://qdrant.tech/documentation/agentic-tools/skills',
		'qdrant/landing_page/blob/master/qdrant-landing/content/documentation/agentic-tools/skills.md'
	],
	['https://docs.litellm.ai/docs/harness', 'BerriAI/litellm-docs/blob/main/docs/harness/index.md'],
	[
		'https://docs.trychroma.com/docs/overview/getting-started',
		'chroma-core/chroma/blob/main/docs/mintlify/docs/overview/getting-started.mdx'
	]
]);

export function knownPageSource(page: string): string | undefined {
	const url = URL.parse(page);
	if (!url || url.username || url.password) return;
	const source = knownPages.get(
		url.origin + (url.pathname === '/' ? '/' : url.pathname.replace(/(?:\.md|\/)$/, ''))
	);
	return source ? 'https://github.com/' + source : undefined;
}
