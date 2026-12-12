import { describe, expect, test } from 'bun:test';
import { ContactMessage, MESSAGE_MAX_CHARS } from './contact';

const valid = { name: 'Mina', email: 'mina@example.com', topic: 'event', message: 'Hello' };

describe('ContactMessage', () => {
	test('cleans up what people type', () => {
		expect(
			ContactMessage.parse({
				name: '  Mina\r\nPark ',
				email: ' Mina@Example.com ',
				topic: 'event',
				message: ' one\r\ntwo \n'
			})
		).toEqual({
			name: 'Mina Park',
			email: 'mina@example.com',
			topic: 'event',
			message: 'one\ntwo'
		});
	});

	test('an unknown or missing topic is "other"', () => {
		expect(ContactMessage.parse({ ...valid, topic: 'nope' }).topic).toBe('other');
		expect(ContactMessage.parse({ ...valid, topic: undefined }).topic).toBe('other');
	});

	test('needs a name, a real address and a message of sane length', () => {
		expect(ContactMessage.safeParse({ ...valid, name: ' ' }).success).toBe(false);
		expect(ContactMessage.safeParse({ ...valid, email: 'mina' }).success).toBe(false);
		expect(ContactMessage.safeParse({ ...valid, message: ' \n ' }).success).toBe(false);
		expect(
			ContactMessage.safeParse({ ...valid, message: 'x'.repeat(MESSAGE_MAX_CHARS + 1) }).success
		).toBe(false);
	});
});
