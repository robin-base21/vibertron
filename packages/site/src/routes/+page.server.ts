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
import { publicSponsors } from '$lib/server/sponsors';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const past = pastEvents(6);
	const recaps = await reviewTeasers(past.map((p) => p.event.id));
	return {
		upcoming: await Promise.all(
			upcomingEvents().map(async (event) => ({
				event,
				spotsLeft: spotsLeft(event),
				cover: await coverOf(event)
			}))
		),
		photos: await recentReviewPhotos(),
		hero: heroEvent(),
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
		),
		showcase: showcaseItems(past).slice(0, 6),
		// The hero's "Supported by" row: sponsors of published events, the next event's first.
		sponsors: publicSponsors()
			.filter((s) => s.events.length)
			.map(({ id, name, logo, logoTransparent }) => ({ id, name, logo, logoTransparent }))
	};
};
