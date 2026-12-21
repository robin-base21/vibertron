import { LaunchBody, LaunchPreviewBody, TimeBody, assignTeams, changeClock, totalStations, unconfirmedSegments, type LaunchPreviewDTO } from 'common';
import { and, eq, isNull, lte } from 'drizzle-orm';
import type { App, Routes } from '../app';
import { requireEventManager, type Event } from '../auth/guards';
import { events, pairings, participants, projects, teamMembers, teams, votingResults } from '../db/schema';
import { eventDTO, liveSnapshot, loadBlueprint, teamDTOs } from '../dto';
import { HttpError, conflict, json, parseBody } from '../http';
import { notifyEvent, notifyParticipants } from '../live/notify';
import { deleteDecks } from '../projects';

function assignmentInput(app: App, event: Event) {
	const participantIds = app.db
		.select({ id: participants.id })
		.from(participants)
		.where(and(eq(participants.eventId, event.id), eq(participants.status, 'active')))
		.all()
		.map((r) => r.id);
	const pairs = app.db
		.select({ from: pairings.fromParticipantId, to: pairings.toParticipantId })
		.from(pairings)
		.where(and(eq(pairings.eventId, event.id), eq(pairings.accepted, true)))
		.all()
		.map((p): [string, string] => [p.from, p.to]);
	return { participantIds, pairs, blueprint: loadBlueprint(app.db, event.id).blueprint };
}

/** End time of a build stopped now; one whose clock already ran out keeps its own. */
export const endedAt = (event: Event, now: Date) => (event.endsAt && !event.pausedAt && event.endsAt < now ? event.endsAt : now);

/** Marks live events past endsAt as ended (never a paused one). Returns how many were ended. */
export function endExpiredEvents(app: App, now = new Date()): number {
	const expired = app.db
		.update(events)
		.set({ status: 'ended' })
		.where(and(eq(events.status, 'live'), isNull(events.pausedAt), lte(events.endsAt, now)))
		.returning()
		.all();
	for (const e of expired) notifyEvent(app, e);
	return expired.length;
}

