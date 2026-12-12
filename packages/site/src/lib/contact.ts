import { z } from 'zod';

/** What a contact message is about (stored by key). */
export const CONTACT_TOPICS = {
	event: 'A question about an event',
	partner: 'Sponsoring or hosting',
	other: 'Something else'
} as const;

export type ContactTopic = keyof typeof CONTACT_TOPICS;

export const topicLabel = (topic: string) =>
	CONTACT_TOPICS[topic as ContactTopic] ?? CONTACT_TOPICS.other;

export const MESSAGE_MAX_CHARS = 5000;

/** The trap field: people never see it, bots fill it in. An odd name, so browsers don't autofill it. */
export const TRAP_FIELD = 'leave_empty';

export const ContactMessage = z.object({
	name: z
		.string()
		.trim()
		.min(1, 'Tell us your name')
		.max(80, 'That name is too long')
		.transform((s) => s.replace(/\s+/g, ' ')),
	email: z.string().trim().toLowerCase().email('Enter a valid email').max(200),
	topic: z.enum(Object.keys(CONTACT_TOPICS) as [ContactTopic, ...ContactTopic[]]).catch('other'),
	message: z
		.string()
		.transform((s) => s.replace(/\r\n?/g, '\n').trim())
		.pipe(
			z
				.string()
				.min(1, 'Write a message')
				.max(MESSAGE_MAX_CHARS, `Keep it under ${MESSAGE_MAX_CHARS} characters`)
		)
});
export type ContactMessage = z.infer<typeof ContactMessage>;
