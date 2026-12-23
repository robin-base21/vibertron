import { z } from 'zod';
import { Blueprint, Point } from './blueprint';
import { Role } from './roles';
import { JOIN_CODE_WINDOW_SEC_MAX, JOIN_CODE_WINDOW_SEC_MIN } from './joinCode';
import { VoteRound, VotingPhase, type TallyRow } from './voting';

/*
REST contract. All routes are under /api, JSON in/out, session cookie `vt_session`
(httpOnly, SameSite=Lax), sent with `credentials: 'include'`.
Errors: non-2xx with body ApiErrorBody.

Auth
  POST   /api/auth/login                    LoginBody            -> { user: UserDTO }
  POST   /api/auth/logout                                        -> { ok: true }
  GET    /api/auth/me                                            -> MeDTO
Admin (admin)
  GET    /api/admin/users                                        -> { users: UserDTO[] }
  POST   /api/admin/users                   CreateUserBody       -> { user: UserDTO }
  PATCH  /api/admin/users/:id               UpdateUserBody       -> { user: UserDTO }
  DELETE /api/admin/users/:id                                    -> { ok: true }
  GET    /api/admin/settings                                     -> { settings: PlatformSettingsDTO }
  PUT    /api/admin/settings                UpdateSettingsBody   -> { settings: PlatformSettingsDTO }
Events (manager owns; admin sees/edits all)
  GET    /api/events                                             -> { events: EventDTO[] }
  POST   /api/events                        CreateEventBody      -> { event: EventDTO }
  GET    /api/events/:id                                         -> { event: EventDTO }
  PATCH  /api/events/:id                    UpdateEventBody      -> { event: EventDTO }
  DELETE /api/events/:id                                         -> { ok: true }
  GET    /api/events/:id/participants                            -> { participants: ParticipantDTO[] }
  DELETE /api/events/:id/participants/:pid                       -> { ok: true }  (any stage; frees the seat, deletes their project)
  PATCH  /api/events/:id/participants/:pid  RenameBody           -> { participant: ParticipantDTO }
  PUT    /api/events/:id/participants/:pid/project  ManagerProjectBody -> { project: ProjectDTO }  (edit any stage; create before voting)
  POST   /api/events/:id/participants/:pid/approve  ApproveBody -> { participant: ParticipantDTO; team: TeamDTO }  (pending; live/ended; before voting)
  POST   /api/events/:id/participants/:pid/reject               -> { participant: ParticipantDTO }
Invites (event manager)
  GET    /api/events/:id/invites                                 -> { invites: InviteDTO[] }
  POST   /api/events/:id/invites            CreateInviteBody     -> { invite: InviteDTO }
  PATCH  /api/invites/:id                   UpdateInviteBody     -> { invite: InviteDTO }
  GET    /api/invites/:id/code                                   -> JoinCodeDTO   (rotating)
Join (public)
  GET    /api/join/:token                                        -> { event: PublicEventDTO }
  POST   /api/join/:token                   JoinBody             -> { user: UserDTO; participant: ParticipantDTO; event: PublicEventDTO }  (open: active; live/ended before voting: pending)
Attendee (participant of the event)
  GET    /api/e/:slug/me                                         -> AttendeeContextDTO
  POST   /api/e/:slug/pairings              PairBody             -> { pairing: PairingDTO }
  POST   /api/pairings/:id/accept                                -> { pairing: PairingDTO }
  DELETE /api/pairings/:id                                       -> { ok: true }
  PATCH  /api/teams/:id                     CodenameBody         -> { team: TeamDTO }      (team member, event live)
  POST   /api/e/:slug/messages              MessageBody          -> { message: MessageDTO } (team has codename)
  PUT    /api/e/:slug/project               ProjectBody          -> { project: ProjectDTO }  (on a team; live/ended; votingPhase none)
  PUT    /api/e/:slug/project/deck          multipart `file` (PDF) -> { project: ProjectDTO }  (own project; until the pitch round opens)
  DELETE /api/e/:slug/project/deck                              -> { project: ProjectDTO }  (same window)
  PUT    /api/e/:slug/project/showcase  ShowcaseBody         -> { project: ProjectDTO }  (own project; any time)
  POST   /api/events/:id/publish                                 -> { event: EventDTO }  (results phase; SITE_PUBLISH_URL set; see publish.ts)
  GET    /api/projects/:id/deck                                  -> application/pdf  (author or manager; everyone once voting starts)
  PUT    /api/e/:slug/ballot                BallotBody           -> { ok: true; voting: VotingStateDTO } (eligible voter; round = votingPhase)
Blueprints (event manager)
  GET    /api/events/:id/blueprint                               -> { blueprint: Blueprint | null; version: number }
  PUT    /api/events/:id/blueprint          SaveBlueprintBody    -> { version: number }     (409 on version mismatch)
  POST   /api/events/:id/uploads            multipart "file"     -> { imageRef: string }
  GET    /api/uploads/:imageRef                                  -> image bytes (public; refs are unguessable)
  GET    /api/blueprints/library?exclude=:eventId                -> { items: BlueprintLibraryItemDTO[] }  (manager: own events; admin: all)
  POST   /api/events/:id/blueprint/analyze  AnalyzeBody          -> AnalyzeResultDTO
Launch / live (event manager)
  POST   /api/events/:id/launch/preview     LaunchPreviewBody    -> LaunchPreviewDTO
  POST   /api/events/:id/launch             LaunchBody           -> { event: EventDTO; teams: TeamDTO[] }  (409 + ApiErrorBody on capacity)
  POST   /api/events/:id/end                                     -> { event: EventDTO }
  POST   /api/events/:id/time               TimeBody             -> { event: EventDTO }  (see common/src/time.ts)
  POST   /api/events/:id/undo-launch                             -> { event: EventDTO }  (live/ended before voting; deletes teams, projects, messages)
  PATCH  /api/messages/:id                  ModerateBody         -> { message: MessageDTO }
  POST   /api/events/:id/announcements      AnnouncementBody     -> { announcement: AnnouncementDTO }
  DELETE /api/announcements/:id                                  -> { ok: true }
Moving to another device (attendee accounts only; one-time code)
  POST   /api/events/:id/participants/:pid/device-code           -> DeviceCodeDTO  (event manager)
  POST   /api/e/:slug/device-code                                -> DeviceCodeDTO  (the attendee)
  POST   /api/device-code/check             DeviceCodeBody       -> DeviceCodeInfoDTO  (doesn't use the code up)
  POST   /api/device-code/claim             DeviceCodeBody       -> { user: UserDTO; slug: string }  (new session; older ones end)
Voting (event manager; see common/src/voting.ts for the rules)
  POST   /api/events/:id/teams/move         TeamMoveBody         -> { teams: TeamDTO[] }  (changed teams; event live/ended)
  POST   /api/events/:id/voting             VotingActionBody     -> { event: EventDTO; voting: VotingStateDTO }
Public (anyone)
  GET    /api/e/:slug/live                                       -> LiveSnapshotDTO
  GET    /api/health                                             -> { ok: true; time: number }
*/

