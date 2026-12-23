import { z } from 'zod';
import type { AnnouncementDTO, EventDTO, MessageDTO, PairingDTO, ParticipantDTO, ProjectDTO, PublicEventDTO, TeamDTO, LiveSnapshotDTO, VotingStateDTO } from './api';
import type { Blueprint } from './blueprint';

/*
WebSocket at /ws. The upgrade request carries the session cookie (if any).
Topics (server-side, via server.publish):
  event:{eventId}          public live updates (anyone subscribed with scope 'public')
  event:{eventId}:manage   manager-only updates (event manager or admin)
  user:{userId}            personal updates (pairing requests, team assignment)
Users with a session are auto-subscribed to user:{userId} on open.
*/

export const ClientEvent = z.discriminatedUnion('type', [
	z.object({ type: z.literal('ping') }),
	z.object({ type: z.literal('subscribe'), slug: z.string(), scope: z.enum(['public', 'manage']) }),
	z.object({ type: z.literal('unsubscribe'), slug: z.string() })
]);
export type ClientEvent = z.infer<typeof ClientEvent>;

export type ServerEvent =
	| { type: 'pong'; serverTime: number }
	| { type: 'error'; message: string }
	| { type: 'subscribed'; slug: string; scope: 'public' | 'manage'; snapshot: LiveSnapshotDTO }
	// public
	| { type: 'event.updated'; event: PublicEventDTO; serverTime: number }
	| { type: 'blueprint.updated'; eventId: string; blueprint: Blueprint }
	| { type: 'launched'; snapshot: LiveSnapshotDTO }
	/** Something was deleted or undone (person removed, launch undone): refetch the snapshot and /me. */
	| { type: 'event.refresh'; eventId: string }
	| { type: 'team.updated'; team: TeamDTO }
	| { type: 'message.created'; message: MessageDTO }
	| { type: 'message.hidden'; messageId: string; hidden: boolean }
	| { type: 'announcement.created'; announcement: AnnouncementDTO }
	| { type: 'announcement.removed'; eventId: string; announcementId: string }
	| { type: 'participants.count'; eventId: string; count: number }
	| { type: 'project.updated'; project: ProjectDTO }
	/** After every ballot and phase change (phase changes also send event.updated). */
	| { type: 'voting.updated'; eventId: string; voting: VotingStateDTO }
	// manage
	| { type: 'participants.updated'; eventId: string; participants: ParticipantDTO[] }
	| { type: 'event.manage.updated'; event: EventDTO }
	| { type: 'message.manage'; message: MessageDTO }
	/** Someone continued on another device with a one-time code. */
	| { type: 'participant.moved'; eventId: string; participantId: string }
	// personal
	/** This account moved to another device; the session here has ended. */
	| { type: 'session.moved' }
	| { type: 'pairing.updated'; pairing: PairingDTO; removed?: boolean }
	| { type: 'assignment'; eventId: string; team: TeamDTO; stationId: string }
	/** A late arrival was let in (active) or turned away (rejected). */
	| { type: 'participant.updated'; participant: ParticipantDTO };

export const topics = {
	event: (eventId: string) => `event:${eventId}`,
	manage: (eventId: string) => `event:${eventId}:manage`,
	user: (userId: string) => `user:${userId}`
};
