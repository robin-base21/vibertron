import { isAdmin } from '$lib/server/admin';
import { heroEvent } from '$lib/server/events';
import { openMessages } from '$lib/server/messages';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ cookies }) => {
	const next = heroEvent();
	const admin = isAdmin(cookies);
	return {
		nextEvent: next ? { slug: next.slug, name: next.name } : null,
		/** Signed in as admin: show the admin bar on every page. */
		admin,
		/** Contact messages waiting for an answer (admin bar). */
		openMessages: admin ? openMessages() : 0
	};
};
