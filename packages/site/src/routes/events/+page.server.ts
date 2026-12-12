import { coverOf, pastEvents, spotsLeft, upcomingEvents, winnerOf } from '$lib/server/events';
import { reviewTeasers } from '$lib/server/reviews';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const past = pastEvents();
	const recaps = await reviewTeasers(past.map((p) => p.event.id));
	return {
		upcoming: await Promise.all(
			upcomingEvents().map(async (event) => ({
				event,
				spotsLeft: spotsLeft(event),
				cover: await coverOf(event)
			}))
		),
		past: await Promise.all(
			past.map(async ({ event, results }) => ({
				event,
				recap: recaps.get(event.id)?.excerpt ?? null,
				cover: await coverOf(event, recaps.get(event.id)?.image),
				winner: winnerOf(results),
				stats: results
					? {
							participants: results.event.participantCount,
							teams: results.event.teamCount,
							projects: results.projects.length
						}
					: null
			}))
		)
	};
};
