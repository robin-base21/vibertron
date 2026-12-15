// Rules of the admin overview (pure): what still needs the organiser, and how times read.

const DAY_MS = 86_400_000;

/** A deposit or failed email of an event this long ago no longer asks for attention. */
export const STALE_MS = 14 * DAY_MS;
/** Someone who just started is probably still filling in the form: no reminder yet. */
export const REMIND_AFTER_MS = 2 * 3_600_000;

/** "just now", "5 min ago", "3 h ago", "2 days ago" */
export function ago(d: Date, now: Date): string {
	const min = Math.floor((now.getTime() - d.getTime()) / 60_000);
	if (min < 1) return 'just now';
	if (min < 60) return `${min} min ago`;
	const h = Math.floor(min / 60);
	if (h < 24) return `${h} h ago`;
	const days = Math.floor(h / 24);
	return days === 1 ? '1 day ago' : `${days} days ago`;
}

/** Calendar days until `d` in that time zone: 0 today, 1 tomorrow, negative: past. */
export function daysUntil(d: Date, now: Date, timeZone: string): number {
	// en-CA writes dates as 2026-12-15.
	const day = (x: Date) => Date.parse(x.toLocaleDateString('en-CA', { timeZone }));
	return Math.round((day(d) - day(now)) / DAY_MS);
}

interface Waiting {
	waitlist: boolean;
	paid: boolean;
	cancelledAt: Date | null;
	emailConfirmedAt: Date | null;
	createdAt: Date;
}

/** The waitlist in the order people signed up (only confirmed addresses). */
export const waitingLine = <T extends Waiting>(signups: T[]): T[] =>
	signups
		.filter((s) => s.waitlist && !s.paid && !s.cancelledAt && s.emailConfirmedAt)
		.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

export interface MailRow {
	id: string;
	kind: string;
	to: string;
	eventId: string | null;
	signupId: string | null;
	status: string;
	createdAt: Date;
}

/** Not listed: notes to the organisers (shown on the overview anyway) and reminders (still unsent). */
const NOT_RESENT = new Set(['contact', 'organiser', 'nudge']);

/**
 * Failed emails that never got through: the latest failure per recipient, kind and event, unless a
 * later one of the same went out.
 */
export function undelivered<T extends MailRow>(rows: T[]): T[] {
	const latest = new Map<string, T>();
	for (const r of rows) {
		if (NOT_RESENT.has(r.kind)) continue;
		const key = [r.kind, r.to.toLowerCase(), r.eventId, r.signupId].join('|');
		const seen = latest.get(key);
		if (!seen || r.createdAt > seen.createdAt) latest.set(key, r);
	}
	return [...latest.values()]
		.filter((r) => r.status === 'failed')
		.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/** Does sending this failed email again still make sense? */
export function stillUseful(
	kind: string,
	event: { startsAt: Date | null } | null,
	signup: { cancelledAt: Date | null; emailConfirmedAt: Date | null } | null,
	now: Date
): boolean {
	if (kind === 'recap') return true;
	if (!event) return false;
	if (kind === 'announce') return !event.startsAt || event.startsAt > now;
	if (!signup) return false;
	if (kind === 'cancelled') return !!signup.cancelledAt;
	if (signup.cancelledAt || (event.startsAt && event.startsAt <= now)) return false;
	return kind !== 'confirm' || !signup.emailConfirmedAt;
}
