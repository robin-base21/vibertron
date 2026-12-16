import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import sharp from 'sharp';
import { z } from 'zod';
import { formatDate } from '$lib/format';
import {
	renderReview,
	reviewExcerpt,
	reviewImageIds,
	reviewImageUrl,
	reviewPictures
} from '$lib/markdown';
import { aiJson } from './ai';
import { db } from './db';
import { events, reviews } from './db/schema';
import { siteEnv } from './env';
import { placeholderOf, type Placeholder } from './placeholders';
import { showcaseItems, type EventRow } from './events';
import type { PublishPayload } from 'common';

// The blog-style review of a past event: Markdown in the reviews table, pictures as files in
// SITE_DATA_DIR/reviews/<eventId>/. Pictures are re-encoded on upload (WebP for the page, a JPEG for
// link previews), which also drops their metadata: phone photos carry the GPS spot they were taken.

export const REVIEW_MAX_CHARS = 20_000;
export const REVIEW_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
const PAGE_WIDTH = 1600;
const PREVIEW_WIDTH = 1200;
/** Small copy for the home page carousel and cards, made on first request. */
const THUMB_WIDTH = 720;

export type ReviewRow = typeof reviews.$inferSelect;
export type ReviewImageFormat = 'webp' | 'jpeg' | 'thumb';
const SUFFIX: Record<ReviewImageFormat, string> = {
	webp: 'webp',
	jpeg: 'jpg',
	thumb: 'thumb.webp'
};

export const reviewDir = (eventId: string) => resolve(siteEnv.dataDir, 'reviews', eventId);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const reviewImageFile = (eventId: string, id: string, format: ReviewImageFormat) =>
	UUID.test(id) ? join(reviewDir(eventId), `${id}.${SUFFIX[format]}`) : null;

/** Path of the small copy, made from the page copy if missing; null if that can't be done. */
export async function reviewThumb(eventId: string, id: string): Promise<string | null> {
	const out = reviewImageFile(eventId, id, 'thumb');
	const src = reviewImageFile(eventId, id, 'webp');
	if (!out || !src) return null;
	if (await Bun.file(out).exists()) return out;
	try {
		const bytes = await sharp(src)
			.resize({ width: THUMB_WIDTH, withoutEnlargement: true })
			.webp({ quality: 76 })
			.toBuffer();
		const tmp = `${out}.${crypto.randomUUID()}.tmp`;
		await Bun.write(tmp, bytes);
		await rename(tmp, out);
		return out;
	} catch {
		return null;
	}
}

const thumbPlaceholder = async (eventId: string, id: string) =>
	placeholderOf(await reviewThumb(eventId, id));

export const reviewOf = (eventId: string): ReviewRow | null =>
	db().select().from(reviews).where(eq(reviews.eventId, eventId)).get() ?? null;

/** Saves the text; `publish` true/false publishes or takes it down, undefined keeps the state. */
export function saveReview(eventId: string, body: string, publish?: boolean): ReviewRow {
	const now = new Date();
	const old = reviewOf(eventId);
	const publishedAt =
		publish === undefined ? (old?.publishedAt ?? null) : publish ? (old?.publishedAt ?? now) : null;
	return db()
		.insert(reviews)
		.values({ eventId, body, publishedAt, updatedAt: now })
		.onConflictDoUpdate({ target: reviews.eventId, set: { body, publishedAt, updatedAt: now } })
		.returning()
		.get();
}

/** What the event page shows: null unless published and not empty. */
export async function publicReview(eventId: string) {
	const row = reviewOf(eventId);
	if (!row?.publishedAt || !row.body.trim()) return null;
	const ids = reviewImageIds(row.body, eventId);
	const placeholders = new Map<string, Placeholder>();
	await Promise.all(
		ids.map(async (id) => {
			const p = await placeholderOf(reviewImageFile(eventId, id, 'webp'));
			if (p) placeholders.set(id, p);
		})
	);
	return {
		html: renderReview(row.body, eventId, placeholders),
		excerpt: reviewExcerpt(row.body),
		image: ids[0] ?? null,
		publishedAt: row.publishedAt
	};
}

/** Opening lines and first picture (its id) of a published review. */
export function reviewSummary(eventId: string) {
	const row = reviewOf(eventId);
	if (!row?.publishedAt || !row.body.trim()) return null;
	return { excerpt: reviewExcerpt(row.body), image: reviewImageIds(row.body, eventId)[0] ?? null };
}

/** For the past-event cards: opening lines and first picture (small copy) of published reviews. */
export async function reviewTeasers(
	eventIds: string[]
): Promise<Map<string, { excerpt: string; image: { src: string; blur: string | null } | null }>> {
	if (!eventIds.length) return new Map();
	const rows = db()
		.select()
		.from(reviews)
		.where(and(inArray(reviews.eventId, eventIds), isNotNull(reviews.publishedAt)))
		.all();
	return new Map(
		await Promise.all(
			rows
				.filter((r) => r.body.trim())
				.map(async (r) => {
					const first = reviewImageIds(r.body, r.eventId)[0];
					const image = first
						? {
								src: `${reviewImageUrl(r.eventId, first)}?thumb`,
								blur: (await thumbPlaceholder(r.eventId, first))?.blur ?? null
							}
						: null;
					return [r.eventId, { excerpt: reviewExcerpt(r.body, 140), image }] as const;
				})
		)
	);
}

export interface ReviewPhoto {
	src: string;
	/** Size and blurred stand-in, so the strip has its final width before the photos load. */
	placeholder: Placeholder | null;
	caption: string;
	eventSlug: string;
	eventName: string;
}

