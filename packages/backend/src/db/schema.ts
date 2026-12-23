import { sqliteTable, text, integer, uniqueIndex, index, primaryKey } from 'drizzle-orm/sqlite-core';

const createdAt = () =>
	integer('created_at', { mode: 'timestamp_ms' })
		.notNull()
		.$defaultFn(() => new Date());

export const users = sqliteTable('users', {
	id: text('id').primaryKey(),
	role: text('role', { enum: ['admin', 'manager', 'attendee'] }).notNull(),
	email: text('email').unique(),
	passwordHash: text('password_hash'),
	displayName: text('display_name').notNull(),
	createdAt: createdAt()
});

export const sessions = sqliteTable(
	'sessions',
	{
		/** sha256 (hex) of the cookie token. */
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		createdAt: createdAt()
	},
	(t) => [index('sessions_user_idx').on(t.userId)]
);

export const events = sqliteTable('events', {
	id: text('id').primaryKey(),
	managerId: text('manager_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' }),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	status: text('status', { enum: ['draft', 'open', 'live', 'ended'] })
		.notNull()
		.default('draft'),
	teamSize: integer('team_size'),
	durationMin: integer('duration_min'),
	startedAt: integer('started_at', { mode: 'timestamp_ms' }),
	endsAt: integer('ends_at', { mode: 'timestamp_ms' }),
	/** Set while a live event's clock is paused. */
	pausedAt: integer('paused_at', { mode: 'timestamp_ms' }),
	joinSecret: text('join_secret').notNull(),
	/** Team assignment seed, stored at launch so results are reproducible. */
	seed: integer('seed'),
	votingPhase: text('voting_phase', { enum: ['none', 'group', 'pitch', 'results'] })
		.notNull()
		.default('none'),
	/** The team round closes by itself when all ballots are in; off after a manager reopened it. */
	groupAutoClose: integer('group_auto_close', { mode: 'boolean' }).notNull().default(true),
	/** Last successful "Publish to site". */
	publishedToSiteAt: integer('published_to_site_at', { mode: 'timestamp_ms' }),
	createdAt: createdAt()
});

