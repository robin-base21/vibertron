import { describe, expect, test } from 'bun:test';
import { BRAND_COLOR, contrast, needsWhiteText, parseColor } from './color';

test('parseColor: the ways people write a hex colour', () => {
	expect(parseColor(' #1D4ED8 ')).toBe('#1d4ed8');
	expect(parseColor('1d4ed8')).toBe('#1d4ed8');
	expect(parseColor('#0af')).toBe('#00aaff');
	for (const bad of ['', 'blue', '#12345', '#1d4ed8ff', 'red;background:url(x)'])
		expect(parseColor(bad)).toBeNull();
});

describe('needsWhiteText', () => {
	test('black on light colours and our orange, white on dark ones', () => {
		for (const c of [BRAND_COLOR, '#ffffff', '#ffe600', '#7dd3fc'])
			expect(needsWhiteText(c)).toBe(false);
		for (const c of ['#000000', '#1d4ed8', '#14532d', '#7f1d1d'])
			expect(needsWhiteText(c)).toBe(true);
	});
	test('readable on every grey', () => {
		for (let i = 0; i < 256; i++) {
			const c = `#${i.toString(16).padStart(2, '0').repeat(3)}`;
			expect(contrast(c, needsWhiteText(c) ? '#ffffff' : '#121212')).toBeGreaterThan(4.2);
		}
	});
});
