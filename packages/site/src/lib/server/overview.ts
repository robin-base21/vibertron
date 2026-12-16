import { and, desc, eq, gt, isNotNull, isNull, ne, or } from 'drizzle-orm';
import { checkinStatus } from '$lib/checkin';
import { topicLabel } from '$lib/contact';
import { canNudge, nudgeReason } from '$lib/nudge';
import {
	REMIND_AFTER_MS,
	STALE_MS,
	daysUntil,
	stillUseful,
	undelivered,
	waitingLine
} from '$lib/overview';
import { holdsSeat, seatsLeft } from '$lib/seats';
import { TIME_ZONE } from '$lib/time';
import { unsubscribeUrl } from './announce';
import { dayBeforeAt } from './dayBefore';
import { db } from './db';
import { emails, events, messages, signups, subscribers } from './db/schema';
import { siteEnv } from './env';
import { upcomingEvents, type EventRow } from './events';
import { sendMail, type MailKind } from './mail';
import { eventSignups, type SignupRow } from './signups';

// The admin start page: what needs the organiser, the next event, and what happened lately.

const isAhead = (e: EventRow, now: Date) => !e.startsAt || e.startsAt > now;
const notStale = (e: EventRow, now: Date) =>
	!e.startsAt || e.startsAt.getTime() > now.getTime() - STALE_MS;

/** Signups to leave alone: already reminded, or emailed only just now (e.g. given a seat). */
function remindedOrBusy(now: Date) {
	const recent = new Date(now.getTime() - REMIND_AFTER_MS);
	return new Set(
		db()
			.select({ id: emails.signupId })
			.from(emails)
			.where(
				and(ne(emails.status, 'failed'), or(eq(emails.kind, 'nudge'), gt(emails.createdAt, recent)))
			)
			.all()
			.map((r) => r.id)
	);
}

/** Unfinished signups to remind: not reminded yet, and not started only just now. */
export function toRemind(
	e: EventRow,
	rows = eventSignups(e.id),
	now = new Date(),
	skip = remindedOrBusy(now)
): SignupRow[] {
	if (!canNudge(e, now)) return [];
	return rows.filter(
		(s) =>
			nudgeReason(s, e.depositAmount !== null) &&
			!skip.has(s.id) &&
			s.createdAt.getTime() < now.getTime() - REMIND_AFTER_MS
	);
}

/** The free seats of an event and who is waiting for them, first come first. */
export function freeSeats(e: EventRow, rows = eventSignups(e.id), now = new Date()) {
	const free = isAhead(e, now) ? (seatsLeft(e.capacity, rows, now) ?? 0) : 0;
	return { free, line: waitingLine(rows) };
}

/** Failed emails worth sending again, newest first. */
export function failedMails(now = new Date()) {
	const rows = db()
		.select({
			id: emails.id,
			kind: emails.kind,
			to: emails.to,
			subject: emails.subject,
			status: emails.status,
			error: emails.error,
			eventId: emails.eventId,
			signupId: emails.signupId,
			createdAt: emails.createdAt,
			event: events,
			signup: signups,
			subscribed: subscribers.email
		})
		.from(emails)
		.leftJoin(events, eq(events.id, emails.eventId))
		.leftJoin(signups, eq(signups.id, emails.signupId))
		.leftJoin(subscribers, eq(subscribers.email, emails.to))
		.where(gt(emails.createdAt, new Date(now.getTime() - STALE_MS)))
		.all();
	return undelivered(rows).filter(
		(m) =>
			stillUseful(m.kind, m.event, m.signup, now) &&
			// Unsubscribed in the meantime: no more announcements.
			(m.kind !== 'announce' || m.subscribed)
	);
}

/** Sends a failed email again as it was. Null: it isn't waiting any more. */
export async function resendMail(origin: string, id: string): Promise<boolean | null> {
	const failed = failedMails().find((m) => m.id === id);
	const row = failed && db().select().from(emails).where(eq(emails.id, id)).get();
	if (!row) return null;
	return sendMail({
		kind: row.kind as MailKind,
		to: row.to,
		subject: row.subject,
		html: row.html,
		text: row.text,
		eventId: row.eventId,
		signupId: row.signupId,
		...(row.kind === 'announce'
			? { headers: { 'List-Unsubscribe': `<${unsubscribeUrl(origin, row.to)}>` } }
			: {}),
		...(row.kind === 'recap' && siteEnv.adminEmail ? { replyTo: siteEnv.adminEmail } : {})
	});
}

