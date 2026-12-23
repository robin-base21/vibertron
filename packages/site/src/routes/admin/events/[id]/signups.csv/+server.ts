import { error } from '@sveltejs/kit';
import { and, asc, eq, ne } from 'drizzle-orm';
import { couponOf } from '$lib/checkin';
import { STATE_LABEL, holdsSeat, signupState } from '$lib/seats';
import { answerText } from '$lib/signupForm';
import { csvResponse, toCsv } from '$lib/server/csv';
import { db } from '$lib/server/db';
import { emails, events, signups } from '$lib/server/db/schema';
import { formOf, parseAnswers } from '$lib/server/signups';
import type { RequestHandler } from './$types';

/**
 * One row per signup: where they stand, check-in and coupon, the survey email, then one column per
 * question and confirmation.
 */
export const GET: RequestHandler = ({ params }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	if (!event) error(404, 'Event not found');
	const form = formOf(event);
	const rows = db()
		.select()
		.from(signups)
		.where(eq(signups.eventId, event.id))
		.orderBy(asc(signups.createdAt))
		.all();
	const iso = (d: Date | null) => (d ? d.toISOString() : null);
	const yes = (b: boolean) => (b ? 'yes' : 'no');
	const now = new Date();
	const surveyed = new Map(
		db()
			.select({ id: emails.signupId, at: emails.createdAt })
			.from(emails)
			.where(
				and(eq(emails.eventId, event.id), eq(emails.kind, 'survey'), ne(emails.status, 'failed'))
			)
			.all()
			.map((r) => [r.id, r.at])
	);
	return csvResponse(
		toCsv([
			[
				'name',
				'email',
				'phone',
				'status',
				'signed_up_at',
				'email_confirmed',
				'has_seat',
				'waitlist',
				'filled_at',
				'paid',
				'paid_at',
				'deposit_screenshot_at',
				'checked_in',
				'checked_in_at',
				'coupon',
				'coupon_used',
				'coupon_used_at',
				'cancelled_at',
				'refund_due',
				'refunded_at',
				'survey_sent_at',
				...form.about.map((q) => q.label),
				...form.confirmations.map((c) => c.title),
				'email_next_signup'
			],
			...rows.map((s) => {
				const answers = parseAnswers(s);
				const coupon = couponOf(event.coupon, s);
				return [
					s.name,
					s.email,
					s.phone,
					STATE_LABEL[signupState(s, now)],
					iso(s.createdAt),
					yes(!!s.emailConfirmedAt),
					yes(holdsSeat(s, now)),
					yes(s.waitlist),
					iso(s.filledAt),
					yes(s.paid),
					iso(s.paidAt),
					iso(s.proofAt),
					yes(!!s.checkedInAt),
					iso(s.checkedInAt),
					coupon.status === 'none' ? 'no' : 'yes',
					yes(coupon.status === 'used'),
					iso(s.couponUsedAt),
					iso(s.cancelledAt),
					s.refundDue === null ? '' : yes(s.refundDue),
					iso(s.refundedAt),
					iso(surveyed.get(s.id) ?? null),
					...form.about.map((q) => answerText(answers[q.id])),
					...form.confirmations.map((c) => (answers[c.id] === 'yes' ? 'yes' : '')),
					s.newsletter === null ? '' : s.newsletter
				];
			})
		]),
		`${event.slug}-signups.csv`
	);
};
