import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { subscribe } from '$lib/server/announce';
import type { Actions, PageServerLoad } from './$types';

const Body = z.object({
	email: z.string().trim().toLowerCase().email().max(200),
	source: z.string().max(40).default('site')
});

export const load: PageServerLoad = () => ({});

export const actions: Actions = {
	default: async ({ request }) => {
		const parsed = Body.safeParse(Object.fromEntries(await request.formData()));
		if (!parsed.success) return fail(400, { error: 'Enter a valid email address.' });
		const { email, source } = parsed.data;
		subscribe(email, source);
		return { ok: true, email };
	}
};