export function needsYou(now = new Date()) {
	const d = db();
	const rows = d
		.select({ e: events, s: signups })
		.from(signups)
		.innerJoin(events, eq(events.id, signups.eventId))
		.all();
	const person = ({ e, s }: { e: EventRow; s: SignupRow }) => ({
		id: s.id,
		name: s.name,
		email: s.email,
		eventId: e.id,
		eventName: e.name,
		amount: e.depositAmount
	});
	const byEvent = new Map<string, { e: EventRow; rows: SignupRow[] }>();
	for (const { e, s } of rows) {
		const group = byEvent.get(e.id) ?? { e, rows: [] };
		group.rows.push(s);
		byEvent.set(e.id, group);
	}
	const skip = remindedOrBusy(now);
	return {
		/** Payment screenshots to check, longest waiting first. */
		deposits: rows
			.filter(
				({ e, s }) => s.proofRef && s.proofAt && !s.paid && !s.cancelledAt && notStale(e, now)
			)
			.sort((a, b) => a.s.proofAt!.getTime() - b.s.proofAt!.getTime())
			.map((r) => ({ ...person(r), at: r.s.proofAt! })),
		messages: d
			.select()
			.from(messages)
			.where(isNull(messages.handledAt))
			.orderBy(messages.createdAt)
			.all()
			.map((m) => ({
				id: m.id,
				name: m.name,
				email: m.email,
				topic: topicLabel(m.topic),
				message: m.message,
				at: m.createdAt
			})),
		refunds: rows
			.filter(({ s }) => s.cancelledAt && s.refundDue === true && !s.refundedAt)
			.sort((a, b) => a.s.cancelledAt!.getTime() - b.s.cancelledAt!.getTime())
			.map((r) => ({ ...person(r), at: r.s.cancelledAt! })),
		/** One line per event: the next person in the waitlist. */
		seats: [...byEvent.values()].flatMap(({ e, rows }) => {
			const { free, line } = freeSeats(e, rows, now);
			const next = line[0];
			return free && next
				? [{ ...person({ e, s: next }), free, waiting: line.length, at: next.createdAt }]
				: [];
		}),
		reminders: [...byEvent.values()].flatMap(({ e, rows }) => {
			const people = toRemind(e, rows, now, skip);
			return people.length
				? [
						{
							id: e.id,
							eventName: e.name,
							count: people.length,
							names: people.map((s) => s.name),
							firstId: people[0]!.id
						}
					]
				: [];
		}),
		failed: failedMails(now).map((m) => ({
			id: m.id,
			kind: m.kind,
			to: m.to,
			subject: m.subject,
			error: m.error,
			eventName: m.event?.name ?? null,
			at: m.createdAt
		}))
	};
}

/** The next published event (today's included), or null. */
export function nextEvent(now = new Date()) {
	const ahead = upcomingEvents().filter(
		(e) => !e.startsAt || daysUntil(e.startsAt, now, TIME_ZONE) >= 0
	);
	// A dated event goes before one whose date isn't set yet.
	const e = ahead.find((x) => x.startsAt) ?? ahead[0];
	if (!e) return null;
	const rows = eventSignups(e.id);
	const active = rows.filter((s) => !s.cancelledAt);
	const weekAgo = now.getTime() - 7 * 86_400_000;
	const hasDeposit = e.depositAmount !== null;
	return {
		id: e.id,
		name: e.name,
		startsAt: e.startsAt,
		venue: e.venue,
		days: e.startsAt ? daysUntil(e.startsAt, now, TIME_ZONE) : null,
		capacity: e.capacity,
		seated: active.filter((s) => holdsSeat(s, now)).length,
		/** Null: no deposit, so nobody pays. */
		paid: hasDeposit ? active.filter((s) => s.paid).length : null,
		waitlist: active.filter((s) => s.waitlist && !s.paid).length,
		lastWeek: active.filter((s) => s.createdAt.getTime() > weekAgo).length,
		checkedIn: active.filter((s) => s.checkedInAt).length,
		expected: active.filter((s) => s.checkedInAt || checkinStatus(s, hasDeposit) === 'ok').length,
		dayBefore: {
			enabled: e.dayBeforeMail,
			at: e.startsAt ? dayBeforeAt(e.startsAt) : null
		}
	};
}

export type ActivityGroup = 'signups' | 'messages' | 'subscribers';

export interface Activity {
	key: string;
	group: ActivityGroup;
	at: Date;
	who: string;
	/** Follows the name: "signed up for", "sent a message: Sponsoring or hosting". */
	what: string;
	eventName: string | null;
	href: string;
}

/** Per group, so a filter never comes up short because another group was busier. */
const PER_GROUP = 60;

/** What happened lately, newest first. */
export function activity(): Activity[] {
	const d = db();
	const steps = [
		{ col: signups.createdAt, what: () => 'signed up for' },
		{ col: signups.proofAt, what: () => 'sent a payment screenshot for' },
		{ col: signups.paidAt, what: () => 'was marked paid for' },
		{
			col: signups.cancelledAt,
			what: (s: SignupRow) =>
				s.refundDue === true
					? `cancelled (${s.refundedAt ? 'refunded' : 'refund due'}) ·`
					: s.refundDue === null && (s.paid || s.proofAt) && !s.refundedAt
						? 'cancelled (had paid: decide about the refund) ·'
						: 'cancelled ·'
		}
	];
	const fromSignups = steps.flatMap(({ col, what }, i) =>
		d
			.select({ s: signups, e: { id: events.id, name: events.name }, at: col })
			.from(signups)
			.innerJoin(events, eq(events.id, signups.eventId))
			.where(isNotNull(col))
			.orderBy(desc(col))
			.limit(PER_GROUP)
			.all()
			.map(({ s, e, at }): Activity => ({
				key: `s${i}-${s.id}`,
				group: 'signups',
				at: at!,
				who: s.name,
				what: what(s),
				eventName: e.name,
				href: `/admin/events/${e.id}?tab=signups`
			}))
	);
	const newest = (a: Activity, b: Activity) => b.at.getTime() - a.at.getTime();
	return [
		...fromSignups.sort(newest).slice(0, PER_GROUP),
		...d
			.select()
			.from(messages)
			.orderBy(desc(messages.createdAt))
			.limit(PER_GROUP)
			.all()
			.map((m): Activity => ({
				key: `m-${m.id}`,
				group: 'messages',
				at: m.createdAt,
				who: m.name,
				what: `sent a message: ${topicLabel(m.topic)}`,
				eventName: null,
				href: '/admin/messages'
			})),
		...d
			.select()
			.from(subscribers)
			.orderBy(desc(subscribers.consentAt))
			.limit(PER_GROUP)
			.all()
			.map((s): Activity => ({
				key: `n-${s.email}`,
				group: 'subscribers',
				at: s.consentAt,
				who: s.email,
				what: s.source.startsWith('signup:')
					? 'joined the newsletter while signing up'
					: 'joined the newsletter',
				eventName: null,
				href: '/admin/subscribers'
			}))
	].sort(newest);
}
