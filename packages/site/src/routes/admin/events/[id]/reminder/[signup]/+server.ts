import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { events } from '$lib/server/db/schema';
import { previewPage } from '$lib/server/mailTemplates';
import { nudgePreview } from '$lib/server/signupMail';
import { eventSignups } from '$lib/server/signups';
import type { RequestHandler } from './$types';

/** Preview of the reminder this person would get now. */
export const GET: RequestHandler = ({ params, url }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	const signup = event && eventSignups(event.id).find((s) => s.id === params.signup);
	const mail = signup && nudgePreview(url.origin, event, signup);
	if (!mail) error(404, 'Nothing to remind this person about');
	return previewPage(mail);
};
