import { expect, test } from 'bun:test';
import { changeClock, timeLeft } from './time';

const MIN = 60_000;
const now = 1_000 * MIN;
const running = { endsAt: now + 10 * MIN, pausedAt: null };

test('timeLeft stands still while paused', () => {
	expect(timeLeft(running, now)).toBe(10 * MIN);
	expect(timeLeft({ ...running, pausedAt: now }, now + 30 * MIN)).toBe(10 * MIN);
	expect(timeLeft({ endsAt: null, pausedAt: null }, now)).toBeNull();
});

test('add and take off minutes, but never down to nothing', () => {
	expect(changeClock(running, { action: 'add', minutes: 5 }, now)).toMatchObject({ ok: true, endsAt: now + 15 * MIN });
	expect(changeClock(running, { action: 'add', minutes: -5 }, now)).toMatchObject({ ok: true, endsAt: now + 5 * MIN });
	expect(changeClock(running, { action: 'add', minutes: -10 }, now).ok).toBe(false);
	// Ran out a moment ago: the new minutes count from now.
	expect(changeClock({ endsAt: now - MIN, pausedAt: null }, { action: 'add', minutes: 5 }, now)).toMatchObject({ endsAt: now + 5 * MIN });
});

test('pause and resume keep the time left, also with minutes added in between', () => {
	const paused = changeClock(running, { action: 'pause' }, now);
	if (!paused.ok) throw new Error(paused.message);
	const later = now + 60 * MIN;
	const added = changeClock(paused, { action: 'add', minutes: 5 }, later);
	if (!added.ok) throw new Error(added.message);
	expect(timeLeft(added, later)).toBe(15 * MIN);
	const resumed = changeClock(added, { action: 'resume' }, later);
	expect(resumed).toMatchObject({ ok: true, endsAt: later + 15 * MIN, pausedAt: null });
	expect(changeClock(paused, { action: 'pause' }, later).ok).toBe(false);
	expect(changeClock(running, { action: 'resume' }, later).ok).toBe(false);
});

test('set an end time: in the future, within 72 hours, not while paused', () => {
	expect(changeClock(running, { action: 'set', endsAt: now + 90 * MIN }, now)).toMatchObject({ endsAt: now + 90 * MIN });
	expect(changeClock(running, { action: 'set', endsAt: now - 1 }, now).ok).toBe(false);
	expect(changeClock(running, { action: 'set', endsAt: now + 73 * 60 * MIN }, now).ok).toBe(false);
	expect(changeClock({ ...running, pausedAt: now }, { action: 'set', endsAt: now + 90 * MIN }, now).ok).toBe(false);
});