export interface ApiErrorBody {
	error: string;
	message: string;
	details?: unknown;
}

// ---------- DTOs ----------

export interface UserDTO {
	id: string;
	role: Role;
	email: string | null;
	displayName: string;
	createdAt: number;
}

export interface MeDTO {
	user: UserDTO | null;
	/** Events the user participates in (attendees). */
	participations: { eventId: string; slug: string; participantId: string }[];
}

export const EventStatus = z.enum(['draft', 'open', 'live', 'ended']);
export type EventStatus = z.infer<typeof EventStatus>;

export interface PublicEventDTO {
	id: string;
	slug: string;
	name: string;
	status: EventStatus;
	teamSize: number | null;
	durationMin: number | null;
	startedAt: number | null;
	endsAt: number | null;
	/** Set while the clock stands still; read the clock with timeLeft() (time.ts). */
	pausedAt: number | null;
	votingPhase: VotingPhase;
}

export interface EventDTO extends PublicEventDTO {
	managerId: string;
	participantCount: number;
	createdAt: number;
	/** Last "Publish to site"; null if never. */
	publishedToSiteAt: number | null;
}

export interface InviteDTO {
	id: string;
	eventId: string;
	token: string;
	active: boolean;
	expiresAt: number | null;
	createdAt: number;
}

export interface JoinCodeDTO {
	code: string;
	/** Path for the QR, e.g. `/join/<token>?c=<code>`; prepend the frontend origin. */
	joinPath: string;
	windowStart: number;
	windowMs: number;
	serverTime: number;
}

/** pending: joined after launch, waits for a manager or admin to let them in. */
export const ParticipantStatus = z.enum(['active', 'pending', 'rejected']);
export type ParticipantStatus = z.infer<typeof ParticipantStatus>;

