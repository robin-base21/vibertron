import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { events, signups } from '$lib/server/db/schema';
import { attendeeOf } from '$lib/server/checkin';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	if (!event) error(404, 'Event not found');
	const people = db()
		.select()
		.from(signups)
		.where(eq(signups.eventId, event.id))
		.all()
		.map((s) => attendeeOf(event, s))
		// Cancelled signups only matter when someone shows up with an old ticket: the scan says so.
		.filter((a) => a.status !== 'cancelled')
		.sort((a, b) => a.name.localeCompare(b.name));
	return {
		event: {
			id: event.id,
			name: event.name,
			startsAt: event.startsAt,
			/** The coupon of a paid deposit; null: no coupon scanner. */
			coupon: event.coupon?.trim() || null
		},
		people
	};
};
