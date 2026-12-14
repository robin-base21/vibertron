import { TIME_ZONE } from './time';

const locale = 'en-US';
const timeZone = TIME_ZONE;

export const formatDate = (d: Date | null | undefined) =>
	d
		? d.toLocaleDateString(locale, {
				weekday: 'short',
				month: 'short',
				day: 'numeric',
				year: 'numeric',
				timeZone
			})
		: 'Date to be announced';

export const formatTime = (d: Date | null | undefined) =>
	d ? d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', timeZone }) : '';

export const formatDay = (d: Date | null | undefined) =>
	d
		? {
				month: d.toLocaleDateString(locale, { month: 'short', timeZone }).toUpperCase(),
				day: Number(d.toLocaleDateString(locale, { day: 'numeric', timeZone }))
			}
		: null;

export const paragraphs = (text: string | null | undefined) =>
	(text ?? '')
		.split(/\n\s*\n/)
		.map((p) => p.trim())
		.filter(Boolean);

export const hostOf = (url: string) => {
	try {
		return new URL(url).host.replace(/^www\./, '');
	} catch {
		return url;
	}
};

/** "Oct 2026" */
export const formatMonth = (d: Date) =>
	d.toLocaleDateString(locale, { month: 'short', year: 'numeric', timeZone });

/** 1st, 2nd, 3rd, 4th … */
export const ordinal = (n: number) => {
	const s = ['th', 'st', 'nd', 'rd'];
	const v = n % 100;
	return n + (s[(v - 20) % 10] || s[v] || s[0]!);
};

/** "Dec 20" */
export const formatShortDate = (d: Date) =>
	d.toLocaleDateString(locale, { month: 'short', day: 'numeric', timeZone });
