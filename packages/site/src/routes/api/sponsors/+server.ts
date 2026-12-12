import { json } from '@sveltejs/kit';
import { sponsorsForVibertron } from '$lib/server/sponsors';
import type { RequestHandler } from './$types';

/**
 * For the venue TV of the event app: the sponsors of the published event linked to a Vibertron
 * event (by its id once results were published, or the Vibertron slug set in the event's details).
 * Public, like the event page that shows the same.
 */
export const GET: RequestHandler = ({ url }) => {
	const id = (url.searchParams.get('event') ?? '').slice(0, 100);
	const slug = (url.searchParams.get('slug') ?? '').slice(0, 100);
	const sponsors = sponsorsForVibertron(id, slug).map((s) => ({
		name: s.name,
		contribution: s.contribution,
		/** Their prize is for this place of the final ranking (1 = winner), or null. */
		place: s.place,
		logo: s.logo && `${url.origin}${s.logo}`,
		logoTransparent: s.logoTransparent
	}));
	return json(
		{ sponsors },
		{ headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60' } }
	);
};
