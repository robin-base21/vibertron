import { and, eq, isNull } from 'drizzle-orm';
import encodeQR from 'qr';
import {
	CHECKIN_LABEL,
	NO_COUPON_LABEL,
	checkinStatus,
	couponOf,
	formatCode,
	type CheckinStatus,
	type Coupon
} from '$lib/checkin';
import { db } from './db';
import { events, signups } from './db/schema';
import { checkinUrl, ensureCheckinCode, hasDeposit } from './dayBefore';
import type { EventRow } from './events';
import type { SignupRow } from './signups';

// Checking people in at the door: by scanned code (QR link or typed) or from the admin list. The
// same code also uses up the coupon of a paid deposit (the coupon scanner).

export interface Attendee {
	id: string;
	name: string;
	email: string;
	status: CheckinStatus;
	label: string;
	checkedInAt: Date | null;
	coupon: Coupon;
	/** Why there is no coupon, in words ('' when there is one). */
	couponLabel: string;
}

export const attendeeOf = (e: EventRow, s: SignupRow): Attendee => {
	const status = checkinStatus(s, hasDeposit(e));
	const coupon = couponOf(e.coupon, s);
	return {
		id: s.id,
		name: s.name,
		email: s.email,
		status,
		label: CHECKIN_LABEL[status],
		checkedInAt: s.checkedInAt,
		coupon,
		couponLabel: coupon.status === 'none' ? NO_COUPON_LABEL[coupon.why] : ''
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

/**
 * Marks them in (keeps the first time if scanned twice). `ok` signups only, unless forced. Someone
 * from the waitlist let in anyway now has a filled seat (no deposit, no coupon).
 */
export function checkIn(e: EventRow, s: SignupRow, force: boolean): SignupRow {
	if (s.checkedInAt) return s;
	const status = checkinStatus(s, hasDeposit(e));
	if (!force && status !== 'ok') return s;
	const now = new Date();
	return db()
		.update(signups)
		.set({
			checkedInAt: now,
			...(status === 'waitlist' ? { waitlist: false, holdUntil: null, filledAt: now } : {})
		})
		.where(eq(signups.id, s.id))
		.returning()
		.get()!;
}

/**
 * Uses up their coupon. `used`: it was valid and is used now; otherwise nothing changes and the
 * coupon says why (already used, or none). With `markPaid`, a deposit screenshot that wasn't
 * marked paid yet is marked first (the admin checked it at the door).
 */
export function useCoupon(
	e: EventRow,
	s: SignupRow,
	markPaid = false
): { used: boolean; signup: SignupRow } {
	const coupon = couponOf(e.coupon, s);
	const payNow = markPaid && coupon.status === 'none' && coupon.why === 'proof';
	if (coupon.status !== 'valid' && !payNow) return { used: false, signup: s };
	const now = new Date();
	// Only while unused, so two scanners can't both use it.
	const row = db()
		.update(signups)
		.set({ couponUsedAt: now, ...(payNow ? { paid: true, paidAt: now } : {}) })
		.where(and(eq(signups.id, s.id), isNull(signups.couponUsedAt)))
		.returning()
		.get();
	if (row) return { used: true, signup: row };
	return {
		used: false,
		signup: db().select().from(signups).where(eq(signups.id, s.id)).get() ?? s
	};
}

/** A coupon used by mistake is valid again. */
export const undoCoupon = (s: SignupRow): SignupRow =>
	db().update(signups).set({ couponUsedAt: null }).where(eq(signups.id, s.id)).returning().get()!;

export const undoCheckIn = (s: SignupRow): SignupRow =>
	db().update(signups).set({ checkedInAt: null }).where(eq(signups.id, s.id)).returning().get()!;

/** What the attendee shows at the door: the code as a QR (SVG) and as text, and their coupon. */
export function ticketOf(origin: string, e: EventRow, s: SignupRow) {
	const code = ensureCheckinCode(s);
	const coupon = couponOf(e.coupon, s);
	return {
		code: formatCode(code),
		svg: encodeQR(checkinUrl(origin, code), 'svg', { ecc: 'medium', border: 2, optimize: true }),
		/** Only someone who has (or had) one sees it. */
		coupon: coupon.status === 'none' ? null : coupon
	};
}
