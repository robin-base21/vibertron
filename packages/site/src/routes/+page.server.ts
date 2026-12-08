import {
	coverOf,
	heroEvent,
	pastEvents,
	showcaseItems,
	spotsLeft,
	upcomingEvents,
	winnerOf
} from '$lib/server/events';
import { recentReviewPhotos, reviewTeasers } from '$lib/server/reviews';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const past = pastEvents(6);
	const recaps = reviewTeasers(past.map((p) => p.event.id));
	return {
		upcoming: upcomingEvents().map((event) => ({
			event,
			spotsLeft: spotsLeft(event),
			cover: coverOf(event)
		})),
		photos: recentReviewPhotos(),
		hero: heroEvent(),
		past: past.map(({ event, results }) => ({
			event,
			recap: recaps.get(event.id)?.excerpt ?? null,
			cover: coverOf(event, recaps.get(event.id)?.image),
			winner: winnerOf(results),
			stats: results
				? {
						participants: results.event.participantCount,
						teams: results.event.teamCount,
						projects: results.projects.length
					}
				: null
		})),
		showcase: showcaseItems(past).slice(0, 6)
	};
};
