import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { CONTACTS_MAX, type Contact, type InviteState } from '$lib/contacts';
import { unsubscribeUrl } from './announce';
import { db } from './db';
import { contactLists, contacts, emails, events, optOuts, signups } from './db/schema';
import type { EventRow } from './events';
import { sendMail, sendMany } from './mail';
import { inviteMail } from './mailTemplates';

// Email lists from outside the site (people from earlier events who agreed to hear about new ones),
// and the invites to events sent to them: one per person and event.

export type ContactList = typeof contactLists.$inferSelect;

export const listById = (id: string): ContactList | null =>
	db().select().from(contactLists).where(eq(contactLists.id, id)).get() ?? null;

const optedOut = () =>
	new Set(
		db()
			.select({ email: optOuts.email })
			.from(optOuts)
			.all()
			.map((r) => r.email)
	);

export const peopleOf = (listId: string) =>
	db()
		.select()
		.from(contacts)
		.where(eq(contacts.listId, listId))
		.orderBy(asc(contacts.email))
		.all();

export const createList = (name: string, reason: string): ContactList =>
	db().insert(contactLists).values({ id: crypto.randomUUID(), name, reason }).returning().get();

/** Adds people to a list. Those who unsubscribed stay out; known ones only get a missing name. */
export function addPeople(listId: string, people: Contact[]) {
	const out = optedOut();
	return db().transaction((tx) => {
		const known = new Map(
			tx
				.select()
				.from(contacts)
				.where(eq(contacts.listId, listId))
				.all()
				.map((c) => [c.email, c])
		);
		const result = { added: 0, already: 0, unsubscribed: 0 };
		for (const p of people) {
			const old = known.get(p.email);
			if (out.has(p.email)) result.unsubscribed++;
			else if (old) {
				result.already++;
				if (!old.name && p.name)
					tx.update(contacts)
						.set({ name: p.name })
						.where(and(eq(contacts.listId, listId), eq(contacts.email, p.email)))
						.run();
			} else {
				if (known.size + result.added >= CONTACTS_MAX)
					throw new Error(`A list holds at most ${CONTACTS_MAX} people`);
				tx.insert(contacts).values({ listId, email: p.email, name: p.name }).run();
				result.added++;
			}
		}
		return result;
	});
}

// ----- invites -----

/** Who signed up for the event, and who was already emailed about it (invite or announcement). */
function eventState(eventId: string): (email: string) => InviteState {
	const out = optedOut();
	const signedUp = new Set(
		db()
			.select({ email: signups.email })
			.from(signups)
			.where(eq(signups.eventId, eventId))
			.all()
			.map((r) => r.email.toLowerCase())
	);
	const emailed = new Set(
		db()
			.select({ to: emails.to })
			.from(emails)
			.where(
				and(
					eq(emails.eventId, eventId),
					inArray(emails.kind, ['invite', 'announce']),
					ne(emails.status, 'failed')
				)
			)
			.all()
			.map((r) => r.to.toLowerCase())
	);
	return (email) =>
		signedUp.has(email)
			? 'signedup'
			: out.has(email)
				? 'unsubscribed'
				: emailed.has(email)
					? 'invited'
					: 'ready';
}

/** Every list with where its people stand for this event. */
export function listsForEvent(eventId: string) {
	const state = eventState(eventId);
	const people = db().select().from(contacts).all();
	return db()
		.select()
		.from(contactLists)
		.orderBy(desc(contactLists.createdAt))
		.all()
		.map((l) => ({
			id: l.id,
			name: l.name,
			people: people
				.filter((c) => c.listId === l.id)
				.map((c) => ({ email: c.email, state: state(c.email) }))
		}));
}

/** Published, signup open and not over: an invite makes sense. */
export const canInvite = (e: EventRow, now = new Date()) =>
	e.published && e.signupOpen && (!e.startsAt || e.startsAt > now);

/** Events with invites going out right now, so a second click can't send them twice. */
const sending = new Set<string>();

/** Invites everyone on these lists who isn't signed up, unsubscribed or emailed already. */
export async function sendInvites(
	origin: string,
	event: EventRow,
	listIds: string[],
	note: string
) {
	if (sending.has(event.id)) throw new Error('These invites are being sent right now');
	sending.add(event.id);
	try {
		const state = eventState(event.id);
		const people = new Map<string, { name: string | null; reason: string }>();
		for (const id of listIds) {
			const list = listById(id);
			if (!list) continue;
			for (const p of peopleOf(id))
				if (state(p.email) === 'ready' && !people.has(p.email))
					people.set(p.email, { name: p.name, reason: list.reason });
		}
		return await sendMany(
			[...people].map(([to, p]) => {
				const unsubscribe = unsubscribeUrl(origin, to);
				return {
					kind: 'invite' as const,
					to,
					eventId: event.id,
					headers: { 'List-Unsubscribe': `<${unsubscribe}>` },
					...inviteMail(origin, event, { ...p, note, unsubscribe })
				};
			})
		);
	} finally {
		sending.delete(event.id);
	}
}

/** The invite as someone on this list would get it; null without such a list. */
export function inviteSample(
	origin: string,
	event: EventRow,
	listId: string,
	note: string,
	unsubscribe: string
) {
	const list = listById(listId);
	if (!list) return null;
	const name = peopleOf(listId).find((p) => p.name)?.name ?? null;
	return inviteMail(origin, event, { name, reason: list.reason, note, unsubscribe });
}

/** A test copy to the organiser. It doesn't count as their invite. */
export async function sendInviteTest(
	origin: string,
	event: EventRow,
	listId: string,
	note: string,
	to: string
): Promise<boolean> {
	const mail = inviteSample(origin, event, listId, note, unsubscribeUrl(origin, to));
	if (!mail) return false;
	return sendMail({
		kind: 'invitetest',
		to,
		eventId: event.id,
		...mail,
		subject: `[Test] ${mail.subject}`
	});
}

/** What a list brought: per event, how many of its people were invited and signed up. */
export function listResults(listId: string) {
	const rows = db()
		.selectDistinct({
			id: events.id,
			name: events.name,
			startsAt: events.startsAt,
			email: contacts.email,
			signup: signups.id
		})
		.from(contacts)
		.innerJoin(
			emails,
			and(eq(emails.to, contacts.email), eq(emails.kind, 'invite'), ne(emails.status, 'failed'))
		)
		.innerJoin(events, eq(events.id, emails.eventId))
		.leftJoin(signups, and(eq(signups.eventId, events.id), eq(signups.email, contacts.email)))
		.where(eq(contacts.listId, listId))
		.orderBy(desc(events.startsAt))
		.all();
	const byEvent = new Map<
		string,
		{ id: string; name: string; invited: number; signedUp: number }
	>();
	for (const r of rows) {
		const e = byEvent.get(r.id) ?? { id: r.id, name: r.name, invited: 0, signedUp: 0 };
		e.invited++;
		if (r.signup) e.signedUp++;
		byEvent.set(r.id, e);
	}
	return [...byEvent.values()];
}

/** The same for one event, over all lists. */
export function inviteResults(eventId: string) {
	const rows = db()
		.selectDistinct({ to: emails.to, signup: signups.id })
		.from(emails)
		.leftJoin(signups, and(eq(signups.eventId, emails.eventId), eq(signups.email, emails.to)))
		.where(and(eq(emails.eventId, eventId), eq(emails.kind, 'invite'), ne(emails.status, 'failed')))
		.all();
	return { invited: rows.length, signedUp: rows.filter((r) => r.signup).length };
}

export const unsubscribedEmails = optedOut;
