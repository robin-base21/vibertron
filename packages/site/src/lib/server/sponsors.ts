import { mkdir, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { and, asc, eq, isNull, max, or } from 'drizzle-orm';
import sharp from 'sharp';
import { z } from 'zod';
import { parseColor } from '$lib/color';
import { DETAILS_MAX_CHARS, parseSocials } from '$lib/socials';
import { db } from './db';
import { eventSponsors, events, results, sponsors } from './db/schema';
import { slugify, startOfToday } from './events';
import { siteEnv } from './env';

// Sponsors live in one list (admin → Sponsors) and are added to events with what they gave. They
// show on /sponsors, on their events' pages and, through /api/sponsors, on the venue TV.

export type SponsorRow = typeof sponsors.$inferSelect;
export const LOGO_MAX_BYTES = 5 * 1024 * 1024;

export const SponsorFields = z.object({
	name: z.string().trim().min(1, 'Give the sponsor a name').max(80),
	url: z
		.string()
		.trim()
		.max(300)
		.transform((s) => (s && !/^https?:\/\//i.test(s) ? `https://${s}` : s))
		.pipe(
			z.union([z.literal(''), z.url({ protocol: /^https?$/, message: 'Check the website link' })])
		)
		.transform((s) => s || null),
	about: z
		.string()
		.transform((s) => s.replace(/\s+/g, ' ').trim())
		.pipe(z.string().max(140, 'Keep the about line under 140 characters'))
		.transform((s) => s || null),
	details: z
		.string()
		.transform((s) => s.replace(/\r\n?/g, '\n').trim())
		.pipe(
			z
				.string()
				.max(DETAILS_MAX_CHARS, `Keep “More about them” under ${DETAILS_MAX_CHARS} characters`)
		)
		.transform((s) => s || null),
	/** One link per line, stored as JSON. */
	socials: z
		.string()
		.max(5000)
		.transform((text, ctx) => {
			const { links, error } = parseSocials(text);
			if (error) ctx.addIssue({ code: 'custom', message: error });
			return JSON.stringify(links.map((l) => l.url));
		}),
	color: z
		.string()
		.trim()
		.max(20, 'Write the brand colour like #1d4ed8')
		.transform((s, ctx) => {
			const color = parseColor(s);
			if (s && !color)
				ctx.addIssue({ code: 'custom', message: 'Write the brand colour like #1d4ed8' });
			return color;
		}),
	contactEmail: z
		.string()
		.trim()
		.toLowerCase()
		.max(200)
		.pipe(z.union([z.literal(''), z.email('Check the contact email')]))
		.transform((s) => s || null)
});

export const logoDir = () => resolve(siteEnv.dataDir, 'sponsor-logos');
/** A sponsor's social links. */
export const socialsOf = (s: Pick<SponsorRow, 'socials'>): string[] =>
	z.array(z.string()).catch([]).parse(JSON.parse(s.socials));
/** Public path of a logo (the name changes whenever the logo does). */
export const logoUrl = (s: Pick<SponsorRow, 'logoRef'>) =>
	s.logoRef ? `/sponsors/logos/${s.logoRef}` : null;

/**
 * Stores a logo as a PNG at most 640 × 320 (SVGs are drawn, so no script in them reaches a page),
 * with the empty border trimmed. Returns the file name and whether the background is see-through.
 */
async function storeLogo(bytes: Uint8Array): Promise<{ ref: string; transparent: boolean }> {
	let out: Buffer;
	try {
		const img = () => sharp(bytes, { density: 300, limitInputPixels: 50_000_000 }).rotate();
		const trimmed = await img()
			.trim()
			.toBuffer()
			.catch(() => img().toBuffer());
		out = await sharp(trimmed)
			.resize({ width: 640, height: 320, fit: 'inside', withoutEnlargement: true })
			.png({ compressionLevel: 9, palette: true })
			.toBuffer();
	} catch {
		throw new Error('That file isn’t a picture we can read. Use a PNG, SVG, JPEG or WebP.');
	}
	const meta = await sharp(out).metadata();
	const transparent = !!meta.hasAlpha && !(await sharp(out).stats()).isOpaque;
	const ref = `${crypto.randomUUID()}.png`;
	await mkdir(logoDir(), { recursive: true });
	const tmp = join(logoDir(), `${ref}.tmp`);
	await Bun.write(tmp, out);
	await rename(tmp, join(logoDir(), ref));
	return { ref, transparent };
}

/** Paths under /sponsors that are pages of their own. */
const RESERVED = new Set(['become', 'logos']);

function freeSponsorSlug(name: string): string {
	const base = slugify(name, 'sponsor');
	for (let i = 1; ; i++) {
		const slug = i === 1 ? base : `${base}-${i}`;
		if (RESERVED.has(slug)) continue;
		if (!db().select({ id: sponsors.id }).from(sponsors).where(eq(sponsors.slug, slug)).get())
			return slug;
	}
}

export function allSponsors(): (SponsorRow & { slug: string })[] {
	// Sponsors from before they had pages get their address on first use.
	for (const s of db().select().from(sponsors).where(isNull(sponsors.slug)).all())
		db()
			.update(sponsors)
			.set({ slug: freeSponsorSlug(s.name) })
			.where(eq(sponsors.id, s.id))
			.run();
	return db()
		.select()
		.from(sponsors)
		.orderBy(asc(sponsors.name))
		.all()
		.map((s) => ({ ...s, slug: s.slug! }));
}
export const sponsorById = (id: string) =>
	db().select().from(sponsors).where(eq(sponsors.id, id)).get() ?? null;

/** Creates (no id) or updates a sponsor; a new logo replaces the old file. */
export async function saveSponsor(
	id: string | null,
	fields: z.infer<typeof SponsorFields>,
	logo: Uint8Array | null
): Promise<SponsorRow> {
	const old = id ? sponsorById(id) : null;
	if (id && !old) throw new Error('That sponsor is gone');
	const stored = logo ? await storeLogo(logo) : null;
	const values = {
		...fields,
		...(stored ? { logoRef: stored.ref, logoTransparent: stored.transparent } : {})
	};
	const row = old
		? db().update(sponsors).set(values).where(eq(sponsors.id, old.id)).returning().get()!
		: db()
				.insert(sponsors)
				.values({ id: crypto.randomUUID(), slug: freeSponsorSlug(fields.name), ...values })
				.returning()
				.get();
	if (stored && old?.logoRef) await rm(join(logoDir(), old.logoRef), { force: true });
	return row;
}

export async function deleteSponsor(id: string) {
	const old = sponsorById(id);
	if (!old) return;
	db().delete(sponsors).where(eq(sponsors.id, id)).run();
	if (old.logoRef) await rm(join(logoDir(), old.logoRef), { force: true });
	await rm(resolve(siteEnv.dataDir, 'og', `sponsor-${id}`), { recursive: true, force: true });
}

// ----- per event -----

export interface EventSponsor {
	id: string;
	name: string;
	url: string | null;
	logo: string | null;
	logoTransparent: boolean;
	contribution: string;
	/** Their prize is for this place (1 = winner). */
	place: number | null;
}

const toPublic = (s: SponsorRow, contribution: string, place: number | null): EventSponsor => ({
	id: s.id,
	name: s.name,
	url: s.url,
	logo: logoUrl(s),
	logoTransparent: s.logoTransparent,
	contribution,
	place
});

export function sponsorsOf(eventId: string): (EventSponsor & { contactEmail: string | null })[] {
	return db()
		.select({ s: sponsors, contribution: eventSponsors.contribution, place: eventSponsors.place })
		.from(eventSponsors)
		.innerJoin(sponsors, eq(sponsors.id, eventSponsors.sponsorId))
		.where(eq(eventSponsors.eventId, eventId))
		.orderBy(asc(eventSponsors.position), asc(sponsors.name))
		.all()
		.map(({ s, contribution, place }) => ({
			...toPublic(s, contribution, place),
			contactEmail: s.contactEmail
		}));
}

/** Places a prize can be for. */
export const PRIZE_PLACES = 10;

/** Adds the sponsor to the event (at the end), or changes what they gave. */
export function setEventSponsor(
	eventId: string,
	sponsorId: string,
	contribution: string,
	place: number | null
) {
	const last =
		db()
			.select({ n: max(eventSponsors.position) })
			.from(eventSponsors)
			.where(eq(eventSponsors.eventId, eventId))
			.get()?.n ?? -1;
	db()
		.insert(eventSponsors)
		.values({ eventId, sponsorId, contribution, place, position: last + 1 })
		.onConflictDoUpdate({
			target: [eventSponsors.eventId, eventSponsors.sponsorId],
			set: { contribution, place }
		})
		.run();
}

export function removeEventSponsor(eventId: string, sponsorId: string) {
	db()
		.delete(eventSponsors)
		.where(and(eq(eventSponsors.eventId, eventId), eq(eventSponsors.sponsorId, sponsorId)))
		.run();
}

/** Moves a sponsor one place up or down on the event page. */
export function moveEventSponsor(eventId: string, sponsorId: string, by: -1 | 1) {
	const list = sponsorsOf(eventId).map((s) => s.id);
	const at = list.indexOf(sponsorId);
	const to = at + by;
	if (at < 0 || to < 0 || to >= list.length) return;
	[list[at], list[to]] = [list[to]!, list[at]!];
	db().transaction((tx) => {
		list.forEach((id, position) =>
			tx
				.update(eventSponsors)
				.set({ position })
				.where(and(eq(eventSponsors.eventId, eventId), eq(eventSponsors.sponsorId, id)))
				.run()
		);
	});
}

/** For the venue TV: the sponsors of the site event linked to this Vibertron event. */
export function sponsorsForVibertron(id: string, slug: string): EventSponsor[] {
	const conds = [id && eq(events.sourceEventId, id), slug && eq(events.sourceSlug, slug)].filter(
		(c) => !!c
	);
	if (!conds.length) return [];
	const event = db()
		.select({ id: events.id })
		.from(events)
		.where(and(eq(events.published, true), or(...conds)))
		.get();
	return event ? sponsorsOf(event.id).map(({ contactEmail: _, ...s }) => s) : [];
}

// ----- the public list -----

export interface SponsorCard {
	id: string;
	slug: string;
	name: string;
	url: string | null;
	about: string | null;
	details: string | null;
	socials: string[];
	/** "#rrggbb"; null: our orange. */
	color: string | null;
	logo: string | null;
	logoTransparent: boolean;
	/** Date of their first published event. */
	since: Date | null;
	/** Their published events, upcoming first, then newest first. */
	events: {
		slug: string;
		name: string;
		startsAt: Date | null;
		upcoming: boolean;
		contribution: string;
		place: number | null;
	}[];
}

/**
 * Every sponsor, the ones behind the next (or latest) events first; sponsors not on a published
 * event yet come last.
 */
export function publicSponsors(): SponsorCard[] {
	const all = allSponsors();
	if (!all.length) return [];
	const today = startOfToday().getTime();
	const links = db()
		.select({
			sponsorId: eventSponsors.sponsorId,
			contribution: eventSponsors.contribution,
			place: eventSponsors.place,
			slug: events.slug,
			name: events.name,
			startsAt: events.startsAt,
			finished: results.eventId
		})
		.from(eventSponsors)
		.innerJoin(events, eq(events.id, eventSponsors.eventId))
		.leftJoin(results, eq(results.eventId, events.id))
		.where(eq(events.published, true))
		.all();
	// No date yet: still to come, so it sorts as the latest.
	const time = (d: Date | null) => d?.getTime() ?? Number.MAX_SAFE_INTEGER;
	return all
		.map((s) => {
			const mine = links
				.filter((l) => l.sponsorId === s.id)
				.sort((a, b) => time(b.startsAt) - time(a.startsAt))
				.map((l) => ({
					slug: l.slug,
					name: l.name,
					startsAt: l.startsAt,
					upcoming: !l.finished && time(l.startsAt) >= today,
					contribution: l.contribution,
					place: l.place
				}));
			const dated = mine.filter((e) => e.startsAt);
			return {
				card: {
					id: s.id,
					slug: s.slug,
					name: s.name,
					url: s.url,
					about: s.about,
					details: s.details,
					socials: socialsOf(s),
					color: s.color,
					logo: logoUrl(s),
					logoTransparent: s.logoTransparent,
					since: dated.at(-1)?.startsAt ?? null,
					events: mine
				},
				latest: mine.length ? time(mine[0]!.startsAt) : -1
			};
		})
		.sort(
			(a, b) =>
				b.latest - a.latest ||
				b.card.events.length - a.card.events.length ||
				a.card.name.localeCompare(b.card.name)
		)
		.map((x) => x.card);
}

export const sponsorBySlug = (slug: string): SponsorCard | null =>
	publicSponsors().find((s) => s.slug === slug) ?? null;
