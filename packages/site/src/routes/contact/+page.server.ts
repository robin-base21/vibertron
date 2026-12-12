import { fail } from '@sveltejs/kit';
import { ContactMessage, TRAP_FIELD } from '$lib/contact';
import { receiveMessage } from '$lib/server/messages';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request, url }) => {
		const data = await request.formData();
		const field = (name: string) => {
			const v = data.get(name);
			return typeof v === 'string' ? v : '';
		};
		const values = {
			name: field('name'),
			email: field('email'),
			topic: field('topic'),
			message: field('message')
		};
		const parsed = ContactMessage.safeParse(values);
		if (!parsed.success)
			return fail(400, { values, error: parsed.error.issues[0]?.message ?? 'Check the form' });
		// A bot: looks like it worked, so it doesn't try another way.
		if (field(TRAP_FIELD)) return { sentFrom: parsed.data.email };
		if (!(await receiveMessage(url.origin, parsed.data)))
			return fail(429, { values, error: 'That’s a lot of messages. Please try again in an hour.' });
		return { sentFrom: parsed.data.email };
	}
};
