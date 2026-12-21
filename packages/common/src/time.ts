import { z } from 'zod';

/*
The event clock. While paused the event stays live and the clock stands still: endsAt keeps its value
and resuming pushes it back by the length of the pause. Always read the clock through timeLeft().
*/

export interface EventClock {
	endsAt: number | null;
	pausedAt: number | null;
}

/** Milliseconds left (negative once over), null without an end time. */
export function timeLeft({ endsAt, pausedAt }: EventClock, now: number): number | null {
	return endsAt === null ? null : endsAt - (pausedAt ?? now);
}

const MINUTE = 60_000;
export const MAX_DURATION_MIN = 60 * 72;

/**
 * Manager's changes to the clock. add (or take off) minutes, set the end time, pause and resume need a
 * live event; reopen brings an ended one back, before voting, with this many minutes on the clock.
 */
export const TimeBody = z.discriminatedUnion('action', [
	z.object({ action: z.literal('add'), minutes: z.number().int().min(-MAX_DURATION_MIN).max(MAX_DURATION_MIN) }),
	z.object({ action: z.literal('set'), endsAt: z.number().int() }),
	z.object({ action: z.literal('pause') }),
	z.object({ action: z.literal('resume') }),
	z.object({ action: z.literal('reopen'), minutes: z.number().int().min(1).max(MAX_DURATION_MIN) })
]);
export type TimeBody = z.infer<typeof TimeBody>;

export type ClockResult = ({ ok: true } & EventClock) | { ok: false; message: string };

/** The clock of a live event after a change ('reopen' starts from an ended one). */
export function changeClock(clock: EventClock, change: TimeBody, now: number): ClockResult {
	const { endsAt, pausedAt } = clock;
	const from = pausedAt ?? now;
	const checked = (next: number): ClockResult => {
		if (next <= from) return { ok: false, message: 'That leaves no time. Use “End event” to stop the build' };
		if (next - from > MAX_DURATION_MIN * MINUTE) return { ok: false, message: 'At most 72 hours can be left' };
		return { ok: true, endsAt: next, pausedAt };
	};
	switch (change.action) {
		case 'add':
			// A clock that just ran out gets the full minutes, counted from now.
			return checked(Math.max(endsAt ?? from, from) + change.minutes * MINUTE);
		case 'set':
			if (pausedAt !== null) return { ok: false, message: 'Resume the clock before setting an end time' };
			return checked(change.endsAt);
		case 'pause':
			if (pausedAt !== null) return { ok: false, message: 'The clock is already paused' };
			if (endsAt === null || endsAt <= now) return { ok: false, message: 'The time is already up' };
			return { ok: true, endsAt, pausedAt: now };
		case 'resume':
			if (pausedAt === null || endsAt === null) return { ok: false, message: 'The clock is not paused' };
			return { ok: true, endsAt: endsAt + (now - pausedAt), pausedAt: null };
		case 'reopen':
			return { ok: true, endsAt: now + change.minutes * MINUTE, pausedAt: null };
	}
}
