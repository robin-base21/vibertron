import { coverOf, pastEvents, spotsLeft, upcomingEvents, winnerOf } from '$lib/server/events';
import { reviewTeasers } from '$lib/server/reviews';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const past = pastEvents();
	const recaps = reviewTeasers(past.map((p) => p.event.id));
	return {
		upcoming: upcomingEvents().map((event) => ({
			event,
			spotsLeft: spotsLeft(event),
			cover: coverOf(event)
		})),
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
		}))
	};
};
