import { describe, expect, test } from 'bun:test';
import { decodeList, likelyMeant, parseContacts } from './contacts';

const list = (text: string) => parseContacts(text).contacts.map((c) => [c.email, c.name]);

describe('parseContacts', () => {
	test('a form export: name and email columns, other answers ignored', () => {
		expect(
			list(
				'Timestamp,"What\'s your name?",Team name,Email Address,Notes\r\n' +
					'2026/09/01 10:00,"Kim, Ana",Rockets,Ana@Example.com,"ask bo@example.com\nor call"\r\n' +
					'2026/09/02 10:00,박보,,bo.p@example.com,\r\n'
			)
		).toEqual([
			['ana@example.com', 'Kim, Ana'],
			['bo.p@example.com', '박보']
		]);
	});
	test('Korean headers, semicolons and tabs', () => {
		expect(list('이름;이메일\n김민지;minji@example.com')).toEqual([
			['minji@example.com', '김민지']
		]);
		expect(list('email\tname\na@example.com\tAna')).toEqual([['a@example.com', 'Ana']]);
	});
	test('no header: the name is next to the address, dates are not names', () => {
		expect(list('2026-09-01,Ana,ana@example.com\nbo@example.com')).toEqual([
			['ana@example.com', 'Ana'],
			['bo@example.com', null]
		]);
	});
	test('pasted from a mail client', () => {
		expect(list('Ana Kim <ana@example.com>, "Bo" <bo@example.com>, cy@example.com')).toEqual([
			['ana@example.com', 'Ana Kim'],
			['bo@example.com', 'Bo'],
			['cy@example.com', null]
		]);
		expect(list('a@example.com b@example.com')).toEqual([
			['a@example.com', null],
			['b@example.com', null]
		]);
	});
	test('a header without a person’s name: none is guessed', () => {
		expect(list('Company name,Email\nAcme,a@example.com')).toEqual([['a@example.com', null]]);
	});
	test('repeats, invalid ones and typos are reported', () => {
		const r = parseContacts('a@example.com\nA@example.com\nnope@\nana@gmaik.com');
		expect(r.contacts.length).toBe(2);
		expect(r.repeated).toBe(1);
		expect(r.invalid).toEqual(['nope@']);
		expect(r.typos).toEqual([{ email: 'ana@gmaik.com', meant: 'ana@gmail.com' }]);
	});
	test('nothing in it', () => {
		expect(parseContacts('').contacts).toEqual([]);
		expect(parseContacts('hello\nworld').contacts).toEqual([]);
	});
});

test('likelyMeant', () => {
	for (const d of ['gmaik.com', 'gmial.com', 'gmail.co', 'gmai.com', 'gmaill.com', 'gmail.con'])
		expect(likelyMeant(`x@${d}`)).toBe('x@gmail.com');
	expect(likelyMeant('x@naver.con')).toBe('x@naver.com');
	for (const d of ['gmail.com', 'mail.com', 'ymail.com', 'base21.space', 'example.com'])
		expect(likelyMeant(`x@${d}`)).toBeNull();
});

test('decodeList: UTF-8, Korean Excel, and no .xlsx', () => {
	expect(decodeList(new TextEncoder().encode('이름'))).toBe('이름');
	expect(decodeList(new Uint8Array([0xc0, 0xcc, 0xb8, 0xa7]))).toBe('이름');
	expect(() => decodeList(new Uint8Array([0x50, 0x4b, 3, 4]))).toThrow('CSV');
});
