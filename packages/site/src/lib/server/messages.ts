import { and, count, desc, eq, gt, isNull } from 'drizzle-orm';
import type { ContactMessage } from '$lib/contact';
import { db } from './db';
import { messages } from './db/schema';
import { siteEnv } from './env';
import { sendMail } from './mail';
import { contactMail } from './mailTemplates';

// Messages from the contact form. The limits are per address and site-wide rather than per IP:
// behind the reverse proxy every visitor can share one address.

const HOUR_MS = 3_600_000;
/** Messages one address can send per hour. */
const PER_EMAIL = 5;
/** Above this many per hour, messages are still saved but no longer emailed to the organisers. */
const NOTIFY_MAX = 20;
/** Above this many per hour (a flood), messages are refused. */
const SAVE_MAX = 200;

function lastHour(email?: string): number {
	return db()
		.select({ n: count() })
		.from(messages)
		.where(
			and(
				gt(messages.createdAt, new Date(Date.now() - HOUR_MS)),
				email ? eq(messages.email, email) : undefined
			)
		)
		.get()!.n;
}

/** Saves the message, then emails it to the organisers. False when there were too many. */
export async function receiveMessage(origin: string, m: ContactMessage): Promise<boolean> {
	const recent = lastHour();
	if (recent >= SAVE_MAX || lastHour(m.email) >= PER_EMAIL) return false;
	db()
		.insert(messages)
		.values({ id: crypto.randomUUID(), ...m, createdAt: new Date() })
		.run();
	const to = siteEnv.adminEmail;
	if (!to) console.warn('[contact] message saved, but no SITE_ADMIN_EMAIL to notify');
	else if (recent < NOTIFY_MAX)
		await sendMail({ kind: 'contact', to, replyTo: m.email, ...contactMail(origin, m) });
	return true;
}

export const allMessages = () =>
	db().select().from(messages).orderBy(desc(messages.createdAt)).limit(500).all();

export const openMessages = () =>
	db().select({ n: count() }).from(messages).where(isNull(messages.handledAt)).get()!.n;

export function setHandled(id: string, handled: boolean) {
	db()
		.update(messages)
		.set({ handledAt: handled ? new Date() : null })
		.where(eq(messages.id, id))
		.run();
}

export function deleteMessage(id: string) {
	db().delete(messages).where(eq(messages.id, id)).run();
}
