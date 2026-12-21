import {
	BallotBody,
	DECK_MAX_BYTES,
	ProjectBody,
	ShowcaseBody,
	VotingActionBody,
	deckOpen,
	groupEligibleVoters,
	hashSeed,
	pitchEligibleVoters,
	submissionsVisible,
	tally,
	validateRanking,
	type TallyRow,
	type VotingPhase
} from 'common';
import { join } from 'node:path';
import { and, eq } from 'drizzle-orm';
import type { BunRequest } from 'bun';
import type { App, Routes } from '../app';
import { canManage, requireEventManager, type Event } from '../auth/guards';
import { getSessionUser } from '../auth/session';
import { ballots, events, participants, projects, teamMembers, votingResults } from '../db/schema';
import { eventDTO, pitchProjects, projectDTO, projectDTOs, teamRosters, votingState, type GroupResult } from '../dto';
import { HttpError, badRequest, conflict, forbidden, json, notFound, parseBody } from '../http';
import { notifyEvent, notifyProject, notifySubmissions } from '../live/notify';
import { deleteDecks, saveProject } from '../projects';
import { requireParticipant } from './attendee';
import { endedAt } from './launch';

// Phase 6: one project per participant, a team round and a pitch round (rules in common/src/voting.ts).

/** Atomically move the event from one voting phase to the next; null when another request won. */
function casPhase(app: App, eventId: string, from: VotingPhase, to: VotingPhase): Event | null {
	return (
		app.db
			.update(events)
			.set({ votingPhase: to })
			.where(and(eq(events.id, eventId), eq(events.votingPhase, from)))
			.returning()
			.get() ?? null
	);
}

function notifyVoting(app: App, event: Event, phaseChanged: boolean) {
	app.live.toEvent(event.id, { type: 'voting.updated', eventId: event.id, voting: votingState(app.db, event) });
	if (phaseChanged) notifyEvent(app, event);
}

const rankingsOf = (rows: { ranking: string }[]) => rows.map((r) => JSON.parse(r.ranking) as string[]);

/**
 * group -> pitch: tally each team, freeze the result and the pitch list (team order).
 * Returns the updated event, or null when the phase had already moved on.
 */
export function closeGroup(app: App, eventId: string): Event | null {
	const { db } = app;
	return db.transaction((tx) => {
		const event = casPhase(app, eventId, 'group', 'pitch');
		if (!event) return null;
		const all = projectDTOs(db, eventId);
		const groupBallots = tx
			.select({ teamId: ballots.teamId, ranking: ballots.ranking })
			.from(ballots)
			.where(and(eq(ballots.eventId, eventId), eq(ballots.round, 'group')))
			.all();
		const result: GroupResult = { teams: {}, pitches: [] };
		for (const { teamId } of teamRosters(db, eventId)) {
			const ids = all.filter((p) => p.teamId === teamId).map((p) => p.id);
			if (ids.length === 0) continue;
			const rows = tally(
				ids,
				rankingsOf(groupBallots.filter((b) => b.teamId === teamId)),
				hashSeed(event.seed, teamId)
			);
			result.teams[teamId] = rows;
			result.pitches.push(rows[0]!.projectId);
		}
		tx.insert(votingResults).values({ eventId, round: 'group', json: JSON.stringify(result) }).run();
		// After a reopened team round: pitch ballots stay only while they rank exactly these pitches.
		const pitchBallots = tx
			.select({ id: ballots.id, ranking: ballots.ranking })
			.from(ballots)
			.where(and(eq(ballots.eventId, eventId), eq(ballots.round, 'pitch')))
			.all();
		for (const b of pitchBallots) {
			if (validateRanking(JSON.parse(b.ranking), result.pitches)) tx.delete(ballots).where(eq(ballots.id, b.id)).run();
		}
		return event;
	});
}

