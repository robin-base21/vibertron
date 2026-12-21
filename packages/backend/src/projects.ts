import type { ManagerProjectBody, ProjectBody, ProjectDTO } from 'common';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { and, eq, ne, sql } from 'drizzle-orm';
import type { App } from './app';
import type { Event } from './auth/guards';
import { ballots, projects } from './db/schema';
import { projectDTO } from './dto';
import { conflict } from './http';
import { notifyProject } from './live/notify';

/** Creates or updates someone's project (their own edit, or a manager's) and tells everyone. */
export function saveProject(app: App, event: Event, participantId: string, teamId: string, body: ProjectBody | ManagerProjectBody): ProjectDTO {
	const { db } = app;
	const clash = db
		.select({ id: projects.id })
		.from(projects)
		.where(and(eq(projects.eventId, event.id), ne(projects.participantId, participantId), sql`lower(${projects.name}) = lower(${body.name})`))
		.get();
	if (clash) throw conflict('Another project already uses that name');
	const showcase = 'showcase' in body ? body.showcase : undefined;
	const fields = { name: body.name, tagline: body.tagline || null, link: body.link || null, teamId, updatedAt: new Date() };
	const row = db
		.insert(projects)
		.values({ id: crypto.randomUUID(), eventId: event.id, participantId, ...fields, showcase: showcase ?? null })
		.onConflictDoUpdate({ target: projects.participantId, set: { ...fields, ...(showcase === undefined ? {} : { showcase }) } })
		.returning({ id: projects.id })
		.get();
	const project = projectDTO(db, row.id)!;
	notifyProject(app, event, project);
	return project;
}

/** Deletes presentation PDFs from disk (their database rows are gone or point elsewhere already). */
export async function deleteDecks(app: App, refs: (string | null)[]) {
	await Promise.all(refs.map((ref) => ref && unlink(join(app.env.uploadDir, ref)).catch(() => {})));
}

/** Takes a deleted project out of the saved rankings, so the others keep their order and points. */
export function dropFromBallots(db: Pick<App['db'], 'select' | 'update'>, eventId: string, projectId: string) {
	for (const b of db.select({ id: ballots.id, ranking: ballots.ranking }).from(ballots).where(eq(ballots.eventId, eventId)).all()) {
		const ranking = JSON.parse(b.ranking) as string[];
		if (!ranking.includes(projectId)) continue;
		db.update(ballots)
			.set({ ranking: JSON.stringify(ranking.filter((id) => id !== projectId)) })
			.where(eq(ballots.id, b.id))
			.run();
	}
}
