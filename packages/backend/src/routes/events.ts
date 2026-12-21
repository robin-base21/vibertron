import { CreateEventBody, ManagerProjectBody, RenameBody, UpdateEventBody, type PairingDTO } from 'common';
import { desc, eq, or } from 'drizzle-orm';
import type { App, Routes } from '../app';
import { requireEventManager, requireRole, type Event } from '../auth/guards';
import { randomToken } from '../auth/session';
import { events, pairings, participants, projects, teamMembers, teams, users } from '../db/schema';
import { eventDTO, pairingDTO, participantDTO, participantDTOs, projectForParticipant, teamDTO } from '../dto';
import { conflict, json, notFound, parseBody } from '../http';
import { notifyEvent, notifyPairing, notifyParticipants, notifyProject } from '../live/notify';
import { deleteDecks, dropFromBallots, saveProject } from '../projects';

export function slugify(name: string): string {
	const base = name
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 32)
		.replace(/-+$/, '');
	return base.length >= 3 ? base : `event${base ? `-${base}` : ''}`;
}

export function eventRoutes(app: App): Routes {
	const { db } = app;
	const slugTaken = (slug: string) => !!db.select({ id: events.id }).from(events).where(eq(events.slug, slug)).get();

	/** A participant of this event. */
	const requireOwn = (event: Event, participantId: string) => {
		const p = db.select().from(participants).where(eq(participants.id, participantId)).get();
		if (!p || p.eventId !== event.id) throw notFound('Participant not found');
		return p;
	};

	const uniqueSlug = (name: string) => {
		const base = slugify(name);
		if (!slugTaken(base)) return base;
		for (let i = 2; i < 100; i++) {
			const s = `${base}-${i}`;
			if (!slugTaken(s)) return s;
		}
		return `${base}-${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
	};

	return {
		'/api/events': {
			GET: (req) => {
				const user = requireRole(app, req, 'manager');
				const q = db.select().from(events);
				const rows = (user.role === 'admin' ? q : q.where(eq(events.managerId, user.id))).orderBy(desc(events.createdAt)).all();
				return json({ events: rows.map((e) => eventDTO(db, e)) });
			},
			POST: async (req) => {
				const user = requireRole(app, req, 'manager');
				const body = await parseBody(req, CreateEventBody);
				if (body.slug && slugTaken(body.slug)) throw conflict('Slug already in use');
				const event = db
					.insert(events)
					.values({
						id: crypto.randomUUID(),
						managerId: user.id,
						name: body.name,
						slug: body.slug ?? uniqueSlug(body.name),
						joinSecret: randomToken(32)
					})
					.returning()
					.get();
				return json({ event: eventDTO(db, event) }, { status: 201 });
			}
		},
		'/api/events/:id': {
			GET: (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				return json({ event: eventDTO(db, event) });
			},
			PATCH: async (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				const body = await parseBody(req, UpdateEventBody);
				if (body.status && event.status !== body.status && !['draft', 'open'].includes(event.status)) {
					throw conflict(`Event is ${event.status}; status can only change between draft and open`);
				}
				const patch: Partial<typeof events.$inferInsert> = {};
				if (body.name) patch.name = body.name;
				if (body.status) patch.status = body.status;
				const updated = Object.keys(patch).length ? db.update(events).set(patch).where(eq(events.id, event.id)).returning().get()! : event;
				notifyEvent(app, updated);
				return json({ event: eventDTO(db, updated) });
			},
			DELETE: (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				db.delete(events).where(eq(events.id, event.id)).run();
				return json({ ok: true });
			}
		},
		'/api/events/:id/participants': {
			GET: (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				return json({ participants: participantDTOs(db, event.id) });
			}
		},
		'/api/events/:id/participants/:pid': {
			PATCH: async (req) => {
				const { user, event } = requireEventManager(app, req, req.params.id!);
				const p = requireOwn(event, req.params.pid!);
				const { displayName } = await parseBody(req, RenameBody);
				const account = db.select().from(users).where(eq(users.id, p.userId)).get()!;
				// A manager's or admin's name belongs to their account, not to this event.
				if (account.role !== 'attendee' && account.id !== user.id) throw conflict('This person has a staff account; an admin can rename them');
				db.update(users).set({ displayName }).where(eq(users.id, p.userId)).run();
				const participant = participantDTO(db, p.id)!;
				notifyParticipants(app, event.id);
				app.live.toUser(p.userId, { type: 'participant.updated', participant });
				const team = participant.teamId ? teamDTO(db, participant.teamId) : null;
				if (team) app.live.toEvent(event.id, { type: 'team.updated', team });
				const project = projectForParticipant(db, p.id);
				if (project) notifyProject(app, event, project);
				return json({ participant });
			},
			DELETE: async (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				const p = requireOwn(event, req.params.pid!);
				const project = db.select({ id: projects.id, deckRef: projects.deckRef }).from(projects).where(eq(projects.participantId, p.id)).get();
				if (project && (event.votingPhase === 'pitch' || event.votingPhase === 'results')) {
					throw conflict('Their project is part of the voting. Reopen the team round first');
				}
				const affected = db
					.select({ id: pairings.id })
					.from(pairings)
					.where(or(eq(pairings.fromParticipantId, p.id), eq(pairings.toParticipantId, p.id)))
					.all()
					.map((r) => pairingDTO(db, r.id))
					.filter((d): d is PairingDTO => !!d);
				// Notify while both users are still resolvable, then delete (pairings cascade).
				for (const d of affected) notifyPairing(app, d, true);
				db.transaction((tx) => {
					const seat = tx.select({ teamId: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.participantId, p.id)).get();
					if (project) dropFromBallots(tx, event.id, project.id);
					tx.delete(participants).where(eq(participants.id, p.id)).run();
					if (!seat) return;
					// Their station is free again; a team never stays behind empty.
					const left = tx.select({ s: teamMembers.stationId }).from(teamMembers).where(eq(teamMembers.teamId, seat.teamId)).all();
					if (left.length === 0) tx.delete(teams).where(eq(teams.id, seat.teamId)).run();
					else tx.update(teams).set({ stationIds: JSON.stringify(left.map((r) => r.s).sort()) }).where(eq(teams.id, seat.teamId)).run();
				});
				if (project) await deleteDecks(app, [project.deckRef]);
				notifyParticipants(app, event.id);
				app.live.toEvent(event.id, { type: 'event.refresh', eventId: event.id });
				return json({ ok: true });
			}
		},
		'/api/events/:id/participants/:pid/project': {
			PUT: async (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				const p = requireOwn(event, req.params.pid!);
				const body = await parseBody(req, ManagerProjectBody);
				const seat = db.select({ teamId: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.participantId, p.id)).get();
				if (!seat) throw conflict('Projects belong to people on a team');
				const exists = db.select({ id: projects.id }).from(projects).where(eq(projects.participantId, p.id)).get();
				// A new project would change what everyone is ranking.
				if (!exists && event.votingPhase !== 'none') throw conflict('Voting has started: no new projects can be added');
				return json({ project: saveProject(app, event, p.id, seat.teamId, body) });
			}
		}
	};
}
