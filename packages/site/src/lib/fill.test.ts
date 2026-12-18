import { expect, test } from 'bun:test';
import { canFill, defaultFillTexts, planFill } from './fill';

const at = (min: number) => ({
	id: `s${min}`,
	createdAt: new Date(Date.UTC(2026, 11, 20, 9, min))
});

test('the free seats go to the earliest signups, whatever order they were picked in', () => {
	const { seat, wait } = planFill([at(30), at(10), at(20)], 2);
	expect(seat.map((s) => s.id)).toEqual(['s10', 's20']);
	expect(wait.map((s) => s.id)).toEqual(['s30']);
});

test('no seats left: all to the waitlist; no limit: all seated', () => {
	expect(planFill([at(1), at(2)], 0).seat).toEqual([]);
	expect(planFill([at(1), at(2)], -3).wait).toHaveLength(2);
	expect(planFill([at(1), at(2)], null).seat).toHaveLength(2);
});

test('only unfinished signups can be filled', () => {
	expect(canFill('held')).toBe(true);
	expect(canFill('expired')).toBe(true);
	expect(canFill('unconfirmed')).toBe(true);
	expect(canFill('confirmed')).toBe(false);
	expect(canFill('waitlist')).toBe(false);
	expect(canFill('filled')).toBe(false);
});

test('the default seat text mentions the deposit only when there is one', () => {
	expect(defaultFillTexts(true).seat).toContain('deposit');
	expect(defaultFillTexts(false).seat).not.toContain('deposit');
});
