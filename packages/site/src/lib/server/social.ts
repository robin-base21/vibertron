import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { formatDate, formatDay, formatTime, paragraphs } from '$lib/format';
import { siteEnv } from './env';
import {
	eventBySlug,
	heroEvent,
	showcaseItems,
	startOfToday,
	upcomingEvents,
	type EventRow,
	type ShowcaseItem
} from './events';
import { flyerById, flyerVariant } from './flyers';
import { OG_DESIGN, drawCard, shorten, type OgArt, type OgCard } from './ogDraw';
import { previewDir } from './previews';
import { reviewImageFile, reviewSummary } from './reviews';
import { logoDir, publicSponsors, sponsorBySlug } from './sponsors';

// What a shared link looks like: title, description and picture of every public page. The layout
// writes the tags, /og/<key>.jpg serves the pictures. Nothing in them is about one visitor, and
// nothing changes by the hour (seats left): chat apps keep a preview for days.

interface Page {
	title: string;
	description: string;
	card: OgCard;
	/** Folder of the stored picture. */
	store: string;
}

const MARK: OgArt = { kind: 'mark' };
const TAGLINE = 'One afternoon, random teams, real projects.';

/** "Sun, Dec 20 · 2:00 PM", then the venue. */
function whenWhere(e: EventRow): string[] {
	const when = e.startsAt
		? `${formatDate(e.startsAt).replace(/, \d{4}$/, '')} · ${formatTime(e.startsAt)}`
		: 'Date to be announced';
	return e.venue ? [when, e.venue] : [when];
}

/** The event's flyer, or else `otherwise`. */
async function posterOf(e: EventRow, otherwise = MARK): Promise<OgArt> {
	const flyer = e.flyerId ? flyerById(e.flyerId) : null;
	const file = flyer && (await flyerVariant(flyer.eventId, flyer.imageRef, 'jpeg'));
	return file ? { kind: 'poster', file } : otherwise;
}

/** Link previews of the first projects that have one (none: the card shows the logo). */
const projectPictures = (items: ShowcaseItem[]): OgArt => ({
	kind: 'pictures',
	files: items
		.map((i) => /^\/previews\/([\w.]+)/.exec(i.image ?? '')?.[1])
		.filter((f) => f !== undefined)
		.slice(0, 3)
		.map((f) => join(previewDir(), f))
});

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function eventPage(slug: string, signup: boolean, drafts: boolean): Promise<Page | null> {
	const found = eventBySlug(slug);
	if (!found || !(found.event.published || drafts)) return null;
	const { event, results } = found;
	const facts = whenWhere(event);
	const about = event.tagline || paragraphs(event.description)[0];
	if (signup)
		return {
			title: `Sign up · ${event.name}`,
			description: shorten(
				[event.startsAt ? `Save your seat: ${facts.join(', ')}.` : 'Save your seat.', about]
					.filter(Boolean)
					.join(' '),
				200
			),
			card: { sticker: 'Sign up', headline: event.name, lines: facts, art: await posterOf(event) },
			store: `signup-${event.id}`
		};
	const past = !!results || (!!event.startsAt && event.startsAt < startOfToday());
	if (!past)
		return {
			title: event.name,
			description: shorten([`${facts.join(', ')}.`, about].filter(Boolean).join(' '), 200),
			card: {
				sticker: event.signupOpen ? 'Join us' : 'Coming up',
				headline: event.name,
				lines: facts,
				art: await posterOf(event)
			},
			store: `event-${event.id}`
		};
	const review = reviewSummary(event.id);
	const photo = review?.image ? reviewImageFile(event.id, review.image, 'jpeg') : null;
	const items = showcaseItems([{ event, results }]);
	const built = items.length ? `${count(items.length, 'project')} built in one afternoon` : null;
	const date = event.startsAt ? formatDate(event.startsAt) : null;
	return {
		title: event.name,
		description: shorten(
			review?.excerpt || [date, built, about].filter(Boolean).join('. ') || TAGLINE,
			200
		),
		card: {
			sticker: 'How it went',
			headline: event.name,
			lines: [built, date].filter((l): l is string => !!l),
			art: photo ? { kind: 'photo', file: photo } : await posterOf(event, projectPictures(items))
		},
		store: `event-${event.id}`
	};
}

