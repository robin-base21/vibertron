/** http(s) links and bare www. links; punctuation right after a link stays text. */
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi;
const TRAILING = /[.,;:!?)\]'"]+$/;

export interface Part {
	text: string;
	href?: string;
}

/** Splits text into plain parts and links, for showing announcements with tappable links. */
export function linkParts(text: string): Part[] {
	const parts: Part[] = [];
	let last = 0;
	for (const m of text.matchAll(URL_RE)) {
		const tail = m[0].match(TRAILING)?.[0] ?? '';
		const url = m[0].slice(0, m[0].length - tail.length);
		if (!url || url.toLowerCase() === 'www.') continue;
		if (m.index > last) parts.push({ text: text.slice(last, m.index) });
		parts.push({ text: url, href: /^https?:\/\//i.test(url) ? url : `https://${url}` });
		last = m.index + url.length;
	}
	if (last < text.length) parts.push({ text: text.slice(last) });
	return parts;
}
