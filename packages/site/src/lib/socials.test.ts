import { describe, expect, test } from 'bun:test';
import { parseSocials, socialLink } from './socials';

const one = (line: string) => parseSocials(line).links[0];

describe('networks', () => {
	test.each([
		['instagram.com/acme', 'instagram'],
		['https://www.tiktok.com/@acme', 'tiktok'],
		['https://youtu.be/abc', 'youtube'],
		['https://m.facebook.com/acme', 'facebook'],
		['https://kr.linkedin.com/company/acme', 'linkedin'],
		['https://twitter.com/acme', 'x'],
		['https://www.threads.com/@acme', 'threads'],
		['github.com/acme', 'github'],
		['discord.gg/abc', 'discord'],
		['t.me/acme', 'telegram'],
		['http://pf.kakao.com/_abc', 'kakaotalk'],
		['https://open.kakao.com/o/abc', 'kakaotalk'],
		['https://blog.naver.com/acme', 'naver']
	])('%s', (line, network) => expect(one(line)?.network).toBe(network as never));

	test('look-alikes and other sites get no brand icon', () => {
		for (const url of [
			'https://notinstagram.com/a',
			'https://instagram.com.evil.io/a',
			'https://netflix.com/a'
		])
			expect(socialLink(url).network).toBeNull();
		expect(one('https://www.acme.kr/shop')?.label).toBe('acme.kr');
	});
});

test('links are tidied', () => {
	expect(one('instagram.com/acme/?igsh=abc123&utm_source=qr')?.url).toBe(
		'https://instagram.com/acme'
	);
	expect(one('https://x.com/acme?s=21&t=abc')?.url).toBe('https://x.com/acme');
	// What the page needs stays.
	expect(one('https://facebook.com/profile.php?id=42&mibextid=x')?.url).toBe(
		'https://facebook.com/profile.php?id=42'
	);
});

test('empty lines and doubles go, the order stays', () => {
	const { links, error } = parseSocials(
		'\ntiktok.com/@a\r\n\r\nhttps://www.instagram.com/a/\ninstagram.com/a\n'
	);
	expect(links.map((l) => l.network)).toEqual(['tiktok', 'instagram']);
	expect(error).toBeNull();
});

test('what is not a link to a page is refused', () => {
	for (const line of [
		'@acme',
		'acme',
		'javascript:alert(1)',
		'javascript://x.com/%0aalert(1)',
		'ftp://a.kr/x',
		'https://u:p@x.com/a',
		'acme coffee.kr'
	])
		expect(parseSocials(line)).toMatchObject({
			links: [],
			error: expect.stringContaining('isn’t a link')
		});
	expect(parseSocials('https://instagram.com/').error).toContain('Instagram itself');
});

test('at most 8', () => {
	const lines = (n: number) => Array.from({ length: n }, (_, i) => `x.com/a${i}`).join('\n');
	expect(parseSocials(lines(8)).error).toBeNull();
	expect(parseSocials(lines(9)).error).toBe('At most 8 links');
});
