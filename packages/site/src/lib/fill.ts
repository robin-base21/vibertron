import type { SignupState } from './seats';

// Filling the event on the day (admin → event → Signups): the organiser picks people whose signup
// isn't finished. They get the free seats in signup order; the rest go on the waitlist. Both get an
// email with the organiser's own words in the middle.

/** Unfinished signups the organiser can fill seats with. */
export const FILLABLE: readonly SignupState[] = ['unconfirmed', 'held', 'expired'];
export const canFill = (state: SignupState) => FILLABLE.includes(state);

export const FILL_TEXT_MAX = 1500;

/**
 * Who of the picked gets a seat. `free`: seats left without counting the picked ones (their held
 * seats are theirs to fill); null: no limit. Earlier signups first.
 */
export function planFill<T extends { createdAt: Date }>(
	picked: T[],
	free: number | null
): { seat: T[]; wait: T[] } {
	const ordered = [...picked].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
	const n = free === null ? ordered.length : Math.max(0, free);
	return { seat: ordered.slice(0, n), wait: ordered.slice(n) };
}

/** The organiser's part of each email, until they write their own. */
export function defaultFillTexts(hasDeposit: boolean): { seat: string; wait: string } {
	return {
		seat: `A seat opened up for you, and it’s yours. No need to confirm${
			hasDeposit ? ' or pay a deposit' : ''
		}: just come along and show the ticket below at the door.`,
		wait: 'The event is full, but come anyway. People sometimes don’t show up, and if a seat is free when we start, you’re in.'
	};
}
