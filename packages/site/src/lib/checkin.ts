import type { SeatFields } from './seats';

// Day-before email and check-in at the door. The QR in the email holds a link to /checkin/<code>;
// the code is separate from the signup's resume token, which opens (and edits) the whole signup.

/**
 * Where a signup stands at the door. `ok`: a seat and nothing owed (they also get the day-before
 * email). The others are shown in amber or red; the admin can still check them in with a tap.
 */
export type CheckinStatus = 'ok' | 'unpaid' | 'unconfirmed' | 'waitlist' | 'cancelled';

export function checkinStatus(s: SeatFields, hasDeposit: boolean): CheckinStatus {
	if (s.cancelledAt) return 'cancelled';
	if (s.paid) return 'ok';
	if (s.waitlist) return 'waitlist';
	// Given a seat on the day: nothing owed, email confirmed or not.
	if (s.filledAt) return 'ok';
	if (!s.emailConfirmedAt) return 'unconfirmed';
	if (s.proofAt) return 'ok';
	if (hasDeposit) return 'unpaid';
	return s.completedAt || s.seatedAt ? 'ok' : 'unconfirmed';
}

/** Gets the day-before email: a seat, and with a deposit, paid or proof sent. */
export const getsDayBefore = (s: SeatFields, hasDeposit: boolean) =>
	checkinStatus(s, hasDeposit) === 'ok';

export const CHECKIN_LABEL: Record<CheckinStatus, string> = {
	ok: 'Has a seat',
	unpaid: 'Deposit not paid',
	unconfirmed: 'Signup not finished',
	waitlist: 'On the waitlist',
	cancelled: 'Cancelled'
};

// ----- coupons -----
// An event can give everyone whose deposit is marked paid one coupon ("1 free drink"). It is the
// same QR as the ticket: the coupon scanner uses it up. Filled seats paid nothing, so get none.

export interface CouponFields {
	paid: boolean;
	cancelledAt?: Date | null;
	filledAt?: Date | null;
	proofAt?: Date | null;
	couponUsedAt: Date | null;
}

/** Why someone has no coupon. `proof`: screenshot sent, not marked paid yet (the admin can). */
export type NoCoupon = 'off' | 'cancelled' | 'filled' | 'proof' | 'unpaid';

export type Coupon =
	| { status: 'valid'; text: string }
	| { status: 'used'; text: string; usedAt: Date }
	| { status: 'none'; why: NoCoupon };

export function couponOf(coupon: string | null | undefined, s: CouponFields): Coupon {
	const text = coupon?.trim();
	if (!text) return { status: 'none', why: 'off' };
	if (s.cancelledAt) return { status: 'none', why: 'cancelled' };
	if (!s.paid)
		return { status: 'none', why: s.filledAt ? 'filled' : s.proofAt ? 'proof' : 'unpaid' };
	return s.couponUsedAt
		? { status: 'used', text, usedAt: s.couponUsedAt }
		: { status: 'valid', text };
}

export const NO_COUPON_LABEL: Record<NoCoupon, string> = {
	off: 'This event has no coupons',
	cancelled: 'Signup cancelled',
	filled: 'Filled seat: no deposit paid',
	proof: 'Deposit screenshot sent, not marked paid yet',
	unpaid: 'Deposit not paid'
};

// No 0/O, 1/I/L: the code is also read aloud or typed at the door.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function newCheckinCode(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(8));
	return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** "K7Q4M2AB" -> "K7Q4-M2AB" */
export const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** A scanned QR (a check-in link) or a typed code -> the bare code, or null. */
export function codeFrom(input: string): string | null {
	const text = input.trim();
	const fromUrl = /\/checkin\/([A-Za-z0-9-]+)/.exec(text)?.[1];
	const code = (fromUrl ?? text).toUpperCase().replace(/[^A-Z0-9]/g, '');
	return code.length === 8 && [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

/**
 * "What to bring" from the signup form's before-you-come items ("I will bring a laptop and a
 * charger" -> "A laptop and a charger"): the starting text of an event's list.
 */
export function bringFromForm(form: { confirmations: { label: string }[] }): string {
	return form.confirmations
		.map((c) =>
			/^I(?: will|'ll|’ll) (bring|create|install|set up|prepare) (.+?)\.?$/i.exec(c.label.trim())
		)
		.filter((m) => !!m)
		.map(([, verb, rest]) => {
			const line = verb!.toLowerCase() === 'bring' ? rest! : `${verb} ${rest}`;
			return line[0]!.toUpperCase() + line.slice(1);
		})
		.join('\n');
}

/** The list as shown: one item per non-empty line. */
export const bringItems = (text: string | null | undefined) =>
	(text ?? '')
		.split('\n')
		.map((l) => l.replace(/^[-*•]\s*/, '').trim())
		.filter(Boolean);
