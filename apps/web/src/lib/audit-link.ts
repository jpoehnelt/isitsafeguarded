export function auditLink(raw: string, origin: string) {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return null;
	}
	if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
	const prefix = url.origin === origin ? '' : url.host;
	return { href: url.href, label: prefix + url.pathname + url.search + url.hash };
}
