import { describe, expect, test } from 'bun:test';
import { canNudge, nudgeReason, type NudgeFields } from './nudge';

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
});

test('canNudge: open signup, event still ahead', () => {
	const later = new Date(now.getTime() + 86_400_000);
	expect(canNudge({ signupOpen: true, startsAt: later }, now)).toBe(true);
	expect(canNudge({ signupOpen: true, startsAt: null }, now)).toBe(true);
	expect(canNudge({ signupOpen: false, startsAt: later }, now)).toBe(false);
	expect(canNudge({ signupOpen: true, startsAt: now }, now)).toBe(false);
});
