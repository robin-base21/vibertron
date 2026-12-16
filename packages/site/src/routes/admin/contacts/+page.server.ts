import { fail, redirect } from '@sveltejs/kit';
import { count, desc, eq } from 'drizzle-orm';
import { CONTACTS_MAX, parseContacts } from '$lib/contacts';
import { addPeople, createList } from '$lib/server/contacts';
import { ListFields, PeopleText } from '$lib/server/contactForm';
import { db } from '$lib/server/db';
import { contactLists, contacts, optOuts } from '$lib/server/db/schema';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	lists: db()
		.select({
			id: contactLists.id,
			name: contactLists.name,
			createdAt: contactLists.createdAt,
			people: count(contacts.email)
		})
		.from(contactLists)
		.leftJoin(contacts, eq(contacts.listId, contactLists.id))
		.groupBy(contactLists.id)
		.orderBy(desc(contactLists.createdAt))
		.all(),
	unsubscribed: db().select({ n: count() }).from(optOuts).get()?.n ?? 0
});

export const actions: Actions = {
	create: async ({ request }) => {
		const data = await request.formData();
		const fields = ListFields.safeParse({
			name: data.get('name') ?? '',
			reason: data.get('reason') ?? ''
		});
		if (!fields.success) return fail(400, { error: fields.error.issues[0]!.message });
		if (data.get('agreed') !== 'on')
			return fail(400, { error: 'Only add people who agreed to emails about events' });
		const text = PeopleText.safeParse(data.get('people') ?? '');
		if (!text.success) return fail(400, { error: text.error.issues[0]!.message });
		const { contacts: people } = parseContacts(text.data);
		if (!people.length) return fail(400, { error: 'There are no valid emails in that list' });
		if (people.length > CONTACTS_MAX)
			return fail(400, { error: `A list holds at most ${CONTACTS_MAX} people` });
		const list = createList(fields.data.name, fields.data.reason);
		const { added, unsubscribed } = addPeople(list.id, people);
		redirect(303, `/admin/contacts/${list.id}?added=${added}&unsubscribed=${unsubscribed}`);
	}
};