const logoFile = (logo: string | null) => (logo ? join(logoDir(), logo.split('/').at(-1)!) : null);

function sponsorPage(slug: string): Page | null {
	const s = sponsorBySlug(slug);
	if (!s) return null;
	const supported = s.events.length
		? `Supporting ${count(s.events.length, 'event')} in Busan`
		: null;
	return {
		title: `${s.name} supports OurBusan.vibe`,
		description: shorten(
			[
				s.about,
				s.details ? paragraphs(s.details)[0] : supported && `${supported}: see what they gave.`
			]
				.filter(Boolean)
				.join(' ') || `${s.name} helps make our build afternoons in Busan happen.`,
			200
		),
		card: {
			sticker: 'Our sponsor',
			headline: s.name,
			lines: [supported].filter((l) => l !== null),
			art: { kind: 'logos', logos: [{ name: s.name, file: logoFile(s.logo) }] },
			color: s.color ?? undefined
		},
		store: `sponsor-${s.id}`
	};
}

const dates = (list: EventRow[]): OgArt => ({
	kind: 'dates',
	dates: list.map((e) => {
		const d = formatDay(e.startsAt);
		return { month: d?.month ?? 'DATE', day: d ? String(d.day) : 'TBA', name: e.name };
	})
});

/** Pages without data of their own. */
const FIXED: Record<
	string,
	[title: string, description: string, sticker: string, headline: string]
> = {
	about: [
		'About',
		'How our build afternoons work: random teams, one deadline, a pitch round and a room full of votes. No team or idea needed.',
		'The format',
		'A hackathon you can finish in one afternoon.'
	],
	contact: [
		'Contact',
		'Questions about an event, or want to host or sponsor one? Write to us.',
		'Contact',
		'Write to us'
	],
	next: [
		'Next event',
		'We’re preparing the next build afternoon in Busan. Leave your email and we’ll let you know when signups open.',
		'Coming soon',
		'We’re preparing the next event.'
	],
	subscribe: [
		'Stay in the loop',
		'One email when the next build afternoon in Busan is announced. Unsubscribe any time.',
		'Newsletter',
		'Hear about the next event first'
	],
	'sponsors-become': [
		'Become a sponsor',
		'Support an afternoon of building in Busan with prizes, money or tools, and put your name in front of the people who build.',
		'Sponsors',
		'Put your name on an afternoon of building.'
	],
	// Tickets and unsubscribe links: says nothing about the person.
	site: ['OurBusan.vibe', 'Build something in one afternoon, in Busan.', 'OurBusan.vibe', TAGLINE]
};

/** The page behind a key ("home", "event/<slug>"); null when there is none (or it isn't public). */
async function pageOf(key: string, drafts = false): Promise<Page | null> {
	const [kind, slug] = key.split('/', 2) as [string, string | undefined];
	if (slug) {
		if (kind === 'event' || kind === 'signup') return eventPage(slug, kind === 'signup', drafts);
		return kind === 'sponsor' ? sponsorPage(slug) : null;
	}
	if (Object.hasOwn(FIXED, kind)) {
		const [title, description, sticker, headline] = FIXED[kind]!;
		return { title, description, card: { sticker, headline, lines: [], art: MARK }, store: kind };
	}
	switch (kind) {
		case 'home': {
			const next = heroEvent();
			return {
				title: 'OurBusan.vibe · build something in one afternoon',
				description:
					'Hackathons and vibeathons in Busan: sign up for the next event and see what people built at the last ones.',
				card: {
					sticker: 'Build something this afternoon',
					headline: TAGLINE,
					lines: [],
					art: next ? dates([next]) : MARK
				},
				store: kind
			};
		}
		case 'events': {
			// Those without a date yet come last.
			const all = upcomingEvents();
			const upcoming = [...all.filter((e) => e.startsAt), ...all.filter((e) => !e.startsAt)];
			return {
				title: 'Events',
				description: upcoming.length
					? `Next up: ${upcoming[0]!.name}, ${whenWhere(upcoming[0]!).join(', ')}. See all upcoming and past build afternoons in Busan.`
					: 'Build afternoons in Busan: how the last ones went, and what comes next.',
				card: {
					sticker: 'Up next',
					headline: upcoming.length ? 'Upcoming events' : 'Our events',
					lines: upcoming.length > 3 ? [`and ${upcoming.length - 3} more`] : [],
					art: dates(upcoming)
				},
				store: kind
			};
		}
		case 'showcase': {
			const items = showcaseItems();
			return {
				title: 'Showcase',
				description:
					'Projects from our build afternoons in Busan, shared by the people who built them.',
				card: {
					sticker: 'Showcase',
					headline: 'See what people built in one afternoon',
					lines: items.length ? [count(items.length, 'project')] : [],
					art: projectPictures(items)
				},
				store: kind
			};
		}
		case 'sponsors':
			return {
				title: 'Our sponsors',
				description:
					'The companies and people behind the prizes, tools and venue of our build afternoons in Busan, and what each of them gave.',
				card: {
					sticker: 'Our sponsors',
					headline: 'The people who make it happen.',
					lines: [],
					art: {
						kind: 'logos',
						logos: publicSponsors()
							.slice(0, 6)
							.map((s) => ({ name: s.name, file: logoFile(s.logo) }))
					}
				},
				store: kind
			};
	}
	return null;
}

