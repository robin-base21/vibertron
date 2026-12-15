import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { events, signups } from '$lib/server/db/schema';
import { setHandled } from '$lib/server/messages';
import {
	activity,
	freeSeats,
	needsYou,
	nextEvent,
	resendMail,
	toRemind
} from '$lib/server/overview';
import { nudgeMany, setPaid, setRefunded } from '$lib/server/signupAdmin';
import { sendPromoted } from '$lib/server/signupMail';
import { promote } from '$lib/server/signups';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const now = new Date();
	return { now, needs: needsYou(now), next: nextEvent(now), activity: activity() };
};

const idOf = async (request: Request) => String((await request.formData()).get('id') ?? '');

const signupWithEvent = async (request: Request) =>
	db()
		.select({ event: events, signup: signups })
		.from(signups)
		.innerJoin(events, eq(events.id, signups.eventId))
		.where(eq(signups.id, await idOf(request)))
		.get();

/** Someone else (or another tab) was faster, or the person changed something: nothing is done. */
const outdated = () =>
	fail(409, { error: 'That changed in the meantime. The list is up to date now.' });

// Unlike the toggles on the event page, each action only goes one way: pressing it twice is harmless.
export const actions: Actions = {
	paid: async ({ request, url }) => {
		const row = await signupWithEvent(request);
		if (!row || row.signup.paid || row.signup.cancelledAt) return outdated();
		await setPaid(url.origin, row.event, row.signup, true);
		return { done: `${row.signup.name} is marked paid.` };
	},
	refunded: async ({ request }) => {
		const row = await signupWithEvent(request);
		if (!row?.signup.cancelledAt || row.signup.refundedAt) return outdated();
		setRefunded(row.signup, true);
		return { done: `The refund to ${row.signup.name} is marked as sent.` };
	},
	/** The seat goes to the person shown, if they are still next and it is still free. */
	seat: async ({ request, url }) => {
		const row = await signupWithEvent(request);
		if (!row) return outdated();
		const { free, line } = freeSeats(row.event);
		if (!free || line[0]?.id !== row.signup.id) return outdated();
		await sendPromoted(url.origin, row.event, promote(row.event, row.signup));
		return { done: `${row.signup.name} has the seat.` };
	},
	remind: async ({ request, url }) => {
		const event = db()
			.select()
			.from(events)
			.where(eq(events.id, await idOf(request)))
			.get();
		const people = event ? toRemind(event) : [];
		if (!event || !people.length) return outdated();
		const sent = await nudgeMany(url.origin, event, people);
		return sent
			? { done: `${sent} ${sent === 1 ? 'reminder' : 'reminders'} sent.` }
			: fail(502, { error: 'No reminder went out: the emails failed (see Emails).' });
	},
	handled: async ({ request }) => {
		setHandled(await idOf(request), true);
		return { done: 'Message marked as done.' };
	},
	resend: async ({ request, url }) => {
		const ok = await resendMail(url.origin, await idOf(request));
		if (ok === null) return outdated();
		return ok ? { done: 'Email sent.' } : fail(502, { error: 'The email failed again.' });
	}
};