/** Pictures of published reviews, newest event first (for the home page carousel). */
export async function recentReviewPhotos(limit = 24): Promise<ReviewPhoto[]> {
	const rows = db()
		.select({ body: reviews.body, event: events })
		.from(reviews)
		.innerJoin(events, eq(events.id, reviews.eventId))
		.where(and(isNotNull(reviews.publishedAt), eq(events.published, true)))
		.orderBy(desc(events.startsAt))
		.all();
	const photos = rows
		.flatMap(({ body, event }) => reviewPictures(body, event.id).map((p) => ({ ...p, event })))
		.slice(0, limit);
	return Promise.all(
		photos.map(async ({ id, caption, event }) => ({
			src: `${reviewImageUrl(event.id, id)}?thumb`,
			placeholder: await thumbPlaceholder(event.id, id),
			caption,
			eventSlug: event.slug,
			eventName: event.name
		}))
	);
}

/** May the public load this picture? Only when the published review uses it. */
export function imageIsPublic(eventId: string, id: string): boolean {
	const row = reviewOf(eventId);
	return !!row?.publishedAt && reviewImageIds(row.body, eventId).includes(id);
}

/** Re-encodes and stores an uploaded picture; returns its id. */
export async function storeReviewImage(eventId: string, bytes: Uint8Array): Promise<string> {
	const id = crypto.randomUUID();
	const dir = reviewDir(eventId);
	let page: Buffer, preview: Buffer;
	try {
		const img = () => sharp(bytes, { limitInputPixels: 80_000_000 }).rotate();
		[page, preview] = await Promise.all([
			img()
				.resize({ width: PAGE_WIDTH, withoutEnlargement: true })
				.webp({ quality: 80 })
				.toBuffer(),
			img()
				.resize({ width: PREVIEW_WIDTH, withoutEnlargement: true })
				.flatten({ background: '#ffffff' })
				.jpeg({ quality: 82, mozjpeg: true })
				.toBuffer()
		]);
	} catch {
		throw new Error('That file isn’t a picture we can read. Use a JPEG, PNG or WebP.');
	}
	await mkdir(dir, { recursive: true });
	for (const [format, out] of [
		['webp', page],
		['jpeg', preview]
	] as const) {
		const file = reviewImageFile(eventId, id, format)!;
		const tmp = `${file}.${crypto.randomUUID()}.tmp`;
		await Bun.write(tmp, out);
		await rename(tmp, file);
	}
	return id;
}

/** Uploaded pictures, newest first. */
export async function reviewImages(eventId: string): Promise<string[]> {
	const names = await readdir(reviewDir(eventId)).catch(() => [] as string[]);
	const ids = names
		.filter((n) => n.endsWith('.webp') && !n.endsWith('.thumb.webp'))
		.map((n) => n.slice(0, -5));
	const at = await Promise.all(
		ids.map(async (id) => (await stat(reviewImageFile(eventId, id, 'webp')!)).mtimeMs)
	);
	return ids
		.map((id, i) => ({ id, at: at[i]! }))
		.sort((a, b) => b.at - a.at)
		.map((x) => x.id);
}

export async function deleteReviewImage(eventId: string, id: string) {
	for (const format of ['webp', 'jpeg', 'thumb'] as const) {
		const file = reviewImageFile(eventId, id, format);
		if (file) await rm(file, { force: true });
	}
}

// ----- AI draft -----

const SYSTEM = `You write the short review of a past event of OurBusan.vibe, a community in Busan,
Korea that runs "vibe coding" events: people build something with AI tools in one afternoon, in teams
or alone, then show or pitch it. The review goes on the event's page, like a short blog post for people
who were there and people who are curious about the next one.

Style: English, warm and concrete, short sentences and paragraphs, no hype words, no emoji. About
150 to 300 words. Markdown: plain paragraphs, at most two "##" subheadings, and a short bullet list of
the projects if there are several. Link a project's name to its link when it has one. No title (the
page has one), no images.

Never invent facts: no quotes, names, numbers, weather, food, sponsors or anecdotes you weren't given.
Use only the event details, the projects and the organiser's notes. If little is known, write less.
If there is a current draft, improve it with the notes and keep every picture line
("![...](/reviews/...)") exactly as it is, in about the same place.`;

export async function draftReview(
	event: EventRow,
	results: PublishPayload | null,
	notes: string,
	current: string
): Promise<string> {
	const projects = showcaseItems([{ event, results }]).map((i) => ({
		name: i.project.name,
		tagline: i.project.tagline,
		by: i.team ? `${i.team.codename ?? i.team.name} (${i.project.author})` : i.project.author,
		link: i.project.link,
		place: i.rank
	}));
	const facts = {
		name: event.name,
		date: event.startsAt ? formatDate(event.startsAt) : null,
		venue: event.venue,
		tagline: event.tagline,
		description: event.description,
		builders: results?.event.participantCount || null,
		teams: results?.event.teamCount || null,
		pitchVote: !!results?.ranking.length,
		projects
	};
	const out = await aiJson({
		name: 'event_review',
		jsonSchema: {
			type: 'object',
			additionalProperties: false,
			required: ['markdown'],
			properties: { markdown: { type: 'string' } }
		},
		validate: z.object({ markdown: z.string().trim().min(1).max(REVIEW_MAX_CHARS) }),
		messages: [
			{ role: 'system', content: SYSTEM },
			{
				role: 'user',
				content: [
					`Event:\n${JSON.stringify(facts, null, 2)}`,
					`Organiser's notes:\n${notes || '(none)'}`,
					current.trim() ? `Current draft:\n${current}` : ''
				]
					.filter(Boolean)
					.join('\n\n')
			}
		]
	});
	return out.markdown;
}
