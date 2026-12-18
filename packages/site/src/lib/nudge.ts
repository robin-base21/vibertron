import type { SeatFields } from './seats';

// Reminders for unfinished signups (admin → event → Signups). Each person gets at most one per
// event; the admin sends them by hand while signup is open.

export type NudgeReason = 'confirm' | 'steps' | 'deposit';

export interface NudgeFields extends SeatFields {
	/** Furthest step reached (4: the deposit step). */
	step: number;
}

/** What an unfinished signup still needs; null: nothing to remind them about. */
export function nudgeReason(s: NudgeFields, hasDeposit: boolean): NudgeReason | null {
	if (s.cancelledAt || s.paid || s.waitlist || s.proofAt || s.filledAt) return null;
	if (!s.emailConfirmedAt) return 'confirm';
	// A free event saves the seat once the email is confirmed: they are in, so leave them alone.
	if (s.completedAt || s.seatedAt) return null;
	return hasDeposit && s.step >= 4 ? 'deposit' : 'steps';
}

/** Reminders only make sense while signup is open and the event is still ahead. */
export const canNudge = (e: { signupOpen: boolean; startsAt: Date | null }, now: Date) =>
	e.signupOpen && (!e.startsAt || e.startsAt > now);

export const NUDGE_LABEL: Record<NudgeReason, string> = {
	confirm: 'to confirm their email',
	steps: 'with steps left',
	deposit: 'with the deposit left'
};

/** What the reminder says about seats. `left`: free seats besides theirs (null: no limit). */
export function nudgeSeats(o: {
	heldUntil: string | null;
	left: number | null;
	capacity: number | null;
}): {
	strong: string | null;
	text: string;
	/** Nothing to get but the waitlist. */
	full: boolean;
} {
	const { heldUntil, left, capacity } = o;
	if (left === null || capacity === null)
		return {
			strong: null,
			text: heldUntil
				? `We hold your seat until ${heldUntil}.`
				: 'Your seat is no longer held, but you still get one if you finish now.',
			full: false
		};
	if (!left && !heldUntil)
		return {
			strong: 'The event is full right now.',
			text: 'Your seat is no longer held. Finish your signup to join the waitlist, and we’ll email you if a seat opens up.',
			full: true
		};
	// Only claims what is true: a number when it really is running out.
	const few = left <= 5 || left < capacity / 4;
	const strong = !left
		? 'All other seats are taken.'
		: few
			? `Only ${left} ${left === 1 ? 'seat is' : 'seats are'} left.`
			: 'Seats are limited.';
	return {
		strong,
		text: heldUntil
			? `We hold yours until ${heldUntil}. After that someone else can take it, and if the event is full by then, you’d land on the waitlist.`
			: 'Your seat is no longer held. Finish now to get one: once the event is full, you’d land on the waitlist.',
		full: false
	};
}
