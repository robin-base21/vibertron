import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { events } from '$lib/server/db/schema';
import { dayBeforePreview } from '$lib/server/dayBefore';
import type { RequestHandler } from './$types';

/** Preview of this event's day-before email, as it would go out now. */
export const GET: RequestHandler = ({ params, url }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	if (!event) error(404, 'Event not found');
	return new Response(dayBeforePreview(url.origin, event).html, {
		headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
	});
};