export function launchRoutes(app: App): Routes {
	const { db } = app;

	return {
		'/api/events/:id/launch/preview': {
			POST: async (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				const { teamSize } = await parseBody(req, LaunchPreviewBody);
				const { participantIds, pairs, blueprint } = assignmentInput(app, event);
				const n = participantIds.length;
				const preview: LaunchPreviewDTO = {
					ok: false,
					participants: n,
					teams: n ? Math.ceil(n / teamSize) : 0,
					stationsAvailable: blueprint ? totalStations(blueprint) : 0,
					unconfirmedSegments: blueprint ? unconfirmedSegments(blueprint).map((s) => s.name) : []
				};
				if (event.status !== 'open') preview.message = `Event must be open to launch (it is ${event.status})`;
				else if (!blueprint) preview.message = 'Save a blueprint first';
				else {
					const result = assignTeams({ participantIds, pairs, teamSize, blueprint, seed: 1 });
					if (result.ok) preview.ok = true;
					else preview.message = result.message;
				}
				return json(preview);
			}
		},
		'/api/events/:id/launch': {
			POST: async (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				const body = await parseBody(req, LaunchBody);
				if (event.status !== 'open') throw conflict(`Event must be open to launch (it is ${event.status})`);
				const { participantIds, pairs, blueprint } = assignmentInput(app, event);
				if (!blueprint) throw conflict('Save a blueprint first');
				const seed = body.seed ?? Math.floor(Math.random() * 2 ** 31);
				const result = assignTeams({ participantIds, pairs, teamSize: body.teamSize, blueprint, seed });
				if (!result.ok) {
					throw result.error === 'capacity'
						? new HttpError(409, 'capacity', result.message, { needed: result.needed, available: result.available })
						: new HttpError(409, 'invalid', result.message);
				}

				const now = Date.now();
				const updated = db.transaction((tx) => {
					// Guard against a concurrent launch: only one request flips open -> live.
					const flipped = tx
						.update(events)
						.set({
							status: 'live',
							startedAt: new Date(now),
							endsAt: new Date(now + body.durationMin * 60_000),
							pausedAt: null,
							teamSize: body.teamSize,
							durationMin: body.durationMin,
							seed
						})
						.where(and(eq(events.id, event.id), eq(events.status, 'open')))
						.returning()
						.get();
					if (!flipped) throw conflict('Event was launched concurrently');
					tx.delete(teams).where(eq(teams.eventId, event.id)).run();
					for (const t of result.teams) {
						const teamId = crypto.randomUUID();
						tx.insert(teams)
							.values({ id: teamId, eventId: event.id, name: t.name, segmentId: t.segmentId, stationIds: JSON.stringify(t.stationIds), position: t.index })
							.run();
						tx.insert(teamMembers)
							.values(t.memberIds.map((participantId, i) => ({ teamId, participantId, stationId: t.stationIds[i]! })))
							.run();
					}
					return flipped;
				});

				const teamList = teamDTOs(db, event.id);
				app.live.toEvent(event.id, { type: 'launched', snapshot: liveSnapshot(db, updated, false) });
				notifyEvent(app, updated);
				notifyParticipants(app, event.id);
				const userOf = new Map(
					db
						.select({ id: participants.id, userId: participants.userId })
						.from(participants)
						.where(eq(participants.eventId, event.id))
						.all()
						.map((p) => [p.id, p.userId])
				);
				for (const team of teamList) {
					for (const m of team.members) {
						const userId = userOf.get(m.participantId);
						if (userId) app.live.toUser(userId, { type: 'assignment', eventId: event.id, team, stationId: m.stationId });
					}
				}
				return json({ event: eventDTO(db, updated), teams: teamList });
			}
		},
		'/api/events/:id/end': {
			POST: (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				if (event.status !== 'live') throw conflict(`Only live events can be ended (it is ${event.status})`);
				const updated = db.update(events).set({ status: 'ended', endsAt: endedAt(event, new Date()), pausedAt: null }).where(eq(events.id, event.id)).returning().get()!;
				notifyEvent(app, updated);
				return json({ event: eventDTO(db, updated) });
			}
		},
		'/api/events/:id/time': {
			POST: async (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				const change = await parseBody(req, TimeBody);
				if (change.action === 'reopen') {
					if (event.status !== 'ended') throw conflict(`Only an ended event can be reopened (it is ${event.status})`);
					if (event.votingPhase !== 'none') throw conflict('Voting has started. Reset voting before going back to building');
				} else if (event.status !== 'live') {
					throw conflict(event.status === 'ended' ? 'The time is up. Reopen the build to add time' : 'The clock starts at launch');
				}
				const clock = changeClock({ endsAt: event.endsAt?.getTime() ?? null, pausedAt: event.pausedAt?.getTime() ?? null }, change, Date.now());
				if (!clock.ok) throw conflict(clock.message);
				const updated = db
					.update(events)
					.set({ status: 'live', endsAt: clock.endsAt === null ? null : new Date(clock.endsAt), pausedAt: clock.pausedAt === null ? null : new Date(clock.pausedAt) })
					.where(eq(events.id, event.id))
					.returning()
					.get()!;
				notifyEvent(app, updated);
				return json({ event: eventDTO(db, updated) });
			}
		},
		'/api/events/:id/undo-launch': {
			POST: async (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				if (event.status !== 'live' && event.status !== 'ended') throw conflict('The event has not been launched');
				if (event.votingPhase !== 'none') throw conflict('Voting has started. Reset voting before undoing the launch');
				const decks = db.select({ ref: projects.deckRef }).from(projects).where(eq(projects.eventId, event.id)).all().map((r) => r.ref);
				const updated = db.transaction((tx) => {
					// Members, projects, messages and ballots go with their team.
					tx.delete(teams).where(eq(teams.eventId, event.id)).run();
					tx.delete(votingResults).where(eq(votingResults.eventId, event.id)).run();
					// Late arrivals still waiting are simply in the lobby again.
					tx.update(participants)
						.set({ status: 'active' })
						.where(and(eq(participants.eventId, event.id), eq(participants.status, 'pending')))
						.run();
					return tx
						.update(events)
						.set({ status: 'open', startedAt: null, endsAt: null, pausedAt: null, seed: null })
						.where(eq(events.id, event.id))
						.returning()
						.get()!;
				});
				await deleteDecks(app, decks);
				notifyEvent(app, updated);
				notifyParticipants(app, event.id);
				app.live.toEvent(event.id, { type: 'event.refresh', eventId: event.id });
				return json({ event: eventDTO(db, updated) });
			}
		}
	};
}
