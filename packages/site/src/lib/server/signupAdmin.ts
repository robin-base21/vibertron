import { eq } from 'drizzle-orm';
import { db } from './db';
import { signups } from './db/schema';
import type { EventRow } from './events';
import { sendNudge, sendPaid } from './signupMail';
import type { SignupRow } from './signups';

// What the organiser does with a signup, from its event page or the overview.

/** Marks the deposit as received (or not); the first time, the person gets an email. */
export async function setPaid(origin: string, event: EventRow, s: SignupRow, paid: boolean) {
	db()
		.update(signups)
		.set({ paid, paidAt: paid ? new Date() : null })
		.where(eq(signups.id, s.id))
		.run();
	if (paid) await sendPaid(origin, event, s);
}

/** The deposit of a cancelled signup was sent back (or not). */
export function setRefunded(s: SignupRow, refunded: boolean) {
	db()
		.update(signups)
		.set({ refundedAt: refunded ? new Date() : null })
		.where(eq(signups.id, s.id))
		.run();
}

/** A reminder to each of these who is unfinished and hasn't had one. Returns how many were sent. */
export async function nudgeMany(origin: string, event: EventRow, rows: SignupRow[]) {
	let nudged = 0;
	for (const row of rows) {
		if (!(await sendNudge(origin, event, row))) continue;
		nudged++;
		// Resend allows a couple of requests per second.
		await Bun.sleep(600);
	}
	return nudged;
}
