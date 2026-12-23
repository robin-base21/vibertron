import { z } from 'zod';
import { holdsSeat, type SeatFields } from './seats';

// The feedback survey after an event: who gets the email, and the organiser's words in it.

export const SURVEY_TEXT_MAX = 1000;

export const SURVEY_AUDIENCES = ['checkedin', 'seated', 'all'] as const;
export type SurveyAudience = (typeof SURVEY_AUDIENCES)[number];

export const SURVEY_AUDIENCE_LABEL: Record<SurveyAudience, string> = {
	checkedin: 'Checked in at the door',
	seated: 'Everyone with a seat',
	all: 'Every signup, waitlist too (not cancelled)'
};

export const defaultSurveyText = (eventName: string) =>
	`Thanks for being part of ${eventName}! It takes two minutes to tell us what worked and what we should change for the next one.`;

/** A link people can open: http(s) only. */
export const SurveyUrl = z
	.string()
	.trim()
	.min(1, 'Paste the survey link')
	.max(500, 'That link is too long')
	.refine((s) => {
		try {
			return ['https:', 'http:'].includes(new URL(s).protocol);
		} catch {
			return false;
		}
	}, 'Paste the full link, starting with https://');

export interface SurveySignup extends SeatFields {
	id: string;
	email: string;
	checkedInAt: Date | null;
}

export function inAudience(s: SurveySignup, audience: SurveyAudience, now: Date): boolean {
	if (s.cancelledAt) return false;
	if (audience === 'checkedin') return !!s.checkedInAt;
	if (audience === 'seated') return holdsSeat(s, now);
	return true;
}

/**
 * Who gets it: those in the audience who haven't had it yet, each address once (the earliest
 * signup with it). `sent`: signups that already got it.
 */
export function surveyRecipients<T extends SurveySignup>(
	rows: T[],
	audience: SurveyAudience,
	sent: Set<string>,
	now: Date
): { send: T[]; already: number } {
	const seen = new Set<string>();
	const send: T[] = [];
	let already = 0;
	for (const s of rows) {
		if (!inAudience(s, audience, now)) continue;
		const email = s.email.trim().toLowerCase();
		if (seen.has(email)) continue;
		seen.add(email);
		if (sent.has(s.id)) already++;
		else send.push(s);
	}
	return { send, already };
}
