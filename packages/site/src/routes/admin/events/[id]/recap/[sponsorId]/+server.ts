import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { events } from '$lib/server/db/schema';
import { sponsorRecap } from '$lib/server/sponsorRecap';
import type { RequestHandler } from './$types';

/** Preview of a sponsor's recap email (admin only, see hooks). */
export const GET: RequestHandler = async ({ params, url }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	if (!event) error(404, 'Event not found');
	const recap = await sponsorRecap(url.origin, event, params.sponsorId);
	if (!recap) error(404, 'Not a sponsor of this event');
	return json(recap);
};
