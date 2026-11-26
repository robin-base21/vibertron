import { describe, expect, test } from 'bun:test';
import { LOVABLE_URL, linkLovable, linkLovableHtml } from './lovable';

const linked = (t: string) =>
	linkLovable(t)
		.filter((s) => s.href)
		.map((s) => s.text);

describe('linkLovable', () => {
	test('links the name and lovable.dev', () => {
		expect(linked('Build with Lovable. Free at lovable.dev, LOVABLE credits')).toEqual([
			'Lovable',
			'lovable.dev',
			'LOVABLE'
		]);
	});

	test('keeps the text intact', () => {
		const text = "Lovable's credits, then lovable.dev.";
		expect(
			linkLovable(text)
				.map((s) => s.text)
				.join('')
		).toBe(text);
		expect(linkLovable(text)[0]).toEqual({ text: 'Lovable', href: LOVABLE_URL });
	});

	test('leaves project links, paths and addresses alone', () => {
		expect(
			linked(
				'busanplate.lovable.app https://lovable.dev/projects/x lovable.dev/invite hi@lovable.dev lovableish un-lovable'
			)
		).toEqual([]);
	});

	test('no mention, one plain segment', () => {
		expect(linkLovable('Build an app')).toEqual([{ text: 'Build an app' }]);
		expect(linkLovable('')).toEqual([]);
	});
});

test('linkLovableHtml', () => {
	expect(linkLovableHtml('Lovable &amp; friends', 'color:red')).toBe(
		`<a href="${LOVABLE_URL}" style="color:red">Lovable</a> &amp; friends`
	);
});
