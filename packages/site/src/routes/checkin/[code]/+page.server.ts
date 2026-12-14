import { error, fail } from '@sveltejs/kit';
import { codeFrom } from '$lib/checkin';
import { isAdmin } from '$lib/server/admin';
import { attendeeOf, checkIn, signupByCode, ticketOf, undoCheckIn } from '$lib/server/checkin';
import type { Actions, PageServerLoad } from './$types';

// What the check-in QR opens. An admin (scanning with the phone's own camera) gets the person and a
// check-in button; anyone else sees the ticket.

function find(raw: string) {
	const code = codeFrom(raw);
	const found = code ? signupByCode(code) : null;
	if (!found) error(404, 'This check-in code isn’t valid');
	return found;
}

export const load: PageServerLoad = ({ params, cookies, url }) => {
	const { signup, event } = find(params.code);
	const base = {
		event: { id: event.id, name: event.name, startsAt: event.startsAt, venue: event.venue }
	};
	if (isAdmin(cookies))
		return { ...base, admin: true as const, attendee: attendeeOf(event, signup) };
	return {
		...base,
		admin: false as const,
		name: signup.name,
		ticket: ticketOf(url.origin, signup)
	};
};

export const actions: Actions = {
	checkin: async ({ params, cookies, request }) => {
		if (!isAdmin(cookies)) return fail(403, { error: 'Sign in as an admin to check people in' });
		const { signup, event } = find(params.code);
		const force = (await request.formData()).get('force') === '1';
		checkIn(event, signup, force);
		return { error: null };
	},
	undo: ({ params, cookies }) => {
		if (!isAdmin(cookies)) return fail(403, { error: 'Sign in as an admin to check people in' });
		undoCheckIn(find(params.code).signup);
		return { error: null };
	}
};
