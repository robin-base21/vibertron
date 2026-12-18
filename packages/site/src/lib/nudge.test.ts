import { describe, expect, test } from 'bun:test';
import { canNudge, nudgeReason, nudgeSeats, type NudgeFields } from './nudge';

const now = new Date('2026-12-14T05:00:00Z');
const base: NudgeFields = {
	waitlist: false,
	paid: false,
	completedAt: null,
	proofAt: null,
	holdUntil: null,
	seatedAt: null,
	emailConfirmedAt: now,
	cancelledAt: null,
	step: 2
};

describe('nudgeReason', () => {
	test('unconfirmed email comes first, even with every step done', () => {
		expect(nudgeReason({ ...base, emailConfirmedAt: null }, false)).toBe('confirm');
		expect(nudgeReason({ ...base, emailConfirmedAt: null, completedAt: now }, true)).toBe(
			'confirm'
		);
	});
	test('steps left, or only the deposit', () => {
		expect(nudgeReason(base, false)).toBe('steps');
		expect(nudgeReason({ ...base, step: 3 }, true)).toBe('steps');
		expect(nudgeReason({ ...base, step: 4 }, true)).toBe('deposit');
		expect(nudgeReason({ ...base, step: 4 }, false)).toBe('steps');
	});
	test('nothing to remind', () => {
		expect(nudgeReason({ ...base, completedAt: now }, false)).toBeNull();
		expect(nudgeReason({ ...base, proofAt: now, step: 4 }, true)).toBeNull();
		expect(nudgeReason({ ...base, paid: true }, true)).toBeNull();
		expect(nudgeReason({ ...base, waitlist: true }, false)).toBeNull();
		expect(nudgeReason({ ...base, cancelledAt: now }, false)).toBeNull();
	});
	test('a saved seat (free event, email confirmed) is left alone, whatever steps are open', () => {
		expect(nudgeReason({ ...base, seatedAt: now }, false)).toBeNull();
		expect(nudgeReason({ ...base, seatedAt: now, emailConfirmedAt: null }, false)).toBe('confirm');
	});
});

test('canNudge: open signup, event still ahead', () => {
	const later = new Date(now.getTime() + 86_400_000);
	expect(canNudge({ signupOpen: true, startsAt: later }, now)).toBe(true);
	expect(canNudge({ signupOpen: true, startsAt: null }, now)).toBe(true);
	expect(canNudge({ signupOpen: false, startsAt: later }, now)).toBe(false);
	expect(canNudge({ signupOpen: true, startsAt: now }, now)).toBe(false);
});

describe('nudgeSeats', () => {
	const seats = (
		left: number | null,
		heldUntil: string | null = null,
		capacity: number | null = 20
	) => nudgeSeats({ left, heldUntil, capacity });
	test('a number only when few are left', () => {
		expect(seats(1, 'Friday').strong).toBe('Only 1 seat is left.');
		expect(seats(5).strong).toBe('Only 5 seats are left.');
		expect(seats(6).strong).toBe('Seats are limited.');
		expect(seats(12, null, 60).strong).toBe('Only 12 seats are left.');
	});
	test('held: until when, and what happens then', () => {
		expect(seats(3, 'Friday').text).toContain('We hold yours until Friday');
		expect(seats(0, 'Friday')).toMatchObject({ strong: 'All other seats are taken.', full: false });
	});
	test('not held: a free seat, or only the waitlist', () => {
		expect(seats(3)).toMatchObject({ full: false });
		expect(seats(3).text).toContain('no longer held');
		expect(seats(0)).toMatchObject({ strong: 'The event is full right now.', full: true });
	});
	test('no seat limit: no scarcity, no waitlist', () => {
		for (const held of ['Friday', null]) {
			const s = seats(null, held, null);
			expect(s.strong).toBeNull();
			expect(s.text).not.toContain('waitlist');
		}
	});
});

test('no reminder for a filled seat', () => {
	expect(
		nudgeReason(
			{
				waitlist: false,
				paid: false,
				completedAt: null,
				proofAt: null,
				holdUntil: null,
				emailConfirmedAt: null,
				filledAt: new Date(),
				step: 2
			},
			true
		)
	).toBeNull();
});
