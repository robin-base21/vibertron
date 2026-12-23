import { describe, expect, test } from 'bun:test';
import { SurveyUrl, inAudience, surveyRecipients, type SurveySignup } from './survey';

const now = new Date('2026-12-20T12:00:00Z');
const base = {
	paid: false,
	waitlist: false,
	cancelledAt: null,
	filledAt: null,
	emailConfirmedAt: now,
	proofAt: null,
	completedAt: now,
	seatedAt: now,
	holdUntil: null,
	checkedInAt: null
};
const person = (id: string, o: Partial<SurveySignup> = {}): SurveySignup => ({
	...base,
	id,
	email: `${id}@example.com`,
	...o
});

describe('inAudience', () => {
	test('checked in, seated, all; never cancelled', () => {
		const came = person('a', { checkedInAt: now });
		const seat = person('b');
		const wait = person('c', { waitlist: true });
		const gone = person('d', { cancelledAt: now, checkedInAt: now });
		expect([came, seat, wait, gone].map((s) => inAudience(s, 'checkedin', now))).toEqual([
			true,
			false,
			false,
			false
		]);
		expect([came, seat, wait, gone].map((s) => inAudience(s, 'seated', now))).toEqual([
			true,
			true,
			false,
			false
		]);
		expect([came, seat, wait, gone].map((s) => inAudience(s, 'all', now))).toEqual([
			true,
			true,
			true,
			false
		]);
	});
});

describe('surveyRecipients', () => {
	test('each address once, skipping those who had it', () => {
		const rows = [
			person('a'),
			person('b'),
			person('b2', { email: ' B@Example.com ' }),
			person('c')
		];
		const { send, already } = surveyRecipients(rows, 'all', new Set(['c']), now);
		expect(send.map((s) => s.id)).toEqual(['a', 'b']);
		expect(already).toBe(1);
	});
});

test('SurveyUrl takes full web links only', () => {
	expect(SurveyUrl.safeParse('https://feedback.lovable.app/s/1').success).toBe(true);
	expect(SurveyUrl.safeParse('feedback.lovable.app').success).toBe(false);
	expect(SurveyUrl.safeParse('javascript:alert(1)').success).toBe(false);
});
