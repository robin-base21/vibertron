import { eq } from 'drizzle-orm';
import { formatCode } from '$lib/checkin';
import { canFill, defaultFillTexts, planFill } from '$lib/fill';
import { seatsLeft, signupState } from '$lib/seats';
import { db } from './db';
import { signups } from './db/schema';
import { bringOf, ensureCheckinCode, qrUrl } from './dayBefore';
import type { EventRow } from './events';
import { sendMail } from './mail';
import { fillWaitMail, filledMail, type Rendered } from './mailTemplates';
import { signupLink } from './signupMail';
import type { SignupRow } from './signups';

// Filling the event on the day (rules in $lib/fill): the picked unfinished signups get the free
// seats in signup order, the rest the waitlist, and each gets an email with the organiser's words.

/** The organiser's words for each email: their last ones for this event, else the defaults. */
export function fillTexts(e: EventRow): { seat: string; wait: string } {
	const d = defaultFillTexts(e.depositAmount !== null);
	return { seat: e.fillSeatText ?? d.seat, wait: e.fillWaitText ?? d.wait };
}

/** Unfinished signups the organiser can fill seats with, earliest first. */
export const fillCandidates = (rows: SignupRow[], now: Date) =>
	rows
		.filter((s) => canFill(signupState(s, now)))
		.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

/**
 * Seats the picked signups (those still unfinished) in one transaction, so nobody else takes a
 * seat in between. Their own held seats count as free for them.
 */
export function fillSeats(
	e: EventRow,
	ids: string[],
	now = new Date()
): { seated: SignupRow[]; waitlisted: SignupRow[] } {
	return db().transaction((tx) => {
		const all = tx.select().from(signups).where(eq(signups.eventId, e.id)).all();
		const wanted = new Set(ids);
		const picked = all.filter((s) => wanted.has(s.id) && canFill(signupState(s, now)));
		const pickedIds = new Set(picked.map((s) => s.id));
		const free = seatsLeft(
			e.capacity,
			all.filter((s) => !pickedIds.has(s.id)),
			now
		);
		const plan = planFill(picked, free);
		const set = (s: SignupRow, values: Partial<SignupRow>) =>
			tx.update(signups).set(values).where(eq(signups.id, s.id)).returning().get()!;
		return {
			seated: plan.seat.map((s) => set(s, { filledAt: now, waitlist: false, holdUntil: null })),
			waitlisted: plan.wait.map((s) => set(s, { waitlist: true, holdUntil: null }))
		};
	});
}

function seatMail(origin: string, e: EventRow, s: SignupRow, note: string): Rendered {
	const code = ensureCheckinCode(s);
	const link = signupLink(origin, e, s);
	return filledMail(origin, e, {
		name: s.name,
		note,
		ticketLink: `${link}#ticket`,
		cancelLink: `${link}#cancel`,
		qrSrc: qrUrl(origin, code),
		code: formatCode(code),
		bring: bringOf(e)
	});
}

/** Emails everyone just filled. Returns how many emails went out. */
export async function sendFillMails(
	origin: string,
	e: EventRow,
	filled: { seated: SignupRow[]; waitlisted: SignupRow[] },
	texts: { seat: string; wait: string }
): Promise<number> {
	const mails = [
		...filled.seated.map((s) => ({
			kind: 'filled' as const,
			s,
			...seatMail(origin, e, s, texts.seat)
		})),
		...filled.waitlisted.map((s) => ({
			kind: 'fillwait' as const,
			s,
			...fillWaitMail(origin, e, {
				name: s.name,
				note: texts.wait,
				cancelLink: `${signupLink(origin, e, s)}#cancel`
			})
		}))
	];
	let sent = 0;
	for (const [i, { kind, s, subject, html, text }] of mails.entries()) {
		// Resend allows a couple of requests per second.
		if (i) await Bun.sleep(600);
		if (await sendMail({ kind, to: s.email, eventId: e.id, signupId: s.id, subject, html, text }))
			sent++;
	}
	return sent;
}

/** For the admin: either email with their text, for a sample person; the links open nobody's signup. */
export function fillPreview(
	origin: string,
	e: EventRow,
	kind: 'seat' | 'wait',
	note: string,
	name: string
): Rendered {
	const page = `${origin}/events/${e.slug}/signup`;
	return kind === 'seat'
		? filledMail(origin, e, {
				name,
				note,
				ticketLink: `${page}#ticket`,
				cancelLink: `${page}#cancel`,
				qrSrc: `${origin}/checkin/preview/qr.gif`,
				code: formatCode('K7Q4M2AB'),
				bring: bringOf(e)
			})
		: fillWaitMail(origin, e, { name, note, cancelLink: `${page}#cancel` });
}
