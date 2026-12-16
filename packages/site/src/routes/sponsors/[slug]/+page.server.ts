import { error } from '@sveltejs/kit';
import { eventBySlug, showcaseItems } from '$lib/server/events';
import { publicSponsors } from '$lib/server/sponsors';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const all = publicSponsors();
	const sponsor = all.find((s) => s.slug === params.slug);
	if (!sponsor) error(404, 'Sponsor not found');
	/** For search engines (schema.org): who this page is about, and that these are their pages. */
	const organization = {
		'@context': 'https://schema.org',
		'@type': 'Organization',
		name: sponsor.name,
		description: [sponsor.about, sponsor.details].filter(Boolean).join('\n\n') || undefined,
		url: sponsor.url ?? undefined,
		logo: sponsor.logo ? url.origin + sponsor.logo : undefined,
		sameAs: sponsor.socials.length ? sponsor.socials : undefined
	};
	return {
		sponsor,
		/** JSON safe inside a <script> tag: no "<", so nothing in it can close the tag. */
		jsonLd: JSON.stringify(organization).replace(/</g, '\\u003c'),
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
