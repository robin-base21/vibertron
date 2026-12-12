import { describe, expect, test } from 'bun:test';
import { LOVABLE_URL } from './lovable';
import { renderReview, reviewExcerpt, reviewImageIds } from './markdown';

const EV = 'ev-1';
const IMG = '0b5a3c1e-2f4d-4a6b-8c9d-1e2f3a4b5c6d';

describe('renderReview', () => {
	test('basic markdown', () => {
		const html = renderReview('# Hi\n\nSome **bold** and a [link](https://example.com).', EV);
		expect(html).toContain('<h3>Hi</h3>');
		expect(html).toContain('<strong>bold</strong>');
		expect(html).toContain('<a href="https://example.com" target="_blank" rel="noopener">link</a>');
	});

	test('raw HTML stays text', () => {
		const html = renderReview('<script>alert(1)</script>\n\nhi <img src=x onerror=alert(1)>', EV);
		expect(html).not.toContain('<script');
		expect(html).not.toContain('<img');
		expect(html).toContain('&lt;script&gt;');
	});

	test('unsafe links lose their href', () => {
		const html = renderReview('[x](javascript:alert(1)) [y](//evil.example)', EV);
		expect(html).not.toContain('href');
		expect(html).toContain('x');
	});

	test('only this event’s own pictures', () => {
		const ok = renderReview(`![Team photo](/reviews/${EV}/${IMG})`, EV);
		expect(ok).toContain(`<img src="/reviews/${EV}/${IMG}" alt="Team photo" loading="lazy">`);
		expect(ok).toContain('<span class="review-caption">Team photo</span>');
		const sized = renderReview(
			`![](/reviews/${EV}/${IMG})`,
			EV,
			new Map([[IMG, { width: 1600, height: 900, blur: 'data:image/webp;base64,AA==' }]])
		);
		expect(sized).toContain('width="1600" height="900"');
		expect(sized).toContain('background-image:url(data:image/webp;base64,AA==)');
		expect(renderReview(`![x](/reviews/other/${IMG})`, EV)).not.toContain('<img');
		expect(renderReview('![x](https://tracker.example/p.gif)', EV)).not.toContain('<img');
	});

	test('Lovable gets the referral link, but not inside another link', () => {
		expect(renderReview('Built with Lovable.', EV)).toContain(
			`<a href="${LOVABLE_URL}">Lovable</a>`
		);
		const inLink = renderReview('[Lovable docs](https://docs.lovable.dev)', EV);
		expect(inLink).not.toContain(LOVABLE_URL);
	});
});

test('reviewImageIds', () => {
	expect(reviewImageIds(`a ![](/reviews/${EV}/${IMG}) b ![](/reviews/${EV}/${IMG})`, EV)).toEqual([
		IMG
	]);
	expect(reviewImageIds(`![](/reviews/other/${IMG})`, EV)).toEqual([]);
});

test('reviewExcerpt', () => {
	expect(reviewExcerpt(`## Title\n\n![](/x)\n\nA **great** [day](https://x.y) out.`)).toBe(
		'A great day out.'
	);
	const long = reviewExcerpt('word '.repeat(100), 50);
	expect(long.length).toBeLessThanOrEqual(51);
	expect(long.endsWith('…')).toBe(true);
});