const KEYS: Record<string, (p: Partial<Record<string, string>>) => string> = {
	'/': () => 'home',
	'/about': () => 'about',
	'/contact': () => 'contact',
	'/events': () => 'events',
	'/events/[slug]': (p) => `event/${p.slug}`,
	'/events/[slug]/signup': (p) => `signup/${p.slug}`,
	'/next': () => 'next',
	'/showcase': () => 'showcase',
	'/sponsors': () => 'sponsors',
	'/sponsors/become': () => 'sponsors-become',
	'/sponsors/[slug]': (p) => `sponsor/${p.slug}`,
	'/subscribe': () => 'subscribe'
};

/** The picture's version: changes with what is on it, so a changed card gets a new address. */
const versionOf = (card: OgCard) =>
	new Bun.CryptoHasher('sha256')
		.update(JSON.stringify([OG_DESIGN, siteEnv.publicHost, card]))
		.digest('hex')
		.slice(0, 12);

const imagePath = (key: string, card: OgCard) =>
	`/og/${key.split('/').map(encodeURIComponent).join('/')}.jpg?v=${versionOf(card)}`;

export interface Social {
	title: string;
	description: string;
	image: string;
	/** The page's own address; null for personal pages (their address is a secret). */
	url: string | null;
}

/** The tags of a public page. Pages without a card of their own get the site's. */
export async function socialFor(
	routeId: string | null,
	params: Partial<Record<string, string>>,
	url: { origin: string; pathname: string }
): Promise<Social> {
	const wanted = routeId ? KEYS[routeId]?.(params) : undefined;
	const own = wanted ? await pageOf(wanted) : null;
	const key = own ? wanted! : 'site';
	const page = own ?? (await pageOf('site'))!;
	return {
		title: page.title,
		description: page.description,
		image: url.origin + imagePath(key, page.card),
		// Never the query: a signup link carries the person's key.
		url: own ? url.origin + url.pathname : null
	};
}

/** For the admin: the picture of an event, drafts included. */
export async function eventImagePath(slug: string): Promise<string | null> {
	const page = await pageOf(`event/${slug}`, true);
	return page && imagePath(`event/${slug}`, page.card);
}

const ogDir = () => resolve(siteEnv.dataDir, 'og');
const drawing = new Map<string, Promise<void>>();

/** The stored picture for a key, drawn when it is new or something on it changed. */
export async function ogImage(
	key: string,
	drafts: boolean
): Promise<{ file: string; version: string } | null> {
	const page = await pageOf(key, drafts);
	if (!page) return null;
	const version = versionOf(page.card);
	const dir = join(ogDir(), page.store);
	const file = join(dir, `${version}.jpg`);
	if (!(await Bun.file(file).exists())) {
		let job = drawing.get(file);
		if (!job) {
			job = (async () => {
				const bytes = await drawCard(page.card, siteEnv.publicHost);
				await mkdir(dir, { recursive: true });
				const old = (await readdir(dir)).filter((f) => f.endsWith('.jpg'));
				const tmp = `${file}.${crypto.randomUUID()}.tmp`;
				await Bun.write(tmp, bytes);
				await rename(tmp, file);
				for (const name of old) await rm(join(dir, name), { force: true });
			})().finally(() => drawing.delete(file));
			drawing.set(file, job);
		}
		await job;
	}
	return { file, version };
}
