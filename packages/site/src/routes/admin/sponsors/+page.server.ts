import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { eventSponsors, events } from '$lib/server/db/schema';
import {
	LOGO_MAX_BYTES,
	SponsorFields,
	allSponsors,
	deleteSponsor,
	logoUrl,
	saveSponsor,
	socialsOf
} from '$lib/server/sponsors';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const links = db()
		.select({ sponsorId: eventSponsors.sponsorId, id: events.id, name: events.name })
		.from(eventSponsors)
		.innerJoin(events, eq(events.id, eventSponsors.eventId))
		.all();
	return {
		sponsors: allSponsors().map((s) => ({
			id: s.id,
			slug: s.slug,
			name: s.name,
			url: s.url,
			about: s.about,
			details: s.details,
			socials: socialsOf(s),
			color: s.color,
			contactEmail: s.contactEmail,
			logo: logoUrl(s),
			events: links.filter((l) => l.sponsorId === s.id).map(({ id, name }) => ({ id, name }))
		}))
	};
};

export const actions: Actions = {
	save: async ({ request }) => {
		const data = await request.formData();
		const id = String(data.get('id') ?? '') || null;
		const parsed = SponsorFields.safeParse({
			name: data.get('name') ?? '',
			url: data.get('url') ?? '',
			about: data.get('about') ?? '',
			details: data.get('details') ?? '',
			socials: data.get('socials') ?? '',
			color: data.get('color') ?? '',
			contactEmail: data.get('contactEmail') ?? ''
		});
		if (!parsed.success)
			return fail(400, { id, error: parsed.error.issues[0]?.message ?? 'Check the form' });
		const file = data.get('logo');
		const logo = file instanceof File && file.size > 0 ? file : null;
		if (logo && logo.size > LOGO_MAX_BYTES)
			return fail(400, { id, error: 'The logo must be at most 5 MB' });
		try {
			const row = await saveSponsor(
				id,
				parsed.data,
				logo ? new Uint8Array(await logo.arrayBuffer()) : null
			);
			return { saved: row.id };
		} catch (err) {
			return fail(400, { id, error: err instanceof Error ? err.message : 'Could not save' });
		}
	},
	delete: async ({ request }) => {
		await deleteSponsor(String((await request.formData()).get('id') ?? ''));
		return {};
	}
};
