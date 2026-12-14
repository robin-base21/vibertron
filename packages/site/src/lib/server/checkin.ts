import { eq } from 'drizzle-orm';
import encodeQR from 'qr';
import { CHECKIN_LABEL, checkinStatus, formatCode, type CheckinStatus } from '$lib/checkin';
import { db } from './db';
import { events, signups } from './db/schema';
import { checkinUrl, ensureCheckinCode, hasDeposit } from './dayBefore';
import type { EventRow } from './events';
import type { SignupRow } from './signups';

// Checking people in at the door: by scanned code (QR link or typed) or from the admin list.

export interface Attendee {
	id: string;
	name: string;
	email: string;
	status: CheckinStatus;
	label: string;
	checkedInAt: Date | null;
}

export const attendeeOf = (e: EventRow, s: SignupRow): Attendee => {
	const status = checkinStatus(s, hasDeposit(e));
	return {
		id: s.id,
		name: s.name,
		email: s.email,
		status,
		label: CHECKIN_LABEL[status],
		checkedInAt: s.checkedInAt
	};
};

export function signupByCode(code: string): { signup: SignupRow; event: EventRow } | null {
	const row = db()
		.select({ signup: signups, event: events })
		.from(signups)
		.innerJoin(events, eq(events.id, signups.eventId))
		.where(eq(signups.checkinCode, code))
		.get();
	return row ?? null;
}

/** Marks them in (keeps the first time if scanned twice). `ok` signups only, unless forced. */
export function checkIn(e: EventRow, s: SignupRow, force: boolean): SignupRow {
	if (s.checkedInAt) return s;
	if (!force && checkinStatus(s, hasDeposit(e)) !== 'ok') return s;
	return db()
		.update(signups)
		.set({ checkedInAt: new Date() })
		.where(eq(signups.id, s.id))
		.returning()
		.get()!;
}

export const undoCheckIn = (s: SignupRow): SignupRow =>
	db().update(signups).set({ checkedInAt: null }).where(eq(signups.id, s.id)).returning().get()!;

/** What the attendee shows at the door: the code as a QR (SVG) and as text. */
export function ticketOf(origin: string, s: SignupRow) {
	const code = ensureCheckinCode(s);
	return {
		code: formatCode(code),
		svg: encodeQR(checkinUrl(origin, code), 'svg', { ecc: 'medium', border: 2, optimize: true })
	};
}
