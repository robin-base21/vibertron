import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { isAdmin } from '$lib/server/admin';
import { db } from '$lib/server/db';
import { events } from '$lib/server/db/schema';
import { imageIsPublic, reviewImageFile, reviewThumb } from '$lib/server/reviews';
import type { RequestHandler } from './$types';

/**
 * A picture of an event review. The public sees only those the published review uses; admins see
 * every upload (for the editor's preview).
 *   /reviews/<eventId>/<id>       WebP, for the page
 *   /reviews/<eventId>/<id>.jpg   JPEG, for og:image
 *   /reviews/<eventId>/<id>?thumb small WebP, for the home page
 */
export const GET: RequestHandler = async ({ params, cookies, url }) => {
	const jpeg = params.file.endsWith('.jpg');
	const id = params.file.replace(/\.jpg$/, '');
	const file = reviewImageFile(params.eventId, id, jpeg ? 'jpeg' : 'webp');
	if (!file) error(404, 'Not found');
	const admin = isAdmin(cookies);
	if (!admin) {
		const event = db().select().from(events).where(eq(events.id, params.eventId)).get();
		if (!event?.published || !imageIsPublic(event.id, id)) error(404, 'Not found');
	}
	const thumb =
		!jpeg && url.searchParams.has('thumb') ? await reviewThumb(params.eventId, id) : null;
	const f = Bun.file(thumb ?? file);
	if (!(await f.exists())) error(404, 'Not found');
	return new Response(f, {
		headers: {
			'Content-Type': jpeg ? 'image/jpeg' : 'image/webp',
			// A picture never changes under its id.
			'Cache-Control': admin ? 'private, max-age=3600' : 'public, max-age=604800',
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