export const invites = sqliteTable(
	'invites',
	{
		id: text('id').primaryKey(),
		eventId: text('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		token: text('token').notNull().unique(),
		active: integer('active', { mode: 'boolean' }).notNull().default(true),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
		createdAt: createdAt()
	},
	(t) => [index('invites_event_idx').on(t.eventId)]
);

export const participants = sqliteTable(
	'participants',
	{
		id: text('id').primaryKey(),
		eventId: text('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		friendCode: text('friend_code').notNull(),
		/** pending: joined after launch, waiting for a manager or admin. */
		status: text('status', { enum: ['active', 'pending', 'rejected'] }).notNull().default('active'),
		/** Let in after the team round opened: no ballot in that round. */
		skipsGroupVote: integer('skips_group_vote', { mode: 'boolean' }).notNull().default(false),
		lastMessageAt: integer('last_message_at', { mode: 'timestamp_ms' }),
		joinedAt: integer('joined_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [
		uniqueIndex('participants_event_user_idx').on(t.eventId, t.userId),
		uniqueIndex('participants_event_friend_idx').on(t.eventId, t.friendCode)
	]
);

export const pairings = sqliteTable(
	'pairings',
	{
		id: text('id').primaryKey(),
		eventId: text('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		fromParticipantId: text('from_participant_id')
			.notNull()
			.references(() => participants.id, { onDelete: 'cascade' }),
		toParticipantId: text('to_participant_id')
			.notNull()
			.references(() => participants.id, { onDelete: 'cascade' }),
		accepted: integer('accepted', { mode: 'boolean' }).notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [index('pairings_event_idx').on(t.eventId)]
);

export const blueprints = sqliteTable('blueprints', {
	id: text('id').primaryKey(),
	eventId: text('event_id')
		.notNull()
		.unique()
		.references(() => events.id, { onDelete: 'cascade' }),
	/** Blueprint JSON (common/src/blueprint.ts). */
	json: text('json').notNull(),
	version: integer('version').notNull().default(1),
	underlayPath: text('underlay_path'),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
		.notNull()
		.$defaultFn(() => new Date())
});

export const uploads = sqliteTable('uploads', {
	/** Random 32-hex ref; also the file name on disk. */
	ref: text('ref').primaryKey(),
	eventId: text('event_id').references(() => events.id, { onDelete: 'set null' }),
	contentType: text('content_type').notNull(),
	size: integer('size').notNull(),
	createdAt: createdAt()
});

export const teams = sqliteTable(
	'teams',
	{
		id: text('id').primaryKey(),
		eventId: text('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		codename: text('codename'),
		segmentId: text('segment_id').notNull(),
		/** JSON string[] */
		stationIds: text('station_ids').notNull(),
		position: integer('position').notNull().default(0)
	},
	(t) => [index('teams_event_idx').on(t.eventId)]
);

export const teamMembers = sqliteTable(
	'team_members',
	{
		teamId: text('team_id')
			.notNull()
			.references(() => teams.id, { onDelete: 'cascade' }),
		participantId: text('participant_id')
			.notNull()
			.references(() => participants.id, { onDelete: 'cascade' }),
		stationId: text('station_id').notNull()
	},
	(t) => [primaryKey({ columns: [t.teamId, t.participantId] }), uniqueIndex('team_members_participant_idx').on(t.participantId)]
);

export const messages = sqliteTable(
	'messages',
	{
		id: text('id').primaryKey(),
		eventId: text('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		teamId: text('team_id')
			.notNull()
			.references(() => teams.id, { onDelete: 'cascade' }),
		participantId: text('participant_id')
			.notNull()
			.references(() => participants.id, { onDelete: 'cascade' }),
		body: text('body').notNull(),
		hidden: integer('hidden', { mode: 'boolean' }).notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [index('messages_event_idx').on(t.eventId, t.createdAt)]
);

/** One project per participant (Phase 6 voting). */
export const projects = sqliteTable(
	'projects',
	{
		id: text('id').primaryKey(),
		eventId: text('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		participantId: text('participant_id')
			.notNull()
			.unique()
			.references(() => participants.id, { onDelete: 'cascade' }),
		teamId: text('team_id')
			.notNull()
			.references(() => teams.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		tagline: text('tagline'),
		link: text('link'),
		/** Presentation PDF in UPLOAD_DIR (not in `uploads`, which serves event images publicly). */
		deckRef: text('deck_ref'),
		deckSize: integer('deck_size'),
		/** The author's choice for the public showcase site; null until they choose (= private). */
		showcase: integer('showcase', { mode: 'boolean' }),
		createdAt: createdAt(),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [index('projects_event_idx').on(t.eventId)]
);

export const ballots = sqliteTable(
	'ballots',
	{
		id: text('id').primaryKey(),
		eventId: text('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		round: text('round', { enum: ['group', 'pitch'] }).notNull(),
		voterParticipantId: text('voter_participant_id')
			.notNull()
			.references(() => participants.id, { onDelete: 'cascade' }),
		/** The voter's team for group ballots; null for pitch ballots. */
		teamId: text('team_id').references(() => teams.id, { onDelete: 'cascade' }),
		/** JSON string[]: project ids, best first. */
		ranking: text('ranking').notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [uniqueIndex('ballots_voter_idx').on(t.eventId, t.round, t.voterParticipantId)]
);

/** Frozen result of a closed round. group: { teams: Record<teamId, TallyRow[]>, pitches: projectId[] }; pitch: TallyRow[]. */
export const votingResults = sqliteTable(
	'voting_results',
	{
		eventId: text('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		round: text('round', { enum: ['group', 'pitch'] }).notNull(),
		json: text('json').notNull(),
		createdAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.eventId, t.round] })]
);

/** Host messages to everyone in the event. */
export const announcements = sqliteTable(
	'announcements',
	{
		id: text('id').primaryKey(),
		eventId: text('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		body: text('body').notNull(),
		createdAt: createdAt()
	},
	(t) => [index('announcements_event_idx').on(t.eventId, t.createdAt)]
);

/** One-time codes to continue as an attendee on another device; deleted when claimed. */
export const deviceCodes = sqliteTable('device_codes', {
	/** sha256 (hex) of the code. */
	id: text('id').primaryKey(),
	userId: text('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' }),
	eventId: text('event_id')
		.notNull()
		.references(() => events.id, { onDelete: 'cascade' }),
	participantId: text('participant_id')
		.notNull()
		.references(() => participants.id, { onDelete: 'cascade' }),
	expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
	createdAt: createdAt()
});

/** Platform-wide settings, one JSON value per key (see src/settings.ts). */
export const settings = sqliteTable('settings', {
	key: text('key').primaryKey(),
	value: text('value').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
		.notNull()
		.$defaultFn(() => new Date())
});
