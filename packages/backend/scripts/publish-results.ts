/*
Push the results of an event that didn't run in the event app (say, from a group chat) to the public
site, through the same signed publish API as "Publish to site" (common/src/publish.ts).

  bun run publish:results scripts/past-events/wellness.json            to SITE_PUBLISH_URL from .env
  bun run publish:results scripts/past-events/*.json --dry-run         check and print, send nothing

Production: SITE_PUBLISH_URL=https://vibe.ourbusan.life/api/results SITE_PUBLISH_SECRET=… bun run …
(the site's secret; the variables given on the command line win over .env).

Re-running replaces what the site has for that event id, so fix the file and push again. Curation done
on the site (hidden, featured, text edits) is kept apart and survives. Receiving results closes the
event's signups on the site, so only push past events.
*/
import { PUBLISH_SIGNATURE_HEADER, PublishPayload, deckSignatureInput, sha256Hex, signPayload } from 'common';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';

const Id = z.string().regex(/^[\w-]{1,64}$/);
const When = z.string().datetime({ offset: true });

const EventFile = z.object({
	/** Stable id; re-pushing with the same id replaces the event's results. */
	id: Id,
	/** A site event whose "Vibertron slug" is this gets the results; else the site makes a page. */
	slug: z.string().regex(/^[a-z0-9-]{3,60}$/),
	name: z.string().min(1),
	startedAt: When.nullable().default(null),
	endedAt: When.nullable().default(null),
	participantCount: z.number().int().min(0).default(0),
	teams: z.array(z.object({ id: Id, name: z.string().min(1), color: z.string().regex(/^#[0-9a-f]{6}$/i) })).default([]),
	projects: z.array(
		z.object({
			id: Id,
			name: z.string().min(1),
			tagline: z.string().nullable().default(null),
			author: z.string().min(1),
			link: z.string().url().nullable().default(null),
			team: Id.optional(),
			/** Slides PDF, relative to the JSON file. */
			deck: z.string().optional()
		})
	),
	/** Final ranking, if there was one. */
	ranking: z.array(z.object({ rank: z.number().int().min(1), project: Id, points: z.number().default(0) })).default([])
});

const { values: args, positionals: files } = parseArgs({
	options: { 'dry-run': { type: 'boolean', default: false } },
	allowPositionals: true,
	strict: true
});

async function main() {
	if (!files.length) throw new Error('Give one or more event JSON files');
	const url = process.env.SITE_PUBLISH_URL;
	const secret = process.env.SITE_PUBLISH_SECRET;
	if (!args['dry-run'] && (!url || !secret)) throw new Error('Set SITE_PUBLISH_URL and SITE_PUBLISH_SECRET');

	for (const file of files) {
		const raw = EventFile.safeParse(await Bun.file(file).json());
		if (!raw.success) throw new Error(`${file}: ${raw.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
		const e = raw.data;
		const projectIds = new Set(e.projects.map((p) => p.id));
		const teamIds = new Set(e.teams.map((t) => t.id));
		if (projectIds.size !== e.projects.length) throw new Error(`${file}: duplicate project id`);
		const todo = e.projects.filter((p) => /\bTODO\b/.test(`${p.name} ${p.tagline ?? ''} ${p.author}`));
		if (todo.length && !args['dry-run']) throw new Error(`${file}: fill in the TODOs first (${todo.map((p) => p.id).join(', ')})`);
		for (const p of e.projects) if (p.team && !teamIds.has(p.team)) throw new Error(`${file}: ${p.id} has unknown team ${p.team}`);
		for (const r of e.ranking) if (!projectIds.has(r.project)) throw new Error(`${file}: ranking names unknown project ${r.project}`);

		const decks = new Map<string, Uint8Array<ArrayBuffer>>();
		for (const p of e.projects) {
			if (!p.deck) continue;
			const path = resolve(dirname(file), p.deck);
			const bytes = new Uint8Array(await Bun.file(path).arrayBuffer());
			if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error(`${path} is not a PDF`);
			decks.set(p.id, bytes);
		}

		const payload = PublishPayload.parse({
			version: 1,
			sentAt: Date.now(),
			event: {
				id: e.id,
				slug: e.slug,
				name: e.name,
				startedAt: e.startedAt ? Date.parse(e.startedAt) : null,
				endedAt: e.endedAt ? Date.parse(e.endedAt) : null,
				participantCount: e.participantCount,
				teamCount: e.teams.length
			},
			teams: e.teams.map((t) => ({ id: t.id, name: t.name, codename: null, color: t.color, striped: false })),
			projects: e.projects.map((p) => ({
				id: p.id,
				// Solo builders have no team; the site shows no team line for them.
				teamId: p.team ?? '',
				name: p.name,
				tagline: p.tagline,
				author: p.author,
				link: p.link,
				hasDeck: decks.has(p.id)
			})),
			ranking: e.ranking.map((r) => ({
				rank: r.rank,
				points: r.points,
				teamId: e.projects.find((p) => p.id === r.project)?.team ?? '',
				projectId: r.project
			}))
		});

		console.log(`${e.name}: ${payload.projects.length} projects, ${decks.size} slides, ${payload.ranking.length} ranked`);
		if (args['dry-run']) {
			for (const p of payload.projects) console.log(`  ${p.name} · ${p.author}${p.link ? ` · ${p.link}` : ''}`);
			continue;
		}

		const body = JSON.stringify(payload);
		const send = async (to: string, init: RequestInit) => {
			const res = await fetch(to, { ...init, signal: AbortSignal.timeout(60_000) });
			const text = await res.text();
			if (!res.ok) throw new Error(`${init.method} ${to} -> ${res.status}: ${text.slice(0, 200)}`);
			return text;
		};
		const answer = JSON.parse(
			await send(url!, {
				method: 'POST',
				headers: { 'content-type': 'application/json', [PUBLISH_SIGNATURE_HEADER]: await signPayload(secret!, body) },
				body
			})
		);
		for (const [projectId, pdf] of decks) {
			const signature = await signPayload(secret!, deckSignatureInput(e.id, projectId, await sha256Hex(pdf)));
			await send(`${url!.replace(/\/$/, '')}/decks/${encodeURIComponent(e.id)}/${encodeURIComponent(projectId)}`, {
				method: 'PUT',
				headers: { 'content-type': 'application/pdf', [PUBLISH_SIGNATURE_HEADER]: signature },
				body: pdf
			});
		}
		console.log(`  -> ${new URL(url!).origin}/events/${answer.slug}`);
	}
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