/** pitch -> results: tally the pitch ballots and freeze them. */
export function closePitch(app: App, eventId: string): Event | null {
	const { db } = app;
	return db.transaction((tx) => {
		const event = casPhase(app, eventId, 'pitch', 'results');
		if (!event) return null;
		const ids = pitchProjects(db, eventId).map((p) => p.id);
		const rows: TallyRow[] = tally(
			ids,
			rankingsOf(
				tx
					.select({ ranking: ballots.ranking })
					.from(ballots)
					.where(and(eq(ballots.eventId, eventId), eq(ballots.round, 'pitch')))
					.all()
			),
			hashSeed(event.seed, 'pitch')
		);
		tx.insert(votingResults).values({ eventId, round: 'pitch', json: JSON.stringify(rows) }).run();
		return event;
	});
}

/** One step back (pitch -> group, results -> pitch): drops the frozen result, keeps the ballots. */
function reopenRound(app: App, eventId: string, round: 'group' | 'pitch'): Event | null {
	return app.db.transaction((tx) => {
		const event = casPhase(app, eventId, round === 'group' ? 'pitch' : 'results', round);
		if (!event) return null;
		tx.delete(votingResults).where(and(eq(votingResults.eventId, eventId), eq(votingResults.round, round))).run();
		if (round === 'pitch') return event;
		// All ballots may be in already, so the next change must not close the round again.
		return tx.update(events).set({ groupAutoClose: false }).where(eq(events.id, eventId)).returning().get()!;
	});
}

/** Closes the group round when every voting team has all its ballots in (also when no team votes). */
function maybeAutoCloseGroup(app: App, event: Event): Event | null {
	const state = votingState(app.db, event);
	if (state.phase !== 'group' || !state.group.autoClose || state.group.teamsDone < state.group.teamsTotal) return null;
	return closeGroup(app, event.id);
}

/** Before a first or repeated team round: everyone votes, and the round closes by itself again. */
function freshRound(tx: Pick<App['db'], 'update'>, eventId: string) {
	tx.update(events).set({ groupAutoClose: true }).where(eq(events.id, eventId)).run();
	tx.update(participants).set({ skipsGroupVote: false }).where(eq(participants.eventId, eventId)).run();
}

