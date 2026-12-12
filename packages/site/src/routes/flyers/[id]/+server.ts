import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { isAdmin } from '$lib/server/admin';
import { db } from '$lib/server/db';
import { events } from '$lib/server/db/schema';
import { flyerById, flyerFile, flyerVariant } from '$lib/server/flyers';
import { sniffImage } from '$lib/server/signups';
import type { RequestHandler } from './$types';

/**
 * A flyer image: the public sees the chosen flyer of a published event; admins see every one.
 *   /flyers/<id>              1200 px WebP, for pages
 *   /flyers/<id>.jpg          1200 px JPEG, for og:image
 *   /flyers/<id>?download     the original, as an attachment (print quality)
 */
export const GET: RequestHandler = async ({ params, cookies, url }) => {
	const jpeg = params.id.endsWith('.jpg');
	const id = params.id.replace(/\.(png|jpg|webp)$/, '');
	const flyer = flyerById(id);
	if (!flyer) error(404, 'Not found');
	const event = db().select().from(events).where(eq(events.id, flyer.eventId)).get();
	const admin = isAdmin(cookies);
	if (!admin && !(event?.published && event.flyerId === flyer.id)) error(404, 'Not found');

	const download = url.searchParams.has('download');
	const variant = download
		? null
		: await flyerVariant(flyer.eventId, flyer.imageRef, jpeg ? 'jpeg' : 'webp');
	const file = Bun.file(variant ?? flyerFile(flyer.eventId, flyer.imageRef));
	if (!(await file.exists())) error(404, 'Not found');
	const bytes = new Uint8Array(await file.arrayBuffer());
	const kind = sniffImage(bytes);
	const ext = kind?.ext ?? 'png';
	return new Response(bytes, {
		headers: {
			'Content-Type': kind?.type ?? 'image/png',
			// A flyer never changes under its id.
			'Cache-Control': admin ? 'private, max-age=3600' : 'public, max-age=31536000, immutable',
			'X-Content-Type-Options': 'nosniff',
			...(download
				? { 'Content-Disposition': `attachment; filename="${event?.slug ?? 'flyer'}-flyer.${ext}"` }
				: {})
		}
	});
};
