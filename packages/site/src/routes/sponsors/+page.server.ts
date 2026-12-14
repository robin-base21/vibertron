import { publicSponsors } from '$lib/server/sponsors';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const sponsors = publicSponsors();
	return {
		sponsors,
		eventsSupported: new Set(sponsors.flatMap((s) => s.events.map((e) => e.slug))).size
	};
};
