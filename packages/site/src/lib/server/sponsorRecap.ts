import { PLAUSIBLE_DOMAIN, PLAUSIBLE_HOST } from '$lib/analytics';
import { formatDate } from '$lib/format';
import { reviewExcerpt, reviewImageIds, reviewImageUrl } from '$lib/markdown';
import { siteEnv } from './env';
import { eventBySlug, winnerOf, type EventRow } from './events';
import { sendMail } from './mail';
import { render, type Block, type Rendered } from './mailTemplates';
import { reviewOf } from './reviews';
import { sponsorsOf } from './sponsors';

// The thank-you a sponsor gets after the event: how it went, what their support did, and where
// their name appeared. Built from what the site already has; one click in the event's Sponsors tab.

/** Visitors and page views of the event page, if a Plausible API key is set. */
async function pageStats(slug: string): Promise<{ visitors: number; pageviews: number } | null> {
	if (!siteEnv.plausibleApiKey) return null;
	try {
		const res = await fetch(`${PLAUSIBLE_HOST}/api/v2/query`, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${siteEnv.plausibleApiKey}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				site_id: PLAUSIBLE_DOMAIN,
				metrics: ['visitors', 'pageviews'],
				date_range: 'all',
				filters: [['contains', 'event:page', [`/events/${slug}`]]]
			}),
			signal: AbortSignal.timeout(8000)
		});
		if (!res.ok) throw new Error(`Plausible answered ${res.status}`);
		const body = (await res.json()) as { results?: { metrics?: number[] }[] };
		const [visitors, pageviews] = body.results?.[0]?.metrics ?? [];
		return typeof visitors === 'number' && typeof pageviews === 'number'
			? { visitors, pageviews }
			: null;
	} catch (err) {
		console.error('[recap] no page views:', err instanceof Error ? err.message : err);
		return null;
	}
}

const ordinal = (n: number) =>
	`${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

const list = (xs: string[]) =>
	xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

export interface Recap extends Rendered {
	to: string | null;
}

/** The recap for one sponsor of the event, ready to preview or send. Null if not its sponsor. */
export async function sponsorRecap(
	origin: string,
	event: EventRow,
	sponsorId: string
): Promise<Recap | null> {
	const sponsor = sponsorsOf(event.id).find((s) => s.id === sponsorId);
	if (!sponsor) return null;
	const results = eventBySlug(event.slug)?.results ?? null;
	const review = reviewOf(event.id);
	const reviewLive = !!review?.publishedAt && !!review.body.trim();
	const pageUrl = `${origin}/events/${event.slug}`;
	const stats = event.published ? await pageStats(event.slug) : null;
	const winner = winnerOf(results);

	const blocks: Block[] = [
		{
			p: `${event.name} took place${event.startsAt ? ` on ${formatDate(event.startsAt)}` : ''}${event.venue ? ` at ${event.venue}` : ''}. Thank you for making it possible.`
		}
	];
	const rows: [string, string, string?][] = [];
	if (results?.event.participantCount)
		rows.push(['Builders', String(results.event.participantCount)]);
	if (results?.event.teamCount) rows.push(['Teams', String(results.event.teamCount)]);
	if (results?.projects.length)
		rows.push(['Projects', `${results.projects.length} shared publicly`]);
	if (stats)
		rows.push([
			'Event page',
			`${stats.visitors.toLocaleString('en-US')} visitors, ${stats.pageviews.toLocaleString('en-US')} views`
		]);
	if (sponsor.contribution) rows.push(['You gave', sponsor.contribution]);
	if (rows.length) blocks.push({ details: rows });
	// Who got the prize they gave.
	const prized = sponsor.place ? results?.ranking.find((r) => r.rank === sponsor.place) : null;
	const prizeProject = prized?.projectId
		? results?.projects.find((p) => p.id === prized.projectId)
		: null;
	if (prizeProject && sponsor.place !== 1)
		blocks.push({
			p: `Your prize for ${ordinal(sponsor.place!)} place went to ${prizeProject.name}, by ${prizeProject.author}.`
		});
	if (winner?.project)
		blocks.push({
			p: `${sponsor.place === 1 ? 'Your prize went to the winning project' : 'The winning project was'} ${winner.project.name}${winner.project.tagline ? ` (${winner.project.tagline.replace(/\.$/, '')})` : ''}, by ${winner.project.author}.`
		});

	if (reviewLive) {
		const photos = reviewImageIds(review.body, event.id)
			.slice(0, 3)
			.map((id) => ({
				src: `${origin}${reviewImageUrl(event.id, id)}.jpg`,
				alt: `Photo from ${event.name}`
			}));
		if (photos.length) blocks.push({ images: photos });
		const excerpt = reviewExcerpt(review.body, 260);
		if (excerpt) blocks.push({ quote: excerpt });
	}

	const seen = [
		event.published && 'the event page',
		'our sponsors page',
		results && 'the big screen at the venue during the event',
		reviewLive && 'the event review'
	].filter((x): x is string => !!x);
	blocks.push({ p: `Your name and logo appear on ${list(seen)}.` });
	if (event.published)
		blocks.push({
			button: {
				label: reviewLive ? 'Read the review' : 'See the event page',
				href: reviewLive ? `${pageUrl}#review` : pageUrl
			}
		});
	blocks.push({ small: 'Reply to this email to talk about the next event.' });

	return {
		to: sponsor.contactEmail,
		...render(
			origin,
			`Thank you for supporting ${event.name}`,
			`Thank you, ${sponsor.name}`,
			blocks,
			'OurBusan.vibe · Busan, Korea. You get this because you supported one of our events.'
		)
	};
}

/** Sends the recap to the sponsor's contact email. */
export async function sendSponsorRecap(
	origin: string,
	event: EventRow,
	sponsorId: string
): Promise<string> {
	const recap = await sponsorRecap(origin, event, sponsorId);
	if (!recap) throw new Error('That sponsor isn’t on this event');
	if (!recap.to) throw new Error('Add a contact email to this sponsor first (admin → Sponsors)');
	const ok = await sendMail({
		kind: 'recap',
		to: recap.to,
		eventId: event.id,
		subject: recap.subject,
		html: recap.html,
		text: recap.text,
		...(siteEnv.adminEmail ? { replyTo: siteEnv.adminEmail } : {})
	});
	if (!ok) throw new Error('The email couldn’t be sent; see admin → Emails');
	return recap.to;
}
