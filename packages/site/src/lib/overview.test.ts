import { describe, expect, test } from 'bun:test';
import { ago, daysUntil, stillUseful, undelivered, waitingLine, type MailRow } from './overview';

const now = new Date('2026-12-15T03:00:00Z'); // 12:00 in Seoul
const at = (iso: string) => new Date(iso);

test('ago', () => {
	const before = (min: number) => ago(new Date(now.getTime() - min * 60_000), now);
	expect([0, 5, 60, 23 * 60, 24 * 60, 49 * 60].map(before)).toEqual([
		'just now',
		'5 min ago',
		'1 h ago',
		'23 h ago',
		'1 day ago',
		'2 days ago'
	]);
});

test('daysUntil counts calendar days in the event time zone', () => {
	expect(daysUntil(at('2026-12-15T14:59:00Z'), now, 'Asia/Seoul')).toBe(0); // 23:59 the same day in Seoul
	expect(daysUntil(at('2026-12-15T15:00:00Z'), now, 'Asia/Seoul')).toBe(1); // midnight in Seoul
	expect(daysUntil(at('2026-12-14T05:00:00Z'), now, 'Asia/Seoul')).toBe(-1);
});

test('waitingLine: first come first, without cancelled, paid and unconfirmed people', () => {
	const base = { waitlist: true, paid: false, cancelledAt: null, emailConfirmedAt: now };
	const line = waitingLine([
		{ ...base, id: 'late', createdAt: at('2026-12-03') },
		{ ...base, id: 'first', createdAt: at('2026-12-02') },
		{ ...base, id: 'gone', createdAt: at('2026-12-01'), cancelledAt: now },
		{ ...base, id: 'unconfirmed', createdAt: at('2026-12-01'), emailConfirmedAt: null },
		{ ...base, id: 'seated', createdAt: at('2026-12-01'), waitlist: false }
	]);
	expect(line.map((s) => s.id)).toEqual(['first', 'late']);
});

describe('undelivered', () => {
	const mail = (id: string, status: string, hour: number, kind = 'done'): MailRow => ({
		id,
		kind,
		status,
		to: 'ana@example.com',
		eventId: 'e',
		signupId: 's',
		createdAt: new Date(now.getTime() + hour * 3_600_000)
	});
	test('the latest failure only, gone once one got through', () => {
		expect(undelivered([mail('a', 'failed', 1), mail('b', 'failed', 2)]).map((m) => m.id)).toEqual([
			'b'
		]);
		expect(undelivered([mail('a', 'failed', 1), mail('b', 'sent', 2)])).toEqual([]);
		expect(undelivered([mail('a', 'sent', 1), mail('b', 'failed', 2)]).length).toBe(1);
	});
	test('another kind of email does not count as delivered', () => {
		expect(undelivered([mail('a', 'failed', 1), mail('b', 'sent', 2, 'paid')]).length).toBe(1);
	});
	test('not for reminders or notes to the organisers', () => {
		expect(
			undelivered([mail('a', 'failed', 1, 'nudge'), mail('b', 'failed', 1, 'contact')])
		).toEqual([]);
	});
});

test('stillUseful', () => {
	const ahead = { startsAt: at('2026-12-20') };
	const over = { startsAt: at('2026-12-10') };
	const ana = { cancelledAt: null, emailConfirmedAt: now };
	expect(stillUseful('done', ahead, ana, now)).toBe(true);
	expect(stillUseful('done', over, ana, now)).toBe(false);
	expect(stillUseful('confirm', ahead, ana, now)).toBe(false);
	expect(stillUseful('confirm', ahead, { ...ana, emailConfirmedAt: null }, now)).toBe(true);
	expect(stillUseful('daybefore', ahead, { ...ana, cancelledAt: now }, now)).toBe(false);
	expect(stillUseful('cancelled', over, { ...ana, cancelledAt: now }, now)).toBe(true);
	expect(stillUseful('announce', over, null, now)).toBe(false);
	expect(stillUseful('recap', over, null, now)).toBe(true);
	expect(stillUseful('done', ahead, null, now)).toBe(false);
});