export interface ParticipantDTO {
	id: string;
	eventId: string;
	userId: string;
	displayName: string;
	friendCode: string;
	teamId: string | null;
	joinedAt: number;
	status: ParticipantStatus;
	/** Participants linked by a pairing (either direction, accepted or not); used to suggest a team. */
	friendIds: string[];
	/** Let in after the team round had opened: no ballot in that round, but one for the pitches. */
	skipsGroupVote: boolean;
}

export interface PairingDTO {
	id: string;
	fromParticipantId: string;
	fromName: string;
	toParticipantId: string;
	toName: string;
	accepted: boolean;
}

export interface TeamMemberDTO {
	participantId: string;
	displayName: string;
	stationId: string;
}

export interface TeamDTO {
	id: string;
	eventId: string;
	name: string;
	codename: string | null;
	segmentId: string;
	/** Launch order (0-based); picks the team colour via teamColor(position). */
	position: number;
	members: TeamMemberDTO[];
}

export interface AttendeeContextDTO {
	event: PublicEventDTO;
	participant: ParticipantDTO;
	pairings: PairingDTO[];
	team: TeamDTO | null;
	/** Present once live. */
	stationId: string | null;
	blueprint: Blueprint | null;
	/** The attendee's own project (one per member). */
	project: ProjectDTO | null;
	/** The attendee's saved rankings (project ids, best first). */
	ballots: { group?: string[]; pitch?: string[] };
}

export interface ProjectDTO {
	id: string;
	eventId: string;
	teamId: string;
	participantId: string;
	authorName: string;
	name: string;
	tagline: string | null;
	/** Submission (optional). Hidden from others (null) until voting starts; see submissionsVisible. */
	link: string | null;
	/** Size of the uploaded presentation PDF in bytes; null when there is none (or it is hidden). */
	deckSize: number | null;
	/** Author's choice for the public showcase site; null = not chosen yet (treated as private). */
	showcase: boolean | null;
}

export interface VotingStateDTO {
	phase: VotingPhase;
	group: {
		/** Teams that vote (two or more projects) and have every ballot in. */
		teamsDone: number;
		teamsTotal: number;
		/** Every team; eligible 0 means the team does not vote. */
		perTeam: { teamId: string; cast: number; eligible: number }[];
		/** Closes by itself once every ballot is in; off after a manager reopened the round. */
		autoClose: boolean;
	};
	pitch: { cast: number; eligible: number };
	/** Pitching projects in team order; empty before the pitch phase. */
	pitches: ProjectDTO[];
	/** Only in the results phase; running scores are never exposed earlier. */
	results?: { group: Record<string, TallyRow[]>; pitch: TallyRow[] };
}

export interface MessageDTO {
	id: string;
	eventId: string;
	teamId: string;
	codename: string;
	authorName: string;
	body: string;
	hidden: boolean;
	createdAt: number;
}

/** From the host to everyone in the event. */
export interface AnnouncementDTO {
	id: string;
	eventId: string;
	body: string;
	createdAt: number;
}

/** One-time code to continue as someone on another device; show `path` (plus origin) as a QR. */
export interface DeviceCodeDTO {
	code: string;
	path: string;
	expiresAt: number;
	serverTime: number;
}

export interface DeviceCodeInfoDTO {
	displayName: string;
	eventName: string;
}

export interface LiveSnapshotDTO {
	event: PublicEventDTO;
	blueprint: Blueprint | null;
	teams: TeamDTO[];
	/** Visible messages, newest last, at most 50. Managers of the event also get hidden ones. */
	messages: MessageDTO[];
	/** Newest last, at most 20. */
	announcements: AnnouncementDTO[];
	participantCount: number;
	projects: ProjectDTO[];
	voting: VotingStateDTO;
	serverTime: number;
}

export interface LaunchPreviewDTO {
	ok: boolean;
	participants: number;
	teams: number;
	stationsAvailable: number;
	unconfirmedSegments: string[];
	message?: string;
}

/** A saved blueprint from another event, offered for reuse in the editor. Newest first. */
export interface BlueprintLibraryItemDTO {
	eventId: string;
	eventName: string;
	eventSlug: string;
	status: EventStatus;
	/** When the event ran (null if it never launched). */
	startedAt: number | null;
	updatedAt: number;
	blueprint: Blueprint;
}

/** OpenRouter result: suggested segments (confirmed=false) plus outlines echoed back. */
export interface AnalyzeResultDTO {
	blueprint: Blueprint;
	/** 'ai' when the model answered, 'fallback' when AI failed and only contours were used. */
	source: 'ai' | 'fallback';
	warning?: string;
}

