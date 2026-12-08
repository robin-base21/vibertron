import { error } from '@sveltejs/kit';
import { signupState } from '$lib/seats';
import { eventBySlug, showcaseItems, spotsLeft } from '$lib/server/events';
import { publicReview } from '$lib/server/reviews';
import { currentSignup } from '$lib/server/signups';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, cookies, url }) => {
	const found = eventBySlug(params.slug);
	if (!found || !found.event.published) error(404, 'Event not found');
	const { event, results } = found;
	// This device's signup, so the page can say "continue" or "you're in".
	const mine = currentSignup(cookies, event.id);
	const review = publicReview(event.id);
	return {
		event,
		spotsLeft: spotsLeft(event),
		flyer: event.flyerId
			? { src: `/flyers/${event.flyerId}`, abs: `${url.origin}/flyers/${event.flyerId}.jpg` }
			: null,
		results,
		review: review && {
			html: review.html,
			excerpt: review.excerpt,
			/** Link previews show the review's first picture. */
			image: review.image ? `${url.origin}/reviews/${event.id}/${review.image}.jpg` : null
		},
		projects: showcaseItems([{ event, results }]),
		mine: mine && {
			name: mine.name,
			state: signupState(mine, new Date()),
			emailConfirmed: !!mine.emailConfirmedAt,
			finished: !!(mine.completedAt || mine.paid || (mine.waitlist && mine.step >= 4))
		}
	};
};
