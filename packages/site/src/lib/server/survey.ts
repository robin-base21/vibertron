import { and, asc, eq, ne } from 'drizzle-orm';
import { defaultSurveyText, surveyRecipients, type SurveyAudience } from '$lib/survey';
import { db } from './db';
import { emails, events, signups } from './db/schema';
import type { EventRow } from './events';
import { sendMail, sendMany } from './mail';
import { surveyMail } from './mailTemplates';

// The feedback survey email (rules in $lib/survey): each signup gets it once.

/** The organiser's words: their last ones for this event, else the standard text. */
export const surveyText = (e: EventRow) => e.surveyText ?? defaultSurveyText(e.name);

function sentTo(eventId: string): Set<string> {
	return new Set(
		db()
			.select({ id: emails.signupId })
			.from(emails)
			.where(
				and(eq(emails.eventId, eventId), eq(emails.kind, 'survey'), ne(emails.status, 'failed'))
			)
			.all()
			.map((r) => r.id!)
	);
}

const rowsOf = (eventId: string) =>
	db()
		.select()
		.from(signups)
		.where(eq(signups.eventId, eventId))
		.orderBy(asc(signups.createdAt))
		.all();

/** For the admin page: how many each audience would reach now, and how many already got it. */
export function surveyStatus(e: EventRow, now = new Date()) {
	const rows = rowsOf(e.id);
	const sent = sentTo(e.id);
	const count = (a: SurveyAudience) => surveyRecipients(rows, a, sent, now).send.length;
	return {
		url: e.surveyUrl ?? '',
		text: surveyText(e),
		left: { checkedin: count('checkedin'), seated: count('seated'), all: count('all') },
		sent: sent.size
	};
}

/** Keeps the link and words for next time. */
export function saveSurvey(e: EventRow, url: string, text: string) {
	db().update(events).set({ surveyUrl: url, surveyText: text }).where(eq(events.id, e.id)).run();
}

export async function sendSurvey(
	origin: string,
	e: EventRow,
	audience: SurveyAudience,
	o: { url: string; text: string },
	now = new Date()
): Promise<{ sent: number; failed: number }> {
	const { send } = surveyRecipients(rowsOf(e.id), audience, sentTo(e.id), now);
	return sendMany(
		send.map((s) => ({
			kind: 'survey' as const,
			to: s.email,
			eventId: e.id,
			signupId: s.id,
			...surveyMail(origin, e, { name: s.name, note: o.text, surveyUrl: o.url })
		}))
	);
}

export const surveySample = (origin: string, e: EventRow, o: { url: string; text: string }) =>
	surveyMail(origin, e, { name: 'Alex', note: o.text, surveyUrl: o.url });

export async function sendSurveyTest(
	origin: string,
	e: EventRow,
	o: { url: string; text: string },
	to: string
): Promise<boolean> {
	const mail = surveySample(origin, e, o);
	return sendMail({
		kind: 'surveytest',
		to,
		eventId: e.id,
		...mail,
		subject: `[Test] ${mail.subject}`
	});
}
