import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { reviewImageUrl } from '$lib/markdown';
import { db } from '$lib/server/db';
import { events } from '$lib/server/db/schema';
import { REVIEW_IMAGE_MAX_BYTES, storeReviewImage } from '$lib/server/reviews';
import type { RequestHandler } from './$types';

/** Picture upload from the review editor (button, paste or drop). Admin only (hooks guard /admin). */
export const POST: RequestHandler = async ({ params, request }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	if (!event) error(404, 'Event not found');
	const file = (await request.formData()).get('image');
	if (!(file instanceof File) || file.size === 0) error(400, 'Choose a picture');
	if (file.size > REVIEW_IMAGE_MAX_BYTES) error(400, 'A picture can be at most 20 MB');
	try {
		const id = await storeReviewImage(event.id, new Uint8Array(await file.arrayBuffer()));
		return json({ id, url: reviewImageUrl(event.id, id) });
	} catch (err) {
		error(400, err instanceof Error ? err.message : 'Upload failed');
	}
};
