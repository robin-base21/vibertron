import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { INVITE_NOTE_MAX } from '$lib/contacts';
import { inviteSample } from '$lib/server/contacts';
import { db } from '$lib/server/db';
import { events } from '$lib/server/db/schema';
import { previewPage } from '$lib/server/mailTemplates';
import type { RequestHandler } from './$types';

/** Preview of the invite for a list (?list=) with the organiser's text (?note=). */
export const GET: RequestHandler = ({ params, url }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	const note = (url.searchParams.get('note') ?? '').trim().slice(0, INVITE_NOTE_MAX);
	// "#": the preview's unsubscribe link belongs to nobody.
	const mail =
		event && inviteSample(url.origin, event, url.searchParams.get('list') ?? '', note, '#');
	if (!mail) error(404, 'Pick a list first');
	return previewPage(mail);
};
