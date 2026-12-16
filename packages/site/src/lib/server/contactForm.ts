import { z } from 'zod';
import { CONTACTS_TEXT_MAX, REASON_MAX } from '$lib/contacts';

const line = (max: number, missing: string, long: string) =>
	z
		.string()
		.transform((s) => s.replace(/\s+/g, ' ').trim())
		.pipe(z.string().min(1, missing).max(max, long));

export const ListFields = z.object({
	name: line(80, 'Give the list a name', 'Keep the name under 80 characters'),
	/** Finishes "You get this because ...", which brings its own full stop. */
	reason: line(
		REASON_MAX,
		'Say why they get the invite',
		`Keep the reason under ${REASON_MAX} characters`
	).transform((s) => s.replace(/^you get this because\s+/i, '').replace(/[.\s]+$/, ''))
});

export const PeopleText = z.string().max(CONTACTS_TEXT_MAX, 'That list is too long');
