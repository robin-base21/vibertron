import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { parseContacts } from '$lib/contacts';
import {
	addPeople,
	listById,
	listResults,
	peopleOf,
	unsubscribedEmails
} from '$lib/server/contacts';
import { ListFields, PeopleText } from '$lib/server/contactForm';
import { db } from '$lib/server/db';
import { contactLists, contacts } from '$lib/server/db/schema';
import type { Actions, PageServerLoad } from './$types';

function loadList(id: string) {
	const list = listById(id);
	if (!list) error(404, 'List not found');
	return list;
}

export const load: PageServerLoad = ({ params }) => {
	const list = loadList(params.id);
	const out = unsubscribedEmails();
	return {
		list,
		people: peopleOf(list.id).map((p) => ({
			email: p.email,
			name: p.name,
			unsubscribed: out.has(p.email)
		})),
		results: listResults(list.id)
	};
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const list = loadList(params.id);
		const data = await request.formData();
		const fields = ListFields.safeParse({
			name: data.get('name') ?? '',
			reason: data.get('reason') ?? ''
		});
		if (!fields.success) return fail(400, { saveError: fields.error.issues[0]!.message });
		db().update(contactLists).set(fields.data).where(eq(contactLists.id, list.id)).run();
		return { saved: true };
	},
	add: async ({ request, params }) => {
		const list = loadList(params.id);
		const data = await request.formData();
		if (data.get('agreed') !== 'on')
			return fail(400, { addError: 'Only add people who agreed to emails about events' });
		const text = PeopleText.safeParse(data.get('people') ?? '');
		if (!text.success) return fail(400, { addError: text.error.issues[0]!.message });
		const { contacts: people } = parseContacts(text.data);
		if (!people.length) return fail(400, { addError: 'There are no valid emails in there' });
		try {
			return { added: addPeople(list.id, people) };
		} catch (err) {
			return fail(400, { addError: err instanceof Error ? err.message : 'Could not add them' });
		}
	},
	remove: async ({ request, params }) => {
		const email = String((await request.formData()).get('email') ?? '');
		db()
			.delete(contacts)
			.where(and(eq(contacts.listId, params.id), eq(contacts.email, email)))
			.run();
		return {};
	},
	delete: ({ params }) => {
		db().delete(contactLists).where(eq(contactLists.id, params.id)).run();
		redirect(303, '/admin/contacts');
	}
};
