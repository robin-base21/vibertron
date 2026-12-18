import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { FILL_TEXT_MAX } from '$lib/fill';
import { db } from '$lib/server/db';
import { events } from '$lib/server/db/schema';
import { fillCandidates, fillPreview } from '$lib/server/fill';
import { previewPage } from '$lib/server/mailTemplates';
import { eventSignups } from '$lib/server/signups';
import type { RequestHandler } from './$types';

/** Preview of a "fill the event" email (?kind=seat|wait) with the organiser's text (?note=). */
export const GET: RequestHandler = ({ params, url }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	if (!event) error(404, 'Event not found');
	const kind = url.searchParams.get('kind') === 'wait' ? 'wait' : 'seat';
	const note = (url.searchParams.get('note') ?? '').trim().slice(0, FILL_TEXT_MAX);
	const name = fillCandidates(eventSignups(event.id), new Date())[0]?.name ?? 'Mina';
	return previewPage(fillPreview(url.origin, event, kind, note, name));
};