export function votingRoutes(app: App): Routes {
	const { db } = app;

	const deckPath = (ref: string) => join(app.env.uploadDir, ref);

	/** The caller's own project while its PDF can still change (until the pitch round opens). */
	function requireDeckWindow(req: BunRequest) {
		const { event, participant } = requireParticipant(app, req, req.params.slug!);
		if (event.status !== 'live' && event.status !== 'ended') throw conflict('Projects can be submitted once the event is live');
		if (!deckOpen(event.votingPhase)) throw conflict('Presentations are locked once pitch voting opens');
		const project = db.select().from(projects).where(eq(projects.participantId, participant.id)).get();
		if (!project) throw conflict('Name your project first');
		return { event, project };
	}

	const teamOf = (participantId: string) =>
		db.select({ teamId: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.participantId, participantId)).get()?.teamId ?? null;

	return {
		'/api/e/:slug/project': {
			PUT: async (req) => {
				const { event, participant } = requireParticipant(app, req, req.params.slug!);
				const body = await parseBody(req, ProjectBody);
				if (event.status !== 'live' && event.status !== 'ended') throw conflict('Projects can be named once the event is live');
				if (event.votingPhase !== 'none') throw conflict('Projects are locked once voting has started');
				const teamId = teamOf(participant.id);
				if (!teamId) throw forbidden('You are not on a team');
				const project = saveProject(app, event, participant.id, teamId, body);
				return json({ project });
			}
		},
		'/api/e/:slug/project/showcase': {
			PUT: async (req) => {
				const { event, participant } = requireParticipant(app, req, req.params.slug!);
				const { showcase } = await parseBody(req, ShowcaseBody);
				// Changeable any time: a new "Publish to site" picks up the latest choices.
				const row = db.update(projects).set({ showcase }).where(eq(projects.participantId, participant.id)).returning({ id: projects.id }).get();
				if (!row) throw conflict('Name your project first');
				const project = projectDTO(db, row.id)!;
				notifyProject(app, event, project);
				return json({ project });
			}
		},
		'/api/e/:slug/project/deck': {
			PUT: async (req) => {
				const { event, project } = requireDeckWindow(req);
				const length = Number(req.headers.get('content-length') ?? 0);
				if (length > DECK_MAX_BYTES + 64 * 1024) throw new HttpError(413, 'too_large', 'The PDF must be at most 20 MB');
				const form = await req.formData().catch(() => null);
				if (!form) throw badRequest('Expected multipart/form-data');
				const file = form.get('file');
				if (!(file instanceof Blob)) throw badRequest('Missing "file" field');
				if (file.size > DECK_MAX_BYTES) throw new HttpError(413, 'too_large', 'The PDF must be at most 20 MB');
				const bytes = new Uint8Array(await file.arrayBuffer());
				// Trust the bytes, not the file name or the browser's type.
				if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') {
					throw new HttpError(415, 'unsupported_media_type', 'Only PDF files can be uploaded');
				}
				const ref = `deck-${Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex')}.pdf`;
				await Bun.write(deckPath(ref), bytes);
				db.update(projects).set({ deckRef: ref, deckSize: bytes.length, updatedAt: new Date() }).where(eq(projects.id, project.id)).run();
				await deleteDecks(app, [project.deckRef]);
				const dto = projectDTO(db, project.id)!;
				notifyProject(app, event, dto);
				return json({ project: dto });
			},
			DELETE: async (req) => {
				const { event, project } = requireDeckWindow(req);
				db.update(projects).set({ deckRef: null, deckSize: null, updatedAt: new Date() }).where(eq(projects.id, project.id)).run();
				await deleteDecks(app, [project.deckRef]);
				const dto = projectDTO(db, project.id)!;
				notifyProject(app, event, dto);
				return json({ project: dto });
			}
		},
		'/api/projects/:id/deck': {
			GET: async (req) => {
				const project = db.select().from(projects).where(eq(projects.id, req.params.id!)).get();
				if (!project?.deckRef) throw notFound('No presentation');
				const event = db.select().from(events).where(eq(events.id, project.eventId)).get()!;
				if (!submissionsVisible(event.votingPhase)) {
					// Before voting: only the author and the event's managers.
					const user = getSessionUser(db, req);
					const author = db.select({ userId: participants.userId }).from(participants).where(eq(participants.id, project.participantId)).get();
					if (!user || (user.id !== author?.userId && !canManage(user, event))) throw notFound('No presentation');
				}
				const file = Bun.file(deckPath(project.deckRef));
				if (!(await file.exists())) throw notFound('No presentation');
				const filename = `${project.name.replace(/[^\w .-]+/g, '').trim() || 'presentation'}.pdf`;
				return new Response(file, {
					headers: {
						'Content-Type': 'application/pdf',
						'Content-Disposition': `inline; filename="${filename}"`,
						'Cache-Control': 'private, no-cache',
						'X-Content-Type-Options': 'nosniff',
						// PDFs can carry scripts; never let one run with the app's origin.
						'Content-Security-Policy': 'sandbox'
					}
				});
			}
		},
		'/api/e/:slug/ballot': {
			PUT: async (req) => {
				const { event, participant } = requireParticipant(app, req, req.params.slug!);
				const body = await parseBody(req, BallotBody);
				if (event.votingPhase !== body.round) {
					throw conflict(event.votingPhase === 'none' ? 'Voting has not started' : `The ${body.round} round is not open (phase: ${event.votingPhase})`);
				}
				const teamId = teamOf(participant.id);
				if (!teamId) throw forbidden('You are not on a team');

				let candidates: string[];
				if (body.round === 'group') {
					const teamProjects = projectDTOs(db, event.id).filter((p) => p.teamId === teamId);
					const members = teamRosters(db, event.id).find((r) => r.teamId === teamId)?.groupVoterIds ?? [];
					if (!groupEligibleVoters(members, teamProjects).includes(participant.id)) throw forbidden('You do not vote in this round');
					candidates = teamProjects.map((p) => p.id);
				} else {
					const pitches = pitchProjects(db, event.id);
					if (!pitchEligibleVoters([participant.id], pitches).length) throw forbidden('There is only one pitch, nothing to rank');
					candidates = pitches.map((p) => p.id);
				}
				const invalid = validateRanking(body.ranking, candidates);
				if (invalid) throw new HttpError(422, 'invalid_ranking', invalid, { candidates });

				// Re-check the phase inside the write so a ballot cannot land after a concurrent close.
				const saved = db.transaction((tx) => {
					const open = tx
						.select({ id: events.id })
						.from(events)
						.where(and(eq(events.id, event.id), eq(events.votingPhase, body.round)))
						.get();
					if (!open) return false;
					const now = new Date();
					tx.insert(ballots)
						.values({
							id: crypto.randomUUID(),
							eventId: event.id,
							round: body.round,
							voterParticipantId: participant.id,
							teamId: body.round === 'group' ? teamId : null,
							ranking: JSON.stringify(body.ranking),
							updatedAt: now
						})
						.onConflictDoUpdate({
							target: [ballots.eventId, ballots.round, ballots.voterParticipantId],
							set: { ranking: JSON.stringify(body.ranking), updatedAt: now }
						})
						.run();
					return true;
				});
				if (!saved) throw conflict(`The ${body.round} round has closed`);

				const closed = body.round === 'group' ? maybeAutoCloseGroup(app, event) : null;
				const current = closed ?? event;
				notifyVoting(app, current, !!closed);
				return json({ ok: true, voting: votingState(db, current) });
			}
		},
		'/api/events/:id/voting': {
			POST: async (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				const { action } = await parseBody(req, VotingActionBody);
				let updated: Event | null = null;

				switch (action) {
					case 'start': {
						if (event.status !== 'live' && event.status !== 'ended') throw conflict('Voting needs a live or ended event');
						if (event.votingPhase !== 'none') throw conflict(`Voting already started (phase: ${event.votingPhase})`);
						if (projectDTOs(db, event.id).length === 0) throw conflict('No projects have been named yet');
						// Starting while the clock still runs ends the build first (the manager confirmed both).
						updated = db.transaction((tx) => {
							if (event.status === 'live') {
								const now = new Date();
								tx.update(events).set({ status: 'ended', endsAt: endedAt(event, now), pausedAt: null }).where(and(eq(events.id, event.id), eq(events.status, 'live'))).run();
							}
							freshRound(tx, event.id);
							return casPhase(app, event.id, 'none', 'group');
						});
						if (!updated) throw conflict('Voting was started concurrently');
						// Teams with fewer than two projects don't vote; if none vote, go straight to pitches.
						updated = maybeAutoCloseGroup(app, updated) ?? updated;
						break;
					}
					case 'close-group':
						if (projectDTOs(db, event.id).length === 0) throw conflict('There are no projects left. Reset voting instead');
						updated = closeGroup(app, event.id);
						if (!updated) throw conflict(`The group round is not open (phase: ${event.votingPhase})`);
						break;
					case 'close-pitch':
						updated = closePitch(app, event.id);
						if (!updated) throw conflict(`The pitch round is not open (phase: ${event.votingPhase})`);
						break;
					case 'reopen-group':
						updated = reopenRound(app, event.id, 'group');
						if (!updated) throw conflict('The team round can be reopened during pitch voting');
						break;
					case 'reopen-pitch':
						updated = reopenRound(app, event.id, 'pitch');
						if (!updated) throw conflict('Pitch voting can be reopened once the winner is revealed');
						break;
					case 'reset':
						updated = db.transaction((tx) => {
							tx.delete(ballots).where(eq(ballots.eventId, event.id)).run();
							tx.delete(votingResults).where(eq(votingResults.eventId, event.id)).run();
							freshRound(tx, event.id);
							return tx.update(events).set({ votingPhase: 'none' }).where(eq(events.id, event.id)).returning().get()!;
						});
						break;
				}

				notifyVoting(app, updated, true);
				if (action === 'start' || action === 'reset') notifySubmissions(app, updated);
				return json({ event: eventDTO(db, updated), voting: votingState(db, updated) });
			}
		}
	};
}
