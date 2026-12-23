import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { SURVEY_TEXT_MAX, SurveyUrl } from '$lib/survey';
import { db } from '$lib/server/db';
import { events } from '$lib/server/db/schema';
import { previewPage } from '$lib/server/mailTemplates';
import { surveySample, surveyText } from '$lib/server/survey';
import type { RequestHandler } from './$types';

/** Preview of the survey email with the text and link typed so far. */
export const GET: RequestHandler = ({ params, url }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	if (!event) error(404, 'Event not found');
	const text = (url.searchParams.get('text') ?? '').trim().slice(0, SURVEY_TEXT_MAX);
	const typed = SurveyUrl.safeParse(url.searchParams.get('url') ?? '');
	const link = typed.success ? typed.data : event.surveyUrl || 'https://example.com';
	return previewPage(
		surveySample(url.origin, event, { url: link, text: text || surveyText(event) })
	);
};
