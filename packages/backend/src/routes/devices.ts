import { DEVICE_CODE_LENGTH, DeviceCodeBody, JOIN_CODE_ALPHABET, type DeviceCodeDTO, type DeviceCodeInfoDTO } from 'common';
import { and, eq, gt, lt, or } from 'drizzle-orm';
import type { App, Routes } from '../app';
import { requireEventManager, type Event } from '../auth/guards';
import { createSession, getSessionUser, hashToken } from '../auth/session';
import { deviceCodes, events, participants, sessions, users } from '../db/schema';
import { userDTO } from '../dto';
import { conflict, json, notFound, parseBody } from '../http';
import { requireParticipant } from './attendee';

/*
Moving an attendee to another device. A manager (or the attendee) makes a one-time code; the new device
claims it, continues as the same person, and every older session of theirs ends.
Attendee accounts only: otherwise a manager could sign in as an admin who joined the event.
*/

export const DEVICE_CODE_TTL_MS = 10 * 60_000;

export function deviceRoutes(app: App): Routes {
	const { db } = app;

	function issue(event: Event, participant: typeof participants.$inferSelect): DeviceCodeDTO {
		const account = db.select().from(users).where(eq(users.id, participant.userId)).get()!;
		if (account.role !== 'attendee') throw conflict('This person has a staff account: they sign in with their email and password');
		if (participant.status === 'rejected') throw conflict('This person was turned away');
		const bytes = crypto.getRandomValues(new Uint8Array(DEVICE_CODE_LENGTH));
		const code = Array.from(bytes, (b) => JOIN_CODE_ALPHABET[b % JOIN_CODE_ALPHABET.length]).join('');
		const now = Date.now();
		const expiresAt = new Date(now + DEVICE_CODE_TTL_MS);
		db.transaction((tx) => {
			// A new code replaces the person's earlier one.
			tx.delete(deviceCodes).where(or(eq(deviceCodes.userId, account.id), lt(deviceCodes.expiresAt, new Date(now)))).run();
			tx.insert(deviceCodes).values({ id: hashToken(code), userId: account.id, eventId: event.id, participantId: participant.id, expiresAt }).run();
		});
		return { code, path: `/move?code=${code}`, expiresAt: expiresAt.getTime(), serverTime: now };
	}

	const valid = (code: string) => and(eq(deviceCodes.id, hashToken(code)), gt(deviceCodes.expiresAt, new Date()));
	const gone = () => notFound('This code is used up or has expired. Ask for a new one');

	return {
		'/api/events/:id/participants/:pid/device-code': {
			POST: (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				const p = db.select().from(participants).where(and(eq(participants.id, req.params.pid!), eq(participants.eventId, event.id))).get();
				if (!p) throw notFound('Participant not found');
				return json(issue(event, p), { status: 201 });
			}
		},
		'/api/e/:slug/device-code': {
			POST: (req) => {
				const { event, participant } = requireParticipant(app, req, req.params.slug!);
				return json(issue(event, participant), { status: 201 });
			}
		},
		'/api/device-code/check': {
			POST: async (req) => {
				const { code } = await parseBody(req, DeviceCodeBody);
				const row = db
					.select({ displayName: users.displayName, eventName: events.name })
					.from(deviceCodes)
					.innerJoin(users, eq(users.id, deviceCodes.userId))
					.innerJoin(events, eq(events.id, deviceCodes.eventId))
					.where(valid(code))
					.get();
				if (!row) throw gone();
				return json(row satisfies DeviceCodeInfoDTO);
			}
		},
		'/api/device-code/claim': {
			POST: async (req) => {
				const { code } = await parseBody(req, DeviceCodeBody);
				const current = getSessionUser(db, req);
				// Don't let a host trying out the QR lose their own sign-in.
				if (current && current.role !== 'attendee') throw conflict('You are signed in as a host here. Scan the code with the attendee’s phone');
				const moved = db.transaction((tx) => {
					// Deleting the row is the claim: only one device can win.
					const row = tx.delete(deviceCodes).where(valid(code)).returning().get();
					if (!row) return null;
					tx.delete(sessions).where(eq(sessions.userId, row.userId)).run();
					return row;
				});
				if (!moved) throw gone();
				const user = db.select().from(users).where(eq(users.id, moved.userId)).get()!;
				const event = db.select().from(events).where(eq(events.id, moved.eventId)).get()!;
				app.live.toUser(user.id, { type: 'session.moved' });
				app.live.toManagers(event.id, { type: 'participant.moved', eventId: event.id, participantId: moved.participantId });
				return json({ user: userDTO(user), slug: event.slug }, { headers: { 'Set-Cookie': createSession(db, user.id, app.env.secureCookies) } });
			}
		}
	};
}
