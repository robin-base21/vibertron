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
	if (s.cancelledAt || s.paid || s.waitlist || s.proofAt) return null;
	if (!s.emailConfirmedAt) return 'confirm';
	if (s.completedAt) return null;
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