// ---------- Request bodies ----------

export const LoginBody = z.object({ email: z.string().email(), password: z.string().min(1) });
export type LoginBody = z.infer<typeof LoginBody>;

export const CreateUserBody = z.object({
	email: z.string().email(),
	password: z.string().min(8),
	displayName: z.string().min(1).max(60),
	role: z.enum(['admin', 'manager'])
});
export type CreateUserBody = z.infer<typeof CreateUserBody>;

/** Platform-wide settings (admin). */
export interface PlatformSettingsDTO {
	/** How long each rotating join code shows on the venue screen. */
	joinCodeWindowSec: number;
}

export const UpdateSettingsBody = z.object({
	joinCodeWindowSec: z.number().int().min(JOIN_CODE_WINDOW_SEC_MIN).max(JOIN_CODE_WINDOW_SEC_MAX)
});
export type UpdateSettingsBody = z.infer<typeof UpdateSettingsBody>;

export const UpdateUserBody = z.object({
	role: Role.optional(),
	displayName: z.string().min(1).max(60).optional(),
	password: z.string().min(8).optional()
});
export type UpdateUserBody = z.infer<typeof UpdateUserBody>;

export const CreateEventBody = z.object({
	name: z.string().min(1).max(80),
	slug: z
		.string()
		.regex(/^[a-z0-9-]{3,40}$/)
		.optional()
});
export type CreateEventBody = z.infer<typeof CreateEventBody>;

export const UpdateEventBody = z.object({
	name: z.string().min(1).max(80).optional(),
	/** Only draft <-> open here; live/ended go through launch/end. */
	status: z.enum(['draft', 'open']).optional()
});
export type UpdateEventBody = z.infer<typeof UpdateEventBody>;

export const CreateInviteBody = z.object({ expiresAt: z.number().int().optional() });
export type CreateInviteBody = z.infer<typeof CreateInviteBody>;

export const UpdateInviteBody = z.object({ active: z.boolean() });
export type UpdateInviteBody = z.infer<typeof UpdateInviteBody>;

export const JoinBody = z.object({
	code: z.string().trim().toUpperCase().length(6),
	displayName: z.string().trim().min(1).max(40)
});
export type JoinBody = z.infer<typeof JoinBody>;

export const PairBody = z.object({ friendCode: z.string().trim().toUpperCase().min(4).max(8) });
export type PairBody = z.infer<typeof PairBody>;

export const CodenameBody = z.object({ codename: z.string().trim().min(1).max(32) });
export type CodenameBody = z.infer<typeof CodenameBody>;

export const MESSAGE_MAX_LENGTH = 150;
export const MESSAGE_RATE_LIMIT_MS = 5_000;

export const MessageBody = z.object({ body: z.string().trim().min(1).max(MESSAGE_MAX_LENGTH) });
export type MessageBody = z.infer<typeof MessageBody>;

export const ModerateBody = z.object({ hidden: z.boolean() });
export type ModerateBody = z.infer<typeof ModerateBody>;

export const ANNOUNCEMENT_MAX_LENGTH = 200;
export const AnnouncementBody = z.object({ body: z.string().trim().min(1).max(ANNOUNCEMENT_MAX_LENGTH) });
export type AnnouncementBody = z.infer<typeof AnnouncementBody>;

export const DEVICE_CODE_LENGTH = 8;
/** Typed codes may have spaces or a dash in them, as shown on screen. */
export const DeviceCodeBody = z.object({
	code: z
		.string()
		.max(40)
		.transform((c) => c.replace(/[\s-]/g, '').toUpperCase())
		.pipe(z.string().length(DEVICE_CODE_LENGTH))
});
export type DeviceCodeBody = z.infer<typeof DeviceCodeBody>;

