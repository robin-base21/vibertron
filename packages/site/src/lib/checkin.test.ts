import { describe, expect, test } from 'bun:test';
import { checkinStatus, codeFrom, formatCode, getsDayBefore, newCheckinCode } from './checkin';
import type { SeatFields } from './seats';

const now = new Date('2026-12-14T05:00:00Z');
const seated: SeatFields = {
	waitlist: false,
	paid: false,
	completedAt: now,
	proofAt: null,
	holdUntil: null,
	seatedAt: now,
	emailConfirmedAt: now,
	cancelledAt: null
};

describe('checkinStatus', () => {
	test('free event: a saved seat is enough', () => {
		expect(checkinStatus(seated, false)).toBe('ok');
		expect(checkinStatus({ ...seated, completedAt: null }, false)).toBe('ok');
		expect(checkinStatus({ ...seated, emailConfirmedAt: null }, false)).toBe('unconfirmed');
	});
	test('deposit: paid or proof sent, else unpaid', () => {
		const held = { ...seated, seatedAt: null, completedAt: null };
		expect(checkinStatus(held, true)).toBe('unpaid');
		expect(checkinStatus({ ...held, completedAt: now }, true)).toBe('unpaid');
		expect(checkinStatus({ ...held, proofAt: now }, true)).toBe('ok');
		expect(checkinStatus({ ...held, paid: true, emailConfirmedAt: null }, true)).toBe('ok');
	});
	test('waitlist and cancelled', () => {
		expect(checkinStatus({ ...seated, waitlist: true }, false)).toBe('waitlist');
		expect(checkinStatus({ ...seated, cancelledAt: now, paid: true }, true)).toBe('cancelled');
	});
	test('only ok gets the day-before email', () => {
		expect(getsDayBefore(seated, false)).toBe(true);
		expect(getsDayBefore({ ...seated, seatedAt: null, completedAt: now }, true)).toBe(false);
	});
});

describe('codes', () => {
	test('new codes read back', () => {
		for (let i = 0; i < 50; i++) {
			const c = newCheckinCode();
			expect(codeFrom(c)).toBe(c);
			expect(codeFrom(formatCode(c).toLowerCase())).toBe(c);
		}
	});
	test('from a scanned link', () => {
		expect(codeFrom('https://vibe.ourbusan.life/checkin/K7Q4M2AB')).toBe('K7Q4M2AB');
		expect(codeFrom('http://localhost:3100/checkin/K7Q4-M2AB?x=1')).toBe('K7Q4M2AB');
	});
	test('rejects anything else', () => {
		expect(codeFrom('https://example.com/')).toBeNull();
		expect(codeFrom('K7Q4M2A')).toBeNull();
		expect(codeFrom('K7Q4M2A0')).toBeNull();
	});
});

test('bringFromForm', async () => {
	const { DEFAULT_FORM } = await import('./signupForm');
	const { bringFromForm, bringItems } = await import('./checkin');
	expect(bringFromForm(DEFAULT_FORM)).toBe(
		'A laptop and a charger\nCreate a free Lovable account before the event'
	);
	expect(bringItems('- Laptop\n\n• Charger \n')).toEqual(['Laptop', 'Charger']);
});
