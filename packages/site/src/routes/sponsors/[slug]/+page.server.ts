import { error } from '@sveltejs/kit';
import { eventBySlug, showcaseItems } from '$lib/server/events';
import { publicSponsors } from '$lib/server/sponsors';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const all = publicSponsors();
	const sponsor = all.find((s) => s.slug === params.slug);
	if (!sponsor) error(404, 'Sponsor not found');
	return {
		sponsor,
		/** The projects that won this sponsor's prizes (unless their makers kept them private). */
		winners: sponsor.events
			.filter((e) => e.place !== null)
			.flatMap((e) => {
				const found = eventBySlug(e.slug);
				const item =
					found?.results && showcaseItems([found]).find((i) => !i.manual && i.rank === e.place);
				return item ? [{ item, prize: e.contribution }] : [];
			}),
		others: all
			.filter((s) => s.id !== sponsor.id)
			.slice(0, 6)
			.map(({ id, slug, name, logo, logoTransparent }) => ({
				id,
				slug,
				name,
				logo,
				logoTransparent
			}))
	};
};
