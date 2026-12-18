import { and, eq, gt, isNotNull } from 'drizzle-orm';
import {
	bringFromForm,
	bringItems,
	couponOf,
	formatCode,
	getsDayBefore,
	newCheckinCode
} from '$lib/checkin';
import { fromLocalInput, toLocalInput } from '$lib/time';
import { db } from './db';
import { events, signups } from './db/schema';
import { siteEnv } from './env';
import type { EventRow } from './events';
import { alreadySent, sendMail } from './mail';
import { dayBeforeMail } from './mailTemplates';
import { signupLink } from './signupMail';
import { formOf, type SignupRow } from './signups';

// The day-before email (when, where, what to bring, check-in QR) and the codes it carries. A timer
// sends it at 10:00 (event time zone) the day before; admins can also send it by hand.

const SEND_HOUR = '10:00';

/** 10:00 on the calendar day before the event, in the event's time zone. */
export function dayBeforeAt(startsAt: Date): Date {
	const day = toLocalInput(startsAt).slice(0, 10);
	const prev = new Date(`${day}T00:00:00Z`);
	prev.setUTCDate(prev.getUTCDate() - 1);
	return fromLocalInput(`${prev.toISOString().slice(0, 10)}T${SEND_HOUR}`)!;
}

/** The event's "what to bring" lines ('' set by the admin: nothing; never set: from the form). */
export const bringOf = (e: EventRow) => bringItems(e.bring ?? bringFromForm(formOf(e)));

export const checkinUrl = (origin: string, code: string) => `${origin}/checkin/${code}`;
export const qrUrl = (origin: string, code: string) => `${origin}/checkin/${code}/qr.gif`;

/** The signup's check-in code, made on first use. */
export function ensureCheckinCode(s: SignupRow): string {
	if (s.checkinCode) return s.checkinCode;
	for (let i = 0; ; i++) {
		const code = newCheckinCode();
		try {
			db().update(signups).set({ checkinCode: code }).where(eq(signups.id, s.id)).run();
			s.checkinCode = code;
			return code;
		} catch (err) {
			// A clash on the unique code: try another (31^8 codes, so practically never).
			if (i >= 4) throw err;
		}
	}
}

export const hasDeposit = (e: EventRow) => e.depositAmount !== null;

/**
 * Gets the day-before email: a seat with nothing owed. A seat filled on the day doesn't: its own
 * email already had the ticket.
 */
const wantsDayBefore = (e: EventRow, s: SignupRow) =>
	getsDayBefore(s, hasDeposit(e)) && !s.filledAt;

/** Everyone who gets (or got) the day-before email. */
export const dayBeforeRecipients = (e: EventRow) =>
	db()
		.select()
		.from(signups)
		.where(eq(signups.eventId, e.id))
		.all()
		.filter((s) => wantsDayBefore(e, s));

/** Sends it to one signup unless they don't qualify or already got it. */
export async function sendDayBefore(origin: string, e: EventRow, s: SignupRow): Promise<boolean> {
	if (!wantsDayBefore(e, s) || alreadySent(s.id, 'daybefore')) return false;
	const code = ensureCheckinCode(s);
	const link = signupLink(origin, e, s);
	const coupon = couponOf(e.coupon, s);
	return sendMail({
		kind: 'daybefore',
		to: s.email,
		eventId: e.id,
		signupId: s.id,
		...dayBeforeMail(origin, e, {
			name: s.name,
			ticketLink: `${link}#ticket`,
			cancelLink: `${link}#cancel`,
			qrSrc: qrUrl(origin, code),
			code: formatCode(code),
			bring: bringOf(e),
			coupon: coupon.status === 'valid' ? coupon.text : null
		})
	});
}

/** Sends it to everyone who qualifies and hasn't had it. Returns how many were sent. */
export async function sendDayBeforeAll(origin: string, e: EventRow): Promise<number> {
	let sent = 0;
	for (const s of dayBeforeRecipients(e)) {
		if (!(await sendDayBefore(origin, e, s))) continue;
		sent++;
		// Resend allows a couple of requests per second.
		await Bun.sleep(600);
	}
	return sent;
}

/** A preview with this event's details (a real attendee's name if there is one). */
export function dayBeforePreview(origin: string, e: EventRow) {
	const s = dayBeforeRecipients(e)[0];
	const code = s ? ensureCheckinCode(s) : 'K7Q4M2AB';
	return dayBeforeMail(origin, e, {
		name: s?.name ?? 'Mina',
		ticketLink: `${origin}/events/${e.slug}/signup#ticket`,
		cancelLink: `${origin}/events/${e.slug}/signup#cancel`,
		qrSrc: s ? qrUrl(origin, code) : `${origin}/checkin/preview/qr.gif`,
		code: formatCode(code),
		bring: bringOf(e),
		// As a paid attendee would see it.
		coupon: e.coupon?.trim() || null
	});
}

// ----- the timer -----

/** Events whose day-before email is due now: switched on, published, starting later than now. */
function dueEvents(now: Date): EventRow[] {
	return db()
		.select()
		.from(events)
		.where(
			and(
				eq(events.published, true),
				eq(events.dayBeforeMail, true),
				isNotNull(events.startsAt),
				gt(events.startsAt, now)
			)
		)
		.all()
		.filter((e) => dayBeforeAt(e.startsAt!) <= now);
}

let running = false;

/** One pass: sends what is due. Late signups before the start get it on a later pass. */
export async function dayBeforeTick(origin: string, now = new Date()): Promise<number> {
	if (running) return 0;
	running = true;
	try {
		let sent = 0;
		for (const e of dueEvents(now)) sent += await sendDayBeforeAll(origin, e);
		return sent;
	} finally {
		running = false;
	}
}

/** Starts the timer (production only; needs ORIGIN for the links in the email). */
export function startDayBeforeTimer(everyMs = 5 * 60_000) {
	const origin = siteEnv.origin;
	if (!origin) {
		console.warn('[day-before] ORIGIN is not set: day-before emails are not sent automatically');
		return;
	}
	const run = () =>
		dayBeforeTick(origin)
			.then((n) => n && console.log(`[day-before] sent ${n}`))
			.catch((err) => console.error('[day-before] failed:', err));
	setTimeout(run, 30_000);
	setInterval(run, everyMs);
}
