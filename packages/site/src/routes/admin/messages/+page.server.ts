import { siteEnv } from '$lib/server/env';
import { allMessages, deleteMessage, setHandled } from '$lib/server/messages';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	messages: allMessages(),
	/** Where new messages are emailed; empty: nowhere. */
	notify: siteEnv.adminEmail
});

const idOf = async (request: Request) => String((await request.formData()).get('id') ?? '');

export const actions: Actions = {
	handled: async ({ request }) => setHandled(await idOf(request), true),
	reopen: async ({ request }) => setHandled(await idOf(request), false),
	remove: async ({ request }) => deleteMessage(await idOf(request))
};
