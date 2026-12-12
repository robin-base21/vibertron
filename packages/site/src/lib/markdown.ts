import { Marked, type Tokens } from 'marked';
import { linkLovableHtml } from './lovable';

// Event reviews are written in Markdown by admins and rendered here, on the server for the event
// page and in the browser for the editor's preview. Even from admins, the output stays inert:
// raw HTML shows as text, links are http(s)/mailto/site-relative only, and images only come from
// the event's own uploads (no hot-linked trackers).

const ESC: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]!);

/** Public URL of a review picture (a WebP; add .jpg for the JPEG copy). */
export const reviewImageUrl = (eventId: string, id: string) => `/reviews/${eventId}/${id}`;
const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const IMAGE = new RegExp(`^/reviews/([\\w-]+)/(${ID})$`);

/** Picture ids a review uses, in order. */
export function reviewImageIds(md: string, eventId: string): string[] {
	const re = new RegExp(`/reviews/${eventId.replace(/[^\w-]/g, '')}/(${ID})`, 'g');
	return [...new Set([...md.matchAll(re)].map((m) => m[1]!))];
}

/** Pictures a review uses, in order, with their captions (the text in the brackets). */
export function reviewPictures(md: string, eventId: string): { id: string; caption: string }[] {
	const re = new RegExp(
		`!\\[([^\\]]*)\\]\\(/reviews/${eventId.replace(/[^\w-]/g, '')}/(${ID})\\)`,
		'g'
	);
	const seen = new Set<string>();
	return [...md.matchAll(re)]
		.map((m) => ({ id: m[2]!, caption: m[1]!.trim() }))
		.filter((p) => !seen.has(p.id) && !!seen.add(p.id));
}

const safeHref = (href: string) =>
	/^(https?:|mailto:)/i.test(href) || /^\/(?!\/)/.test(href) || href.startsWith('#');

/** Size and blurred stand-in (a data: URI) of a picture, by picture id. */
type Placeholders = Map<string, { width: number; height: number; blur: string | null }>;

/** Markdown to HTML for the review of `eventId`. */
export function renderReview(md: string, eventId: string, placeholders?: Placeholders): string {
	let inLink = 0;
	const marked = new Marked({ gfm: true, breaks: true });
	marked.use({
		renderer: {
			html: ({ text }) => esc(text),
			heading({ tokens, depth }) {
				// The page has its own h1 and section h2: "#" and "##" become h3, the rest h4.
				const level = depth <= 2 ? 3 : 4;
				return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
			},
			link({ href, title, tokens }) {
				inLink++;
				const inner = this.parser.parseInline(tokens);
				inLink--;
				if (!safeHref(href)) return inner;
				const external = /^https?:/i.test(href);
				return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${
					external ? ' target="_blank" rel="noopener"' : ''
				}>${inner}</a>`;
			},
			image({ href, text }: Tokens.Image) {
				const m = IMAGE.exec(href);
				if (!m || m[1] !== eventId) return '';
				const caption = text.trim();
				const p = placeholders?.get(m[2]!);
				const size = p ? ` width="${p.width}" height="${p.height}"` : '';
				const blur = p?.blur ? ` style="background-image:url(${esc(p.blur)})"` : '';
				return `<span class="review-figure"><img src="${esc(href)}" alt="${esc(caption)}" loading="lazy"${size}${blur}>${
					caption ? `<span class="review-caption">${esc(caption)}</span>` : ''
				}</span>`;
			},
			text(token) {
				if ('tokens' in token && token.tokens) return this.parser.parseInline(token.tokens);
				const out = 'escaped' in token && token.escaped ? token.text : esc(token.text);
				return inLink || token.type !== 'text' ? out : linkLovableHtml(out);
			}
		}
	});
	return marked.parse(md, { async: false });
}

/** The opening of a review as plain text, for cards and link previews. */
export function reviewExcerpt(md: string, max = 180): string {
	const para =
		md
			.split(/\n\s*\n/)
			.map((p) => p.trim())
			.find((p) => p && !/^(#|!\[|>|```|[-*+] |\d+\. |\|)/.test(p)) ?? '';
	const plain = para
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/<[^>]*>/g, '')
		.replace(/[*_`~]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (plain.length <= max) return plain;
	const cut = plain.slice(0, max);
	return `${cut.slice(0, cut.lastIndexOf(' ') > max * 0.6 ? cut.lastIndexOf(' ') : max).replace(/[,;:.]$/, '')}…`;
}
