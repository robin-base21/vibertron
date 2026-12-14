import { pastEvents, showcaseItems } from '$lib/server/events';
import { publicSponsors } from '$lib/server/sponsors';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const past = pastEvents();
	return {
		stats: {
			builders: past.reduce((n, p) => n + (p.results?.event.participantCount ?? 0), 0),
			events: past.length,
			projects: showcaseItems(past).length
		},
		sponsors: publicSponsors()
	};
};
