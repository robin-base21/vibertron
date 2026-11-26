// Mentions of Lovable in event text, form help and emails link to our referral invite.

export const LOVABLE_URL = 'https://lovable.dev/invite/OJ8HYI4';

/**
 * "Lovable", "lovable.dev" (any case) as a word of its own: not inside a project URL such as
 * "busanplate.lovable.app", an address, or a longer link like "lovable.dev/projects/…".
 */
const MENTION = /(?<![\w./@-])lovable(?:\.dev)?(?![\w/-]|\.[a-z])/gi;

export type Segment = { text: string; href?: string };

/** The text in pieces, with each mention carrying the referral link. */
export function linkLovable(text: string): Segment[] {
	const out: Segment[] = [];
	let at = 0;
	for (const m of text.matchAll(MENTION)) {
		if (m.index > at) out.push({ text: text.slice(at, m.index) });
		out.push({ text: m[0], href: LOVABLE_URL });
		at = m.index + m[0].length;
	}
	if (at < text.length) out.push({ text: text.slice(at) });
	return out;
}

/** Same for already-escaped HTML (emails). */
export function linkLovableHtml(escaped: string, style = ''): string {
	return escaped.replace(
		MENTION,
		(m) => `<a href="${LOVABLE_URL}"${style ? ` style="${style}"` : ''}>${m}</a>`
	);
}
