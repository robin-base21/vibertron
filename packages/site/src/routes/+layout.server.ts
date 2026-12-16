import { isAdmin } from '$lib/server/admin';
import { heroEvent } from '$lib/server/events';
import { openMessages } from '$lib/server/messages';
import { socialFor } from '$lib/server/social';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ cookies, route, params, url }) => {
	const next = heroEvent();
	const admin = isAdmin(cookies);
	return {
		nextEvent: next ? { slug: next.slug, name: next.name } : null,
		/** Signed in as admin: show the admin bar on every page. */
		admin,
		/** Contact messages waiting for an answer (admin bar). */
		openMessages: admin ? openMessages() : 0,
		/** Title, description and picture of this page, for the browser tab and shared links. */
		social: route.id?.startsWith('/admin')
			? null
			: await socialFor(route.id, params, { origin: url.origin, pathname: url.pathname })
	};
};
