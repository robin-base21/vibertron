import { error } from '@sveltejs/kit';
import { isAdmin } from '$lib/server/admin';
import { ogImage } from '$lib/server/social';
import type { RequestHandler } from './$types';

/** The preview picture of a page: /og/home.jpg, /og/event/<slug>.jpg (admins: drafts as well). */
export const GET: RequestHandler = async ({ params, cookies, url }) => {
	const key = /^(.+)\.jpg$/.exec(params.key)?.[1];
	const admin = isAdmin(cookies);
	const image = key ? await ogImage(key, admin) : null;
	if (!image) error(404, 'Not found');
	return new Response(Bun.file(image.file), {
		headers: {
			'Content-Type': 'image/jpeg',
			// An old ?v= gets the current picture, but only for a short while.
			'Cache-Control': admin
				? 'private, max-age=60'
				: url.searchParams.get('v') === image.version
					? 'public, max-age=31536000, immutable'
					: 'public, max-age=300',
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