export const ProjectLink = z
	.string()
	.trim()
	.max(300)
	.url()
	.refine((u) => /^https?:\/\//i.test(u), 'Link must start with http:// or https://');

export const ProjectBody = z.object({
	name: z.string().trim().min(1).max(40),
	tagline: z.string().trim().max(120).optional(),
	/** Omitted or empty: no link. */
	link: z.union([ProjectLink, z.literal('')]).optional(),
	/** Public showcase choice; omitted keeps the current one (also settable later via /project/showcase). */
	showcase: z.boolean().optional()
});
export type ProjectBody = z.infer<typeof ProjectBody>;

/** A manager's edit: the public showcase choice stays the author's. */
export const ManagerProjectBody = ProjectBody.omit({ showcase: true });
export type ManagerProjectBody = z.infer<typeof ManagerProjectBody>;

export const RenameBody = z.object({ displayName: z.string().trim().min(1).max(40) });
export type RenameBody = z.infer<typeof RenameBody>;

export const BallotBody = z.object({ round: VoteRound, ranking: z.array(z.string()).max(200) });
export type BallotBody = z.infer<typeof BallotBody>;

/**
 * start: none -> group. close-group: group -> pitch (also automatic). close-pitch: pitch -> results.
 * reopen-group: pitch -> group. reopen-pitch: results -> pitch. Both keep the ballots.
 * reset: any -> none, deletes the ballots.
 */
export const VotingActionBody = z.object({
	action: z.enum(['start', 'close-group', 'close-pitch', 'reopen-group', 'reopen-pitch', 'reset'])
});
export type VotingActionBody = z.infer<typeof VotingActionBody>;

/** Manager correction after launch; see rearrange.ts. Member moves and swaps are closed once voting starts. */
export const TeamMoveBody = z.discriminatedUnion('kind', [
	z.object({ kind: z.literal('member'), participantId: z.string().min(1), teamId: z.string().min(1) }),
	z.object({ kind: z.literal('swap'), participantId: z.string().min(1), withParticipantId: z.string().min(1) }),
	z.object({ kind: z.literal('team'), teamId: z.string().min(1), segmentId: z.string().min(1) })
]);
export type TeamMoveBody = z.infer<typeof TeamMoveBody>;

export const ShowcaseBody = z.object({ showcase: z.boolean() });
export type ShowcaseBody = z.infer<typeof ShowcaseBody>;

/** Let a late arrival in: into `teamId`, or a new team when omitted. */
export const ApproveBody = z.object({ teamId: z.string().min(1).optional() });
export type ApproveBody = z.infer<typeof ApproveBody>;

export const SaveBlueprintBody = z.object({ blueprint: Blueprint, version: z.number().int().min(0) });
export type SaveBlueprintBody = z.infer<typeof SaveBlueprintBody>;

/** rooms[i] is drawn as number i + ROOM_MARK_BASE on the marked image (shared by client and prompt). */
export const ROOM_MARK_BASE = 1;

export const AnalyzeRoom = z.object({
	/** Orthogonal polygon or 2-point rect ([[x0,y0],[x1,y1]]) in canvas coordinates. */
	points: z.array(Point).min(2),
	shape: z.enum(['rect', 'polygon'])
});
export type AnalyzeRoom = z.infer<typeof AnalyzeRoom>;

export const AnalyzeBody = z.object({
	/** The original upload (becomes the underlay). */
	imageRef: z.string(),
	/**
	 * v2: the cropped building image with each room outlined and numbered (Set-of-Marks),
	 * uploaded by the client. Sent to the model instead of the original when present.
	 */
	markedImageRef: z.string().optional(),
	/** v2: building envelope as fractions of the original image; the canvas maps to it. */
	crop: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().gt(0).max(1), h: z.number().gt(0).max(1) }).optional(),
	/** v2: rooms detected by the CV pass, indexed as numbered on the marked image. */
	rooms: z.array(AnalyzeRoom).max(80).default([]),
	/** v2: vectorized wall segments in canvas coordinates. */
	walls: z.array(z.tuple([Point, Point])).max(600).default([]),
	/** Legacy (v1): candidate room polygons. */
	candidates: z.array(z.array(Point).min(3)).max(80).default([]),
	/** Legacy (v1): decorative outlines. */
	outlines: z.array(z.array(Point).min(2)).max(400).default([]),
	/** Canvas the geometry is normalized to (long side 1000, envelope aspect ratio). Defaults to 1000x1000. */
	canvas: z.object({ w: z.number().positive().max(10_000), h: z.number().positive().max(10_000) }).optional()
});
export type AnalyzeBody = z.infer<typeof AnalyzeBody>;

export const LaunchPreviewBody = z.object({ teamSize: z.number().int().min(1).max(20) });
export type LaunchPreviewBody = z.infer<typeof LaunchPreviewBody>;

export const LaunchBody = z.object({
	teamSize: z.number().int().min(1).max(20),
	durationMin: z.number().int().min(1).max(60 * 72),
	seed: z.number().int().optional()
});
export type LaunchBody = z.infer<typeof LaunchBody>;
